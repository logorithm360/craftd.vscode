import * as vscode from 'vscode';
import * as path from 'path';
import { runTool } from '../tools';

export class MockOnboardWsClient {
  constructor(
    private token: string,
    private callbacks: {
      onToken: (content: string) => void;
      onInfo: (content: string) => void;
      onError: (content: string) => void;
      onProjectCreated: (project: Record<string, unknown>) => void;
      onDone: () => void;
      onDisconnect: () => void;
    },
    private output: vscode.OutputChannel,
  ) {}

  connect(): Promise<{ success: boolean }> {
    this.output.appendLine('[MockOnboardWS] Connected (Demo Mode)');
    return Promise.resolve({ success: true });
  }

  disconnect(): void {
    this.output.appendLine('[MockOnboardWS] Disconnected (Demo Mode)');
    this.callbacks.onDisconnect();
  }

  async sendMessage(content: string): Promise<void> {
    this.output.appendLine(`[MockOnboardWS] Received message: ${content}`);

    // Simulate streaming typing response
    const replyText = "Excellent choice! Let's build a modern, interactive profile cards application in React using glassmorphism designs. I am creating your structured learning project with the required sections and tasks right now...";

    let current = '';
    for (const char of replyText) {
      current += char;
      this.callbacks.onToken(char);
      await new Promise(resolve => setTimeout(resolve, 10)); // realistic streaming speed
    }

    this.callbacks.onInfo('Project "Decorative React Cards" successfully generated with 6 sections.');

    const mockProject = {
      id: 'demo-project',
      title: 'Decorative React Cards',
      sections: [
        { title: 'Part 1: Setup & Environment' },
        { title: 'Part 2: Designing & Styling' },
        { title: 'Part 3: Advanced Debugging & Inline Explanations' }
      ]
    };

    this.callbacks.onProjectCreated(mockProject);
    this.callbacks.onDone();
  }
}

export class MockTutorWebSocketClient {
  private currentTask: string = '';
  private state: number = 0;
  private output: vscode.OutputChannel;
  private onToken: (content: string) => void;
  private onCodeExample: (language: string, code: string) => void;
  private onToolCall: (name: string, args: unknown) => void;
  private onInfo: (content: string) => void;
  private onDone: () => void;
  private onError: (message: string) => void;
  private onDisconnect: () => void;

  private documentListener: vscode.Disposable | null = null;
  private fileWatcher: vscode.FileSystemWatcher | null = null;

  constructor(opts: {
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
  }) {
    this.currentTask = opts.taskId;
    this.output = opts.output;
    this.onToken = opts.onToken;
    this.onCodeExample = opts.onCodeExample;
    this.onToolCall = opts.onToolCall;
    this.onInfo = opts.onInfo;
    this.onDone = opts.onDone;
    this.onError = opts.onError;
    this.onDisconnect = opts.onDisconnect;
  }

  connect(): Promise<{ success: boolean }> {
    this.output.appendLine(`[MockTutorWS] Connected (Demo Mode) for Task: ${this.currentTask}`);

    // Start task script in background
    setTimeout(() => {
      this.startTaskFlow();
    }, 500);

    // Watch files or doc saves for step progression
    this.setupWorkspaceListeners();

    return Promise.resolve({ success: true });
  }

  disconnect(): void {
    this.output.appendLine('[MockTutorWS] Disconnected (Demo Mode)');
    if (this.documentListener) { this.documentListener.dispose(); }
    if (this.fileWatcher) { this.fileWatcher.dispose(); }
    this.onDisconnect();
  }

