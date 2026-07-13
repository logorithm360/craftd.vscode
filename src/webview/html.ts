/**
 * Minimal v3 tutor webview — single-view chat for project creation and teaching.
 *
 * Design principles:
 * - No optional DOM elements. Every `getElementById` target exists in the HTML
 *   so no null-reference crashes can silently kill the message listener.
 * - VS Code theme integration via CSS custom properties (--vscode-*).
 * - All extension communication via `postMessage` / `acquireVsCodeApi()`.
 * - Hidden debug log (#log) writes all messages; unhide with `display: block`.
 */
export function getWebviewContent(webviewUri: string): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    /* ---- Reset & theme variables ---- */
    * { margin: 0; padding: 0; box-sizing: border-box; }
    :root {
      --bg: var(--vscode-sideBar-background, #1e1e2e);
      --fg: var(--vscode-foreground, #cdd6f4);
      --muted: var(--vscode-descriptionForeground, #6c7086);
      --accent: #89b4fa;
    }

    /* ---- Layout ---- */
    body {
      font-family: var(--vscode-font-family, 'Segoe UI', sans-serif);
      font-size: 13px;
      color: var(--fg);
      background: var(--bg);
      height: 100vh;
      display: flex;
      flex-direction: column;
      padding: 10px;
      gap: 8px;
    }

    /* ---- Shared components ---- */
    .box {
      padding: 8px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 6px;
      background: var(--vscode-input-background);
    }
    input, textarea {
      width: 100%;
      padding: 6px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      background: var(--bg);
      color: var(--fg);
      font-family: inherit;
      font-size: 12px;
    }
    button {
      padding: 6px 12px;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 600;
    }
    .btn-blue { background: var(--accent); color: #1e1e2e; }
    .btn-red  { background: #f38ba8; color: #1e1e2e; }
    .row { display: flex; gap: 6px; }

    /* ---- Debug log (hidden by default) ---- */
    #log {
      flex: 1;
      overflow-y: auto;
      font-size: 10px;
      font-family: monospace;
      padding: 6px;
      border: 1px dashed var(--accent);
      border-radius: 4px;
      min-height: 100px;
      display: none;
    }
    #log .in  { color: var(--accent); }   /* messages received FROM extension */
    #log .out { color: #a6e3a1; }         /* messages sent TO extension */
    #log .err { color: #f38ba8; }         /* errors */

    /* ---- Chat messages ---- */
    #msgs {
      flex: 1;
      overflow-y: auto;
      min-height: 60px;
    }
    .bubble {
      padding: 6px 8px;
      margin: 4px 0;
      border-radius: 4px;
      max-width: 90%;
    }
    .bubble.ai {
      background: var(--vscode-input-background);
      border-left: 3px solid var(--accent);
    }
    .bubble.you {
      background: rgba(137,180,250,0.1);
      margin-left: auto;
    }
    .bubble.tool-call {
      align-self: flex-start;
      font-size: 11px;
      color: var(--muted);
      background: rgba(137,180,250,0.06);
      border: 1px dashed var(--accent);
      font-family: monospace;
      padding: 4px 10px;
    }
    .phase-badge {
      align-self: center;
      font-size: 10px;
      color: var(--muted);
      padding: 3px 10px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 10px;
      background: var(--vscode-input-background);
      font-weight: 600;
    }

    /* ---- Project card (resume) ---- */
    .proj-card {
      margin: 4px 0;
      padding: 8px;
      border: 1px solid var(--accent);
      border-radius: 6px;
      background: rgba(137,180,250,0.04);
      font-size: 12px;
    }
    .proj-card .pc-title { font-weight: 700; margin-bottom: 6px; }
    .proj-card .pc-section {
      margin: 4px 0 4px 8px;
      padding: 3px 6px;
      border-left: 2px solid var(--vscode-panel-border);
      cursor: pointer;
    }
    .proj-card .pc-section:hover { border-left-color: var(--accent); }
    .proj-card .pc-task {
      margin: 2px 0 2px 12px;
      font-size: 11px;
      color: var(--muted);
    }

    .btn-sm {
      padding: 3px 8px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      background: transparent;
      color: var(--muted);
      font-size: 10px;
      cursor: pointer;
    }
    .btn-sm:hover { color: var(--fg); border-color: var(--fg); }
    #fresh-btn { display: none; margin-top: 4px; }
  </style>
</head>
<body>
  <!-- Build version stamp — changes every rebuild, proves latest HTML loaded -->
  <div style="background:#89b4fa;color:#1e1e2e;padding:4px;text-align:center;font-weight:700;font-size:10px;font-family:monospace;">
    HTML v3 — ${Date.now()}
  </div>

  <!-- Token input — shown until authenticated, replaced by chat -->
  <div class="box">
    <div class="row">
      <input id="tok" type="password" placeholder="Paste JWT from POST /teaching/dev-token" spellcheck="false" />
      <button class="btn-blue" id="btnsave">Save</button>
    </div>
  </div>

  <!-- Error banner — shown when token save fails or AI returns an error -->
  <div class="box" style="background:#f38ba8;color:#1e1e2e;font-weight:600;display:none;" id="errbox"></div>

  <!-- Chat message area — AI responses stream here character-by-character -->
  <div id="msgs"></div>

  <!-- Chat input — disabled until authenticated -->
  <div class="row">
    <textarea id="inp" placeholder="Type a message..." rows="2" disabled></textarea>
    <button class="btn-blue" id="btnsend" disabled>Send</button>
  </div>
  <div style="text-align:right;">
    <button class="btn-sm" id="fresh-btn" title="Clear conversation and start over">Start Fresh</button>
  </div>

  <!-- Hidden debug log — writes every incoming/outgoing message -->
  <div id="log"></div>

  <script>
    // ── Initialization ──────────────────────────────────────────────────
    const vscode = acquireVsCodeApi();

    // DOM references — every element exists in the HTML above (no nulls)
    const log    = document.getElementById('log');
    const msgs   = document.getElementById('msgs');
    const inp    = document.getElementById('inp');
    const btnsend = document.getElementById('btnsend');
    const tok    = document.getElementById('tok');
    const btnsave = document.getElementById('btnsave');
    const errbox = document.getElementById('errbox');
    const freshBtn = document.getElementById('fresh-btn');

    // State
    let auth = false;           // true after successful token save
    let streamBubble = null;    // DOM element being streamed into (null = no active stream)

    // ── Debug logger ────────────────────────────────────────────────────
    // Writes a timestamped entry to the hidden #log element.
    // dir: 'in' (from extension), 'out' (to extension), 'err' (error), '--' (system)
    function L(dir, type, detail) {
      const d = document.createElement('div');
      d.className = dir;
      d.textContent = new Date().toISOString().slice(11,23) + ' ' + dir + ' ' + type + (detail ? ' ' + detail : '');
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
      console.log(dir, type, detail);
    }

    // ── Chat rendering ──────────────────────────────────────────────────
    function addMsg(role, text) {
      const d = document.createElement('div');
      d.className = 'bubble ' + role;
      d.textContent = text;
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
    }

    // Appends text to the current streaming bubble, creating one if needed.
    function appendStream(text) {
      if (!streamBubble) {
        streamBubble = document.createElement('div');
        streamBubble.className = 'bubble ai';
        msgs.appendChild(streamBubble);
      }
      streamBubble.textContent += text;
      msgs.scrollTop = msgs.scrollHeight;
    }

    function finishStream() { streamBubble = null; }

    // ── Error banner ────────────────────────────────────────────────────
    function showErr(msg) { errbox.style.display = 'block'; errbox.textContent = msg; }
    function hideErr()     { errbox.style.display = 'none'; }

    // ── Auth state ──────────────────────────────────────────────────────
    function setReady(on) {
      auth = on;
      inp.disabled = !on;
      btnsend.disabled = !on;
      freshBtn.style.display = on ? 'inline-block' : 'none';
    }

    // ── Project card rendering ──────────────────────────────────────────
    function renderProjectCard(project) {
      const card = document.createElement('div');
      card.className = 'proj-card';
      let html = '<div class="pc-title">' + esc(project.title || 'Your Project') + '</div>';
      if (project.description) {
        html += '<div style="font-size:11px;color:var(--muted);margin-bottom:4px;">' + esc(project.description) + '</div>';
      }
      const sections = project.sections || [];
      for (const sec of sections) {
        html += '<div class="pc-section"><strong>' + esc(sec.name || 'Section') + '</strong>';
        html += ' <span style="color:var(--muted)">(' + (sec.tasks || []).length + ' tasks)</span>';
        for (const t of sec.tasks || []) {
          const done = t.status === 'passed' ? ' ✓' : '';
          html += '<div class="pc-task">• ' + esc(t.instructions || '') + done + '</div>';
        }
        html += '</div>';
      }
      card.innerHTML = html;
      msgs.appendChild(card);
      msgs.scrollTop = msgs.scrollHeight;
    }

    function esc(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // ── Button handlers ─────────────────────────────────────────────────
    // Save the dev token — sends to provider which stores in globalState.
    btnsave.addEventListener('click', () => {
      const t = tok.value.trim();
      L('out','save','len='+t.length);
      if (!t) return;
      vscode.postMessage({ type: 'setDevToken', token: t });
      tok.value = '';
    });

    // Send a chat message — triggers the onboard WS conversation.
    btnsend.addEventListener('click', () => {
      const t = inp.value.trim();
      L('out','send','len='+t.length+' auth='+auth);
      if (!t || !auth) return;
      inp.value = '';
      addMsg('you', t);
      vscode.postMessage({ type: 'sendMessage', content: t });
    });

    // Enter to send (Shift+Enter for newline).
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); btnsend.click(); }
    });

    freshBtn.addEventListener('click', () => {
      inp.value = '/fresh';
      btnsend.click();
    });
    // All extension→webview messages arrive here via VS Code postMessage.
    window.addEventListener('message', (e) => {
      const m = e.data;
      L('in', m.type, JSON.stringify(m).substring(0, 100));

      // authState — provider's response to getAuthState or auth change.
      if (m.type === 'authState') {
        L('in','--','authState authenticated='+m.authenticated);
        if (m.authenticated) {
          setReady(true);
          addMsg('ai', 'I\\'m your project architect! Describe the frontend project you want to build.');
        } else {
          setReady(false);
        }
      }

      // authResult — result of a setDevToken save attempt.
      if (m.type === 'authResult') {
        L('in','--','authResult success='+m.success);
        if (m.success) { hideErr(); } else { showErr('Save failed: '+(m.message||'unknown')); }
      }

      // Streaming tokens from the AI model (character by character).
      if (m.type === 'token') { appendStream(m.content||''); }

      // Info messages (tool execution results, warnings, etc.).
      if (m.type === 'info') { finishStream(); addMsg('ai', '(info) '+(m.content||'')); }

      // Error messages from the backend or extension.
      if (m.type === 'error') { finishStream(); showErr('❌ '+(m.content||m.message||'Error')); }

      // Session complete — model finished responding.
      if (m.type === 'done') { finishStream(); }

      // tool_call — the AI is executing an extension tool.
      if (m.type === 'tool_call') {
        finishStream();
        const args = typeof m.arguments === 'string' ? '' : JSON.stringify(m.arguments || {}).substring(0, 80);
        const d = document.createElement('div');
        d.className = 'bubble tool-call';
        d.textContent = '🔧 ' + (m.name || 'tool') + (args ? ' ' + args : '');
        msgs.appendChild(d);
        msgs.scrollTop = msgs.scrollHeight;
      }

      // phase_transition — the session state machine advanced.
      if (m.type === 'phase_transition') {
        finishStream();
        const d = document.createElement('div');
        d.className = 'phase-badge';
        d.textContent = '● ' + (m.phase || '').toUpperCase();
        msgs.appendChild(d);
        msgs.scrollTop = msgs.scrollHeight;
      }

      // project_created — architect finished building the project curriculum
      // or the student resumed a previous session.
      if (m.type === 'project_created') {
        finishStream();
        renderProjectCard(m.project);
      }
    });

    // ── Boot ────────────────────────────────────────────────────────────
    L('--','init','ready');
    vscode.postMessage({ type: 'getAuthState' }); // ask provider if token is stored
    setReady(false); // chat disabled until auth confirmed
  </script>
</body>
</html>`;
}
