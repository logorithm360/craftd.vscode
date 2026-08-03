import * as vscode from 'vscode';
import { EXTENSION_TOOLS } from './toolSchemas';
import WebSocket from 'ws';
import { runTool } from './tools';

export const CRAFTD_TUTOR_VIEW_TYPE = 'craftd-extension.tutorView';

const WS_URL = 'ws://localhost:8000';

interface WsClientOptions {
  token: string;
  taskId: string;
  output: vscode.OutputChannel;
  onToken: (content: string) => void;
  onCodeExample: (language: string, code: string) => void;
  onToolCall: (name: string, args: unknown) => void;
  onInfo: (content: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
  onDisconnect: () => void;
}

interface ConnectResult {
  success: boolean;
  error?: string;
}

export class TutorWebSocketClient {
  private ws: WebSocket | null = null;

  constructor(private opts: WsClientOptions) {}

  async connect(): Promise<ConnectResult> {
    const url = `${WS_URL}/ws/teaching/session?token=${encodeURIComponent(this.opts.token)}`;
    this.opts.output.appendLine(`[WSClient] Connecting to ${url}`);

    return new Promise((resolve) => {
      try {
        this.ws = new WebSocket(url);
      } catch (error) {
        this.opts.output.appendLine(`[WSClient] Failed to create WebSocket: ${error}`);
        resolve({ success: false, error: String(error) });
        return;
      }

      const connectionTimeout = setTimeout(() => {
        this.opts.output.appendLine('[WSClient] Connection timeout');
        this.disconnect();
        resolve({ success: false, error: 'Connection timeout' });
      }, 15000);

      this.ws.onopen = () => {
        clearTimeout(connectionTimeout);
        this.opts.output.appendLine('[WSClient] Connected');

        const msg = {
          type: 'register_tools',
          tools: EXTENSION_TOOLS,
          task_id: this.opts.taskId,
          student_skill_level: 'none',
        };

        this.ws!.send(JSON.stringify(msg));
        this.opts.output.appendLine('[WSClient] Sent register_tools');
        resolve({ success: true });
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event.data.toString());
      };

      this.ws.onerror = (event) => {
        clearTimeout(connectionTimeout);
        const errMsg = 'WebSocket error';
        this.opts.output.appendLine(`[WSClient] ${errMsg}`);
        resolve({ success: false, error: errMsg });
      };

      this.ws.onclose = (event) => {
        clearTimeout(connectionTimeout);
        this.opts.output.appendLine(`[WSClient] Closed (code=${event.code})`);
        this.opts.onDisconnect();
      };
    });
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
      this.opts.output.appendLine('[WSClient] Disconnected');
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      this.opts.output.appendLine(`[WSClient] Failed to parse message: ${raw}`);
      return;
    }

    switch (msg.type) {
      case 'token':
        this.opts.onToken(msg.content as string);
        break;

      case 'code_example':
        this.opts.onCodeExample(msg.language as string || 'code', msg.code as string || '');
        break;

      case 'tool_call': {
        const name = msg.name as string;
        const args = msg.arguments as Record<string, unknown>;
        const toolCallId = msg.tool_call_id as string;
        this.opts.onToolCall(name, args);
        void this.executeTool(toolCallId, name, args || {});
        break;
      }

      case 'info':
        this.opts.onInfo(msg.content as string);
        break;

      case 'done':
        this.opts.onDone();
        break;

      case 'error':
        this.opts.onError(msg.message as string || 'Unknown error');
        break;

      default:
        this.opts.output.appendLine(`[WSClient] Unknown message type: ${msg.type}`);
    }
  }

  private async executeTool(
    toolCallId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<void> {
    let result: string;
    try {
      result = await this.runExtensionTool(name, args);
    } catch (error) {
      result = JSON.stringify({ error: String(error) });
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'tool_result',
        tool_call_id: toolCallId,
        result,
      }));
      this.opts.output.appendLine(`[WSClient] Sent tool_result for ${name}`);
    }
  }

  private async runExtensionTool(name: string, args: Record<string, unknown>): Promise<string> {
    return runTool(name, args);
  }
}

// ─── Onboard WS client (project creation conversation) ──────────────────────

interface OnboardCallbacks {
  onToken: (content: string) => void;
  onInfo: (content: string) => void;
  onError: (content: string) => void;
  onProjectCreated: (project: Record<string, unknown>) => void;
  onDone: () => void;
  onDisconnect: () => void;
}

export class OnboardWsClient {
  private ws: WebSocket | null = null;
  private url: string;

  constructor(
    token: string,
    private callbacks: OnboardCallbacks,
    private output: vscode.OutputChannel,
  ) {
    this.url = `${WS_URL}/ws/teaching/session?token=${encodeURIComponent(token)}`;
  }

  connect(): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      try {
        this.ws = new WebSocket(this.url);
      } catch (error) {
        this.output.appendLine(`[OnboardWS] Failed: ${error}`);
        resolve({ success: false, error: String(error) });
        return;
      }

      const timeout = setTimeout(() => {
        this.disconnect();
        resolve({ success: false, error: 'Connection timeout' });
      }, 15000);

      this.ws.onopen = () => {
        clearTimeout(timeout);
        this.output.appendLine('[OnboardWS] Connected');

        const msg = {
          type: 'register_tools',
          tools: EXTENSION_TOOLS,
        };
        this.ws!.send(JSON.stringify(msg));
        this.output.appendLine('[OnboardWS] Sent register_tools');
        resolve({ success: true });
      };

      this.ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data.toString());
        } catch {
          return;
        }
        switch (msg.type) {
          case 'token':
            this.callbacks.onToken(msg.content as string);
            break;
          case 'info':
            this.callbacks.onInfo(msg.content as string);
            break;
          case 'error':
            this.callbacks.onError(msg.content as string);
            break;
          case 'project_created':
            this.callbacks.onProjectCreated(msg.project as Record<string, unknown>);
            break;
          case 'done':
            this.callbacks.onDone();
            break;
          case 'tool_call': {
            const name = msg.name as string;
            const args = msg.arguments as Record<string, unknown>;
            const toolCallId = msg.tool_call_id as string;
            void this.executeTool(toolCallId, name, args || {});
            break;
          }
          default:
            this.output.appendLine(`[OnboardWS] Unknown type: ${msg.type}`);
        }
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        resolve({ success: false, error: 'WebSocket error' });
      };

      this.ws.onclose = () => {
        this.callbacks.onDisconnect();
      };
    });
  }

  sendMessage(content: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'message', content }));
      this.output.appendLine(`[OnboardWS] Sent message: ${content.substring(0, 50)}...`);
    }
  }

  private async executeTool(
    toolCallId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<void> {
    let result: string;
    try {
      result = await this.runExtensionTool(name, args);
    } catch (error) {
      result = JSON.stringify({ error: String(error) });
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'tool_result',
        tool_call_id: toolCallId,
        result,
      }));
      this.output.appendLine(`[OnboardWS] Sent tool_result for ${name}`);
    }
  }

  private async runExtensionTool(name: string, args: Record<string, unknown>): Promise<string> {
    return runTool(name, args);
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'disconnect' }));
      } catch {
        // ignore
      }
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
      this.output.appendLine('[OnboardWS] Disconnected');
    }
  }
}