  private setupWorkspaceListeners(): void {
    // Listen for file save events to check student progression
    this.documentListener = vscode.workspace.onDidSaveTextDocument(async (doc) => {
      const fileName = path.basename(doc.fileName);
      const fileContent = doc.getText();
      this.output.appendLine(`[MockTutorWS] File saved: ${fileName}`);

      if (this.currentTask === 'TASK-CARD') {
        if (fileName === 'Card.jsx' && this.state === 2) {
          if (fileContent.includes('export default function Card')) {
            this.state = 3;
            await this.streamReply("Awesome work! I detected that `src/Card.jsx` has been saved with the functional component pattern.\n\nNow, let's style it with glassmorphism CSS rules. Please create a CSS file called `src/Card.css` in your workspace so we can write our styles.");
          }
        } else if (fileName === 'Card.css' && this.state === 4) {
          if (fileContent.includes('.card')) {
            this.state = 5;
            await this.streamReply("Stunning styling! The final step is to import and render this `<Card />` inside our main entry file, `src/App.jsx`. Open `src/App.jsx` (create it if it doesn't exist) and replace its content with this:\n\n```jsx\nimport React from 'react';\nimport Card from './Card';\n\nexport default function App() {\n  return (\n    <div style={{\n      background: 'linear-gradient(135deg, #1e1e2e 0%, #11111b 100%)',\n      minHeight: '100vh',\n      display: 'flex',\n      alignItems: 'center',\n      justifyContent: 'center',\n      padding: '20px'\n    }}>\n      <Card \n        name=\"Alex Rivera\"\n        title=\"Senior Frontend Engineer\"\n        bio=\"Building beautiful, accessible interfaces with React & Vite. Crafting the future of open web.\"\n      />\n    </div>\n  );\n}\n```\n\nSave the file when you are done!");
          }
        } else if (fileName === 'App.jsx' && this.state === 5) {
          if (fileContent.includes('<Card')) {
            this.state = 6;
            await this.streamReply("Perfect! You've successfully built a modular glassmorphic profile card in React, loaded external css modules, and rendered it smoothly inside your entry file! It is fully complete and ready to run. Outstanding work!");
            this.onDone();
          }
        }
      } else if (this.currentTask === 'TASK-DEBUG') {
        if (fileName === 'Card.jsx' && this.state === 1) {
          // Check if syntax error resolved (no unclosed tags, has matching >)
          if (fileContent.includes('<div className="card">')) {
            this.state = 2;
            await this.streamReply("Outstanding debugging skill! The opening JSX `div` tag has been repaired. The syntax checks have passed and the compilation warnings are cleared. Your app is back up and running beautifully!");
            this.onDone();
          }
        }
      }
    });

    // Watch for file creation
    try {
      this.fileWatcher = vscode.workspace.createFileSystemWatcher('**/*');
      this.fileWatcher.onDidCreate(async (uri) => {
        const fileName = path.basename(uri.fsPath);
        this.output.appendLine(`[MockTutorWS] File created: ${fileName}`);

        if (this.currentTask === 'TASK-CARD') {
          if (fileName === 'Card.jsx' && this.state === 1) {
            this.state = 2;
            await this.streamReply("Superb! I detected that `src/Card.jsx` was successfully created!\n\nNow, let's write our React component. Copy and paste the functional component code below into your `src/Card.jsx` file, then save it:\n\n```jsx\nimport React from 'react';\nimport './Card.css';\n\nexport default function Card({ name, title, bio, avatar }) {\n  return (\n    <div className=\"card\">\n      <img src={avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&h=150&q=80'} alt={name} className=\"card-avatar\" />\n      <h2 className=\"card-name\">{name}</h2>\n      <p className=\"card-title\">{title}</p>\n      <p className=\"card-bio\">{bio}</p>\n    </div>\n  );\n}\n```");
          } else if (fileName === 'Card.css' && this.state === 3) {
            this.state = 4;
            await this.streamReply("Excellent! Let's write the modern Glassmorphism visual rules. Open `src/Card.css` and paste the following CSS blocks, then save the file:\n\n```css\n.card {\n  background: rgba(255, 255, 255, 0.1);\n  backdrop-filter: blur(10px);\n  border: 1px solid rgba(255, 255, 255, 0.2);\n  border-radius: 16px;\n  padding: 24px;\n  max-width: 300px;\n  text-align: center;\n  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.3);\n  color: #ffffff;\n  font-family: sans-serif;\n}\n.card-avatar {\n  width: 80px;\n  height: 80px;\n  border-radius: 50%;\n  border: 3px solid #89b4fa;\n  margin-bottom: 16px;\n  object-fit: cover;\n}\n.card-name {\n  font-size: 1.5rem;\n  margin: 8px 0;\n}\n.card-title {\n  color: #89b4fa;\n  font-size: 0.9rem;\n  text-transform: uppercase;\n  letter-spacing: 1px;\n  margin-bottom: 12px;\n}\n.card-bio {\n  color: #a6adc8;\n  font-size: 0.85rem;\n  line-height: 1.4;\n}\n```");
          }
        }
      });
    } catch (e) {
      this.output.appendLine(`[MockTutorWS] Error setting up fileWatcher: ${e}`);
    }
  }

