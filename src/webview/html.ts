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
    /* Simple toggle switch styles */
    .switch {
      position: relative;
      display: inline-block;
      width: 34px;
      height: 20px;
    }
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .slider {
      position: absolute;
      cursor: pointer;
      top: 0; left: 0; right: 0; bottom: 0;
      background-color: var(--muted);
      transition: .2s;
      border-radius: 20px;
    }
    .slider:before {
      position: absolute;
      content: "";
      height: 14px;
      width: 14px;
      left: 3px;
      bottom: 3px;
      background-color: white;
      transition: .2s;
      border-radius: 50%;
    }
    input:checked + .slider {
      background-color: var(--accent);
    }
    input:checked + .slider:before {
      transform: translateX(14px);
    }
    /* Task style in list */
    .task-item {
      padding: 4px 6px;
      cursor: pointer;
      border-radius: 4px;
      margin: 2px 0;
      font-size: 11px;
      background: rgba(137,180,250,0.05);
      border-left: 2px solid var(--accent);
    }
    .task-item:hover {
      background: rgba(137,180,250,0.15);
    }
  </style>
</head>
<body>
  <div style="background:#89b4fa;color:#1e1e2e;padding:4px;text-align:center;font-weight:700;font-size:10px;font-family:monospace;">
    HTML v3 — ${Date.now()}
  </div>

  <!-- Demo Mode Toggle banner -->
  <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;margin-bottom:6px;background:var(--vscode-input-background);border:1px solid var(--vscode-panel-border);border-radius:6px;">
    <span style="font-weight:700;font-size:11px;color:var(--accent);">✨ PRESENTATION DEMO MODE</span>
    <label class="switch">
      <input type="checkbox" id="demoModeToggle">
      <span class="slider"></span>
    </label>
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
      <span style="font-weight:600;" id="chatHeader">Craftd Tutor</span>
      <button class="btn-red" id="btnDisconnect">Disconnect</button>
    </div>
    <div id="projectsBox" class="box" style="display:none;padding:6px 8px;">
      <div style="font-weight:600;margin-bottom:4px;" id="projectsBoxHeader">Your Projects</div>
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
    const demoModeToggle = document.getElementById('demoModeToggle');
    const chatHeader = document.getElementById('chatHeader');
    const projectsBoxHeader = document.getElementById('projectsBoxHeader');

    let auth = false;
    let streamBubble = null;
    let inSession = false;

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

    demoModeToggle.addEventListener('change', (e) => {
      const enabled = e.target.checked;
      L('out', 'toggleDemoMode', 'enabled=' + enabled);
      vscode.postMessage({ type: 'toggleDemoMode', enabled: enabled });
      if (enabled) {
        vscodeId.value = 'DEMO-2025';
      } else {
        vscodeId.value = '';
      }
    });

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
      if (inSession) {
        vscode.postMessage({ type: 'disconnectTutor' });
      } else {
        vscode.postMessage({ type: 'logout' });
      }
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
            el.style.cssText = 'padding:6px;cursor:pointer;border-radius:4px;margin:4px 0;font-size:12px;background:rgba(137,180,250,0.05);border:1px solid rgba(137,180,250,0.1);';
            el.addEventListener('mouseenter', function() { el.style.background = 'rgba(137,180,250,0.15)'; });
            el.addEventListener('mouseleave', function() { el.style.background = 'rgba(137,180,250,0.05)'; });

            // Show sections/tasks when a project is clicked
            el.addEventListener('click', function() {
              if (p.id) {
                projectsList.innerHTML = '<div style="color:var(--muted);font-size:11px;">Loading tasks...</div>';
                vscode.postMessage({ type: 'getTasks', projectId: p.id });
              }
            });
            projectsList.appendChild(el);
          });
        }
      }

      if (m.type === 'tasks') {
        projectsLoading.style.display = 'none';
        projectsBoxHeader.textContent = 'Select a Task to Begin';
        projectsList.innerHTML = '';
        const tasks = m.tasks;
        if (!tasks || tasks.length === 0) {
          projectsList.innerHTML = '<div style="color:var(--muted);font-style:italic;">No tasks in this project.</div>';
        } else {
          tasks.forEach(function(t) {
            const el = document.createElement('div');
            el.className = 'task-item';
            el.textContent = t.title || 'Untitled Task';
            el.addEventListener('click', function() {
              vscode.postMessage({
                type: 'connectTutor',
                projectId: t.project_id || '',
                taskId: t.id || '',
                taskTitle: t.title || ''
              });
            });
            projectsList.appendChild(el);
          });
        }
      }

      if (m.type === 'showChat') {
        inSession = true;
        chatHeader.textContent = m.taskTitle || 'Tutor Session';
        projectsBox.style.display = 'none'; // hide projects panel in session
        msgs.innerHTML = '';
        addMsg('ai', 'Tutor session started! Let\\'s begin.');
      }

      if (m.type === 'showWelcome') {
        inSession = false;
        chatHeader.textContent = 'Craftd Tutor';
        projectsBoxHeader.textContent = 'Your Projects';
        projectsBox.style.display = 'block';
        msgs.innerHTML = '';
        vscode.postMessage({ type: 'getProjects' });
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