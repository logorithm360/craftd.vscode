export function getWebviewContent(webviewUri: string): string {
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    :root {
      --bg: var(--vscode-sideBar-background, #1e1e2e);
      --fg: var(--vscode-foreground, #cdd6f4);
      --muted: var(--vscode-descriptionForeground, #6c7086);
      --accent: #89b4fa;
    }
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
    button:disabled { opacity: 0.5; cursor: default; }
    .btn-blue { background: var(--accent); color: #1e1e2e; }
    .btn-red  { background: #f38ba8; color: #1e1e2e; }
    .row { display: flex; gap: 6px; }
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
    #log .in  { color: var(--accent); }
    #log .out { color: #a6e3a1; }
    #log .err { color: #f38ba8; }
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
  </style>
</head>
<body>
  <div style="background:#89b4fa;color:#1e1e2e;padding:4px;text-align:center;font-weight:700;font-size:10px;font-family:monospace;">
    HTML v3 — ${Date.now()}
  </div>

  <!-- Connect section — shown when not authenticated -->
  <div id="connectSection" class="box">
    <div style="margin-bottom:6px;font-weight:600;">Connect VS Code to Craftd</div>
    <div class="row">
      <input id="vscodeId" type="text" placeholder="Paste VS Code ID from web settings..." spellcheck="false" />
      <button class="btn-blue" id="btnConnect">Connect</button>
    </div>
    <div style="margin-top:6px;font-size:11px;color:var(--muted);">
      Get your VS Code ID from the Craftd web app → Settings → Sync
    </div>
  </div>

  <!-- Error banner -->
  <div class="box" style="background:#f38ba8;color:#1e1e2e;font-weight:600;display:none;" id="errbox"></div>

  <!-- Chat section — shown when authenticated -->
  <div id="chatSection" style="display:none;flex:1;flex-direction:column;gap:8px;">
    <div class="row" style="justify-content:space-between;align-items:center;">
      <span style="font-weight:600;">Craftd Tutor</span>
      <button class="btn-red" id="btnDisconnect">Disconnect</button>
    </div>
    <div id="projectsBox" class="box" style="display:none;padding:6px 8px;">
      <div style="font-weight:600;margin-bottom:4px;">Your Projects</div>
      <div id="projectsList"></div>
      <div id="projectsLoading" style="color:var(--muted);font-size:11px;">Loading projects...</div>
      <div id="noProjects" style="color:var(--muted);font-style:italic;display:none;">
        No projects yet. Start a conversation to create one!
      </div>
    </div>
    <div id="msgs"></div>
    <div class="row">
      <textarea id="inp" placeholder="Type a message..." rows="2" disabled></textarea>
      <button class="btn-blue" id="btnsend" disabled>Send</button>
    </div>
  </div>

  <!-- Hidden debug log -->
  <div id="log"></div>

  <script>
    const vscode = acquireVsCodeApi();

    const log     = document.getElementById('log');
    const msgs    = document.getElementById('msgs');
    const inp     = document.getElementById('inp');
    const btnsend = document.getElementById('btnsend');
    const errbox  = document.getElementById('errbox');
    const vscodeId = document.getElementById('vscodeId');
    const btnConnect = document.getElementById('btnConnect');
    const btnDisconnect = document.getElementById('btnDisconnect');
    const connectSection = document.getElementById('connectSection');
    const chatSection = document.getElementById('chatSection');
    const projectsBox = document.getElementById('projectsBox');
    const projectsList = document.getElementById('projectsList');
    const projectsLoading = document.getElementById('projectsLoading');
    const noProjects = document.getElementById('noProjects');

    let auth = false;
    let streamBubble = null;

    function L(dir, type, detail) {
      const d = document.createElement('div');
      d.className = dir;
      d.textContent = new Date().toISOString().slice(11,23) + ' ' + dir + ' ' + type + (detail ? ' ' + detail : '');
      log.appendChild(d);
      log.scrollTop = log.scrollHeight;
      console.log(dir, type, detail);
    }

    function addMsg(role, text) {
      const d = document.createElement('div');
      d.className = 'bubble ' + role;
      d.textContent = text;
      msgs.appendChild(d);
      msgs.scrollTop = msgs.scrollHeight;
    }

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

    function showErr(msg) { errbox.style.display = 'block'; errbox.textContent = msg; }
    function hideErr()     { errbox.style.display = 'none'; }

    function showAuthenticated(on) {
      auth = on;
      connectSection.style.display = on ? 'none' : 'block';
      chatSection.style.display = on ? 'flex' : 'none';
      inp.disabled = !on;
      btnsend.disabled = !on;
      if (on) {
        vscodeId.value = '';
        projectsBox.style.display = 'block';
        projectsList.innerHTML = '';
        projectsLoading.style.display = 'block';
        noProjects.style.display = 'none';
        vscode.postMessage({ type: 'getProjects' });
      } else {
        projectsBox.style.display = 'none';
        projectsList.innerHTML = '';
      }
    }

    btnConnect.addEventListener('click', () => {
      const id = vscodeId.value.trim();
      L('out','connect','len='+id.length);
      if (!id) return;
      btnConnect.disabled = true;
      btnConnect.textContent = 'Connecting...';
      hideErr();
      vscode.postMessage({ type: 'connectVscode', vscodeId: id });
    });

    btnDisconnect.addEventListener('click', () => {
      L('out','disconnect','');
      vscode.postMessage({ type: 'logout' });
    });

    btnsend.addEventListener('click', () => {
      const t = inp.value.trim();
      L('out','send','len='+t.length+' auth='+auth);
      if (!t || !auth) return;
      inp.value = '';
      addMsg('you', t);
      vscode.postMessage({ type: 'sendMessage', content: t });
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); btnsend.click(); }
    });

    window.addEventListener('message', (e) => {
      const m = e.data;
      L('in', m.type, JSON.stringify(m).substring(0, 100));

      if (m.type === 'authState') {
        L('in','--','authState authenticated='+m.authenticated);
        showAuthenticated(m.authenticated);
        if (m.authenticated) {
          addMsg('ai', 'I\\'m your project architect! Describe the frontend project you want to build.');
        }
      }

      if (m.type === 'authResult') {
        btnConnect.disabled = false;
        btnConnect.textContent = 'Connect';
        L('in','--','authResult success='+m.success);
        if (m.success) {
          hideErr();
        } else {
          showErr('Connection failed: '+(m.message||'Invalid VS Code ID'));
        }
      }

      if (m.type === 'projects') {
        projectsLoading.style.display = 'none';
        projectsList.innerHTML = '';
        const list = m.projects;
        if (!list || list.length === 0) {
          noProjects.style.display = 'block';
        } else {
          noProjects.style.display = 'none';
          list.forEach(function(p) {
            const el = document.createElement('div');
            el.textContent = p.title || 'Untitled Project';
            el.title = 'Sections: ' + ((p.sections||[]).length);
            el.style.cssText = 'padding:4px 6px;cursor:pointer;border-radius:4px;margin:2px 0;font-size:12px;';
            el.addEventListener('mouseenter', function() { el.style.background = 'rgba(137,180,250,0.1)'; });
            el.addEventListener('mouseleave', function() { el.style.background = 'transparent'; });
            projectsList.appendChild(el);
          });
        }
      }

      if (m.type === 'token') { appendStream(m.content||''); }

      if (m.type === 'info') { finishStream(); addMsg('ai', '(info) '+(m.content||'')); }

      if (m.type === 'error') { finishStream(); showErr('\u274c '+(m.content||m.message||'Error')); }

      if (m.type === 'done') { finishStream(); }

      if (m.type === 'project_created') {
        finishStream();
        addMsg('ai', 'Project created: ' + (m.project?.title || '') + ' with ' + ((m.project?.sections||[]).length) + ' sections. Select a task below.');
        projectsLoading.style.display = 'block';
        vscode.postMessage({ type: 'getProjects' });
      }
    });

    L('--','init','ready');
    vscode.postMessage({ type: 'getAuthState' });
    showAuthenticated(false);
  </script>
</body>
</html>`;
}