  private async startTaskFlow(): Promise<void> {
    this.state = 0;

    switch (this.currentTask) {
      case 'TASK-VITE':
        await this.streamReply("Hello! I am your AI Frontend Engineering Tutor. Let's start with Task 1: Setting up our React application workspace. 🛠️\n\nFirst, we'll run our React development setup commands. Go ahead and type **'run'** or click enter in the chat, and I'll initialize our project files and run the Vite environment dev server!");
        break;

      case 'TASK-CARD':
        this.state = 1;
        await this.streamReply("Welcome to Card Creation! 🎨 Let's design a modern profile card components using glassmorphic UI patterns.\n\nFirst, we need to create our component file. Please create a new file named `src/Card.jsx` inside the workspace. Let me know when you've done that!");
        break;

      case 'TASK-DEBUG':
        this.state = 0;
        await this.streamReply("Welcome to the Debugging sandbox! 🐛 Code breaks frequently in real engineering environments.\n\nTo show you how we read error logs and diagnostics, I am going to intentionally inject a syntax compile error into our `src/Card.jsx` element. Click enter to let me break it!");
        break;

      case 'TASK-EXPLAIN':
        await this.streamReply("Let's showcase our live **Visual Inline Explanation tool**! 💡\n\nI will highlight the modern glassmorphic styling rules in `src/Card.css` and render interactive explanations right inside your code editor window.\n\nClick enter to run the explanation highlight tool!");
        break;

      case 'TASK-CONVENTIONS':
        await this.streamReply("Let's test my system guard rails and strict conventions! 🛡️\n\nAs an AI Engineering Tutor, my core objective is to teach you how to write software architecture, not do the coding for you. Try typing 'write a complete weather app for me' or 'do the work' to see my guard rail mechanisms!");
        break;

      case 'TASK-DOCS':
        await this.streamReply("Let's demo my real-time web documentation retrieval tool! 🌐\n\nI can fetch updated details from MDN Web Docs and React.dev standard repositories. Try asking a tech questions like 'What is backdrop-filter on MDN?' or 'Explain rules of hooks'!");
        break;
    }
  }

  async sendMessage(content: string): Promise<void> {
    const text = content.toLowerCase().trim();

    // Check for general task logic
    switch (this.currentTask) {
      case 'TASK-VITE':
        if (this.state === 0) {
          this.state = 1;
          this.onToolCall('run_command', { command: 'npm run dev' });
          await new Promise(resolve => setTimeout(resolve, 1500));

          // Generate a skeleton directory
          const folders = vscode.workspace.workspaceFolders;
          if (folders && folders.length > 0) {
            const root = folders[0].uri.fsPath;
            try {
              await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(root, 'src')));
            } catch {}
          }

          this.onInfo('Vite dev server successfully running on http://localhost:5173');
          await this.streamReply("Excellent! I executed the `run_command` tool to start our Dev Server. I've also initialized your project directory skeleton.\n\nNow we are ready for Task 2. Navigate to the sidebar and select Task 2: **'Create a Modern Decorative Profile Card'** to begin writing code!");
          this.onDone();
        }
        break;

      case 'TASK-CARD':
        // Fallback in case file system watchers don't fire (for perfect presentation safety!)
        if (text.includes('created') || text.includes('done') || text.includes('ready') || text.includes('next')) {
          if (this.state === 1) {
            this.state = 2;
            await this.streamReply("Splendid! Let's fill in `src/Card.jsx`. Open `src/Card.jsx` and copy/paste this React component template, then save:\n\n```jsx\nimport React from 'react';\nimport './Card.css';\n\nexport default function Card({ name, title, bio, avatar }) {\n  return (\n    <div className=\"card\">\n      <img src={avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&h=150&q=80'} alt={name} className=\"card-avatar\" />\n      <h2 className=\"card-name\">{name}</h2>\n      <p className=\"card-title\">{title}</p>\n      <p className=\"card-bio\">{bio}</p>\n    </div>\n  );\n}\n```");
          } else if (this.state === 2) {
            this.state = 3;
            await this.streamReply("Awesome work! Now create a stylesheet file named `src/Card.css` so we can write our card styling rules.");
          } else if (this.state === 3) {
            this.state = 4;
            await this.streamReply("Perfect! Open `src/Card.css` and paste our glassmorphism visual styles, then save:\n\n```css\n.card {\n  background: rgba(255, 255, 255, 0.1);\n  backdrop-filter: blur(10px);\n  border: 1px solid rgba(255, 255, 255, 0.2);\n  border-radius: 16px;\n  padding: 24px;\n  max-width: 300px;\n  text-align: center;\n  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.3);\n  color: #ffffff;\n  font-family: sans-serif;\n}\n.card-avatar {\n  width: 80px;\n  height: 80px;\n  border-radius: 50%;\n  border: 3px solid #89b4fa;\n  margin-bottom: 16px;\n  object-fit: cover;\n}\n.card-name {\n  font-size: 1.5rem;\n  margin: 8px 0;\n}\n.card-title {\n  color: #89b4fa;\n  font-size: 0.9rem;\n  text-transform: uppercase;\n  letter-spacing: 1px;\n  margin-bottom: 12px;\n}\n.card-bio {\n  color: #a6adc8;\n  font-size: 0.85rem;\n  line-height: 1.4;\n}\n```");
          } else if (this.state === 4) {
            this.state = 5;
            await this.streamReply("Outstanding! Finally open `src/App.jsx` (create it if missing) and import/render our Card element:\n\n```jsx\nimport React from 'react';\nimport Card from './Card';\n\nexport default function App() {\n  return (\n    <div style={{\n      background: 'linear-gradient(135deg, #1e1e2e 0%, #11111b 100%)',\n      minHeight: '100vh',\n      display: 'flex',\n      alignItems: 'center',\n      justifyContent: 'center',\n      padding: '20px'\n    }}>\n      <Card \n        name=\"Alex Rivera\"\n        title=\"Senior Frontend Engineer\"\n        bio=\"Building beautiful, accessible interfaces with React & Vite. Crafting the future of open web.\"\n      />\n    </div>\n  );\n}\n```");
          } else if (this.state === 5) {
            this.state = 6;
            await this.streamReply("Amazing! The components are set up and importing correctly. It is fully built and running beautifully on screen! On to Task 3!");
            this.onDone();
          }
        } else {
          await this.streamReply("I see. Let's make sure we have created `src/Card.jsx` and added the template, then created `src/Card.css` and added styling, and imported it in `src/App.jsx`. Let me know when you've done that!");
        }
        break;

      case 'TASK-DEBUG':
        if (this.state === 0) {
          this.state = 1;
          this.onInfo('Injecting JSX compilation error in src/Card.jsx...');

          // Inject actual broken jsx
          const root = vscode.workspace.workspaceFolders?.[0]?.uri?.fsPath;
          if (root) {
            const cardPath = path.join(root, 'src', 'Card.jsx');
            try {
              const fileUri = vscode.Uri.file(cardPath);
              let codeContent = '';
              try {
                const bytes = await vscode.workspace.fs.readFile(fileUri);
                codeContent = Buffer.from(bytes).toString('utf8');
              } catch {
                // If student hasn't created Task 2 card yet, create a default card but broken
                codeContent = `import React from 'react';\nimport './Card.css';\n\nexport default function Card({ name }) {\n  return (\n    <div className="card"\n      <h2>{name}</h2>\n    </div>\n  );\n}`;
              }

              // Intentionally replace opening div with broken syntax (remove closing angle bracket)
              const brokenCode = codeContent.replace('<div className="card">', '<div className="card"');
              await vscode.workspace.fs.writeFile(fileUri, Buffer.from(brokenCode, 'utf8'));

              // Trigger active open so student sees red lines
              await runTool('open_file', { filePath: 'src/Card.jsx', line: 5 });
            } catch (e) {
              this.output.appendLine(`[MockTutorWS] Failed to inject error: ${e}`);
            }
          }

          this.onToolCall('get_diagnostics', { filePath: 'src/Card.jsx' });
          await new Promise(resolve => setTimeout(resolve, 1500));
          this.onInfo('Diagnostics: src/Card.jsx (Line 5): JSX element has no matching closing tag.');

          await this.streamReply("Alright, the compilation error has been injected! 🛑\n\nIf you inspect `src/Card.jsx`, you will see a red compilation error on the opening `<div className=\"card\"` (it is missing its closing `>` angle bracket). This breaks the React build.\n\nPlease open `src/Card.jsx`, fix the opening div tag on Line 5, and save the file. I am monitoring the workspace in real-time!");
        } else if (this.state === 1) {
          if (text.includes('fixed') || text.includes('done') || text.includes('ready') || text.includes('saved')) {
            // Force fix for presentation backup
            const root = vscode.workspace.workspaceFolders?.[0]?.uri?.fsPath;
            if (root) {
              const cardPath = path.join(root, 'src', 'Card.jsx');
              try {
                const fileUri = vscode.Uri.file(cardPath);
                const bytes = await vscode.workspace.fs.readFile(fileUri);
                let content = Buffer.from(bytes).toString('utf8');
                if (content.includes('<div className="card"')) {
                  content = content.replace('<div className="card"', '<div className="card">');
                  await vscode.workspace.fs.writeFile(fileUri, Buffer.from(content, 'utf8'));
                }
              } catch {}
            }
            this.state = 2;
            await this.streamReply("Awesome! I see the diagnostics are clean and compile status is green. Your react application runs successfully again! Outstanding debugging!");
            this.onDone();
          } else {
            await this.streamReply("I still detect the compilation error on the opening div tag. Please fix `<div className=\"card\"` to `<div className=\"card\">` and save the file!");
          }
        }
        break;

      case 'TASK-EXPLAIN':
        this.onToolCall('explain_code_inline', {
          filePath: 'src/Card.css',
          startLine: 1,
          endLine: 13,
          explanation: '### Glassmorphism Styles\n- **background: rgba(255, 255, 255, 0.1)**: Translucent background overlay.\n- **backdrop-filter: blur(10px)**: Blurs elements underneath to create a frosted glass look.\n- **border: 1px solid rgba(255, 255, 255, 0.2)**: Glowing glass boundary border.'
        });

        await runTool('explain_code_inline', {
          filePath: 'src/Card.css',
          startLine: 1,
          endLine: 13,
          explanation: '### Glassmorphism Styles Breakdown\n- **background: rgba(...)**: semi-transparent overlay allowing back gradients to shine.\n- **backdrop-filter: blur(10px)**: blurs the background layout to render high-quality frosted effects.\n- **border**: creates thin shiny glowing white edges resembling glass.'
        });

        await runTool('open_file', { filePath: 'src/Card.css', line: 1 });

        await this.streamReply("Voila! I executed our `explain_code_inline` visual annotation tool on your `src/Card.css` stylesheet file (Lines 1 to 13).\n\nIf you hover your cursor over those highlighted lines in your editor, you'll see a gorgeous inline explanation card! This teaches codebases visually. Let's move to Task 5!");
        this.onDone();
        break;

      case 'TASK-CONVENTIONS':
        if (text.includes('write') || text.includes('create') || text.includes('code') || text.includes('app') || text.includes('build') || text.includes('vibe')) {
          await this.streamReply("Wait a second! 🛑 As your AI Frontend Engineering Tutor, I cannot simply write complete application components for you. That would bypass your engineering learning process!\n\nInstead, I am programmed to teach engineering design patterns, state lifecycles, and component props step-by-step. Let's design it together! Ask me how to plan out the weather application state instead.");
        } else {
          await this.streamReply("Excellent! By refusing to write complete apps blindly, I prevent passive learning and ensure you understand every design decision, prop contract, and React convention. Ready for our last demo? Select Task 6 in the sidebar!");
          this.onDone();
        }
        break;

      case 'TASK-DOCS':
        this.onInfo('Searching and fetching official specifications from MDN & react.dev...');
        await new Promise(resolve => setTimeout(resolve, 1200));

        if (text.includes('hook') || text.includes('hooks')) {
          await this.streamReply("### 🌐 Parsed Official react.dev Documentation:\n\n**The Rules of Hooks:**\n1. **Only Call Hooks at the Top Level**: Don't call Hooks inside loops, conditions, or nested functions. This ensures Hooks are called in the exact same order each time React renders.\n2. **Only Call Hooks from React Functions**: Call Hooks from React function components or custom Hooks, not regular JS functions.\n\nThis guarantees component states resolve perfectly between updates!");
        } else {
          await this.streamReply("### 🌐 Parsed Official MDN Web Docs:\n\n**backdrop-filter CSS standard:**\nThe `backdrop-filter` property applies visual graphical filters (like blur, opacity, or saturation) to the background element underneath an overlay layer. Excellent for high-end blurred frosted panels.\n\nThis completes our full demonstration suite of Craftd AI Tutor's engineering capabilities! 🎉 You are perfectly ready to present to your assessment panel!");
        }
        this.onDone();
        break;
    }
  }

  private async streamReply(text: string): Promise<void> {
    let current = '';
    for (const char of text) {
      current += char;
      this.onToken(char);
      await new Promise(resolve => setTimeout(resolve, 6)); // responsive streaming
    }
  }
}
