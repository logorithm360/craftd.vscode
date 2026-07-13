export function getProjectWebviewContent(): string {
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
      --input-bg: var(--vscode-input-background, #262637);
      --border: var(--vscode-panel-border, #313244);
    }
    body {
      font-family: var(--vscode-font-family, 'Segoe UI', sans-serif);
      font-size: 12px;
      color: var(--fg);
      background: var(--bg);
      height: 100vh;
      display: flex;
      flex-direction: column;
    }

    /* Tabs */
    .tabs {
      display: flex;
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }
    .tab {
      flex: 1;
      text-align: center;
      padding: 8px 4px;
      cursor: pointer;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      border-bottom: 2px solid transparent;
      transition: all 0.15s;
      background: none;
      border-left: none;
      border-right: none;
      border-top: none;
    }
    .tab:hover { color: var(--fg); }
    .tab.active { color: var(--accent); border-bottom-color: var(--accent); }

    /* Panels */
    .panel { display: none; flex: 1; overflow-y: auto; padding: 10px; flex-direction: column; gap: 6px; }
    .panel.active { display: flex; }

    /* Shared */
    .btn {
      padding: 6px 12px;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-weight: 600;
      font-size: 12px;
      width: 100%;
      text-align: center;
    }
    .btn-primary { background: var(--accent); color: #1e1e2e; }
    .btn-primary:hover { opacity: 0.9; }
    .btn-secondary { background: transparent; color: var(--fg); border: 1px solid var(--border); }
    .btn-secondary:hover { background: rgba(255,255,255,0.04); }
    .btn-danger { background: transparent; color: #f38ba8; border: 1px solid #f38ba8; }
    .btn-danger:hover { background: rgba(243,139,168,0.1); }

    input {
      width: 100%;
      padding: 6px 8px;
      border: 1px solid var(--border);
      border-radius: 4px;
      background: var(--input-bg);
      color: var(--fg);
      font-family: inherit;
      font-size: 11px;
    }
    input:focus { border-color: var(--accent); outline: none; }

    .label {
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      color: var(--muted);
      letter-spacing: 0.5px;
      margin-top: 4px;
    }
    .muted { font-size: 11px; color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 10px;
      font-weight: 600;
    }
    .badge-green { background: rgba(166,227,161,0.15); color: #a6e3a1; }
    .badge-blue { background: rgba(137,180,250,0.15); color: #89b4fa; }

    .card {
      padding: 8px;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: var(--input-bg);
      cursor: pointer;
      transition: border-color 0.15s;
    }
    .card:hover { border-color: var(--accent); }
    .card-title { font-weight: 600; margin-bottom: 2px; }
    .card-meta { font-size: 10px; color: var(--muted); }

    .tool-item {
      padding: 4px 0;
      font-size: 11px;
      border-bottom: 1px solid var(--border);
    }
    .tool-item:last-child { border-bottom: none; }
    .tool-name { font-weight: 600; font-family: monospace; font-size: 11px; }
    .tool-desc { font-size: 10px; color: var(--muted); }

    .status-row {
      padding: 6px;
      border-radius: 4px;
      font-size: 11px;
      text-align: center;
    }
    .status-ok { background: rgba(166,227,161,0.1); color: #a6e3a1; }
    .status-warn { background: rgba(250,179,135,0.1); color: #fab387; }
    .status-err { background: rgba(243,139,168,0.1); color: #f38ba8; }
  </style>
</head>
<body>
  <div class="tabs">
    <button class="tab active" data-panel="projects">🏠 Projects</button>
    <button class="tab" data-panel="settings">⚙️ Settings</button>
    <button class="tab" data-panel="tools">🔧 Tools</button>
  </div>

  <!-- Projects panel -->
  <div class="panel active" id="panel-projects">
    <div id="project-status" class="status-row status-warn">Checking identity...</div>
    <div id="reconnect-box" style="display:none;">
      <button class="btn btn-primary" id="btn-reconnect">🔄 Reconnect</button>
      <p class="muted" style="margin-top:4px;">Load all projects and resume your session</p>
    </div>
    <div class="label">Your Projects</div>
    <div id="project-list"></div>
    <div id="project-detail" style="display:none;"></div>
  </div>

  <!-- Settings panel -->
  <div class="panel" id="panel-settings">
    <div class="label">Dev Token</div>
    <input id="settings-token" type="password" placeholder="Paste JWT from POST /teaching/dev-token" spellcheck="false" />
    <button class="btn btn-primary" id="btn-save-token">Save Token</button>
    <div style="margin-top:12px;"></div>
    <div class="label">Account</div>
    <div id="settings-user" class="muted">Not logged in</div>
    <button class="btn btn-secondary" id="btn-login" style="margin-top:4px;">🔑 Login / Create Account</button>
    <button class="btn btn-danger" id="btn-logout" style="margin-top:4px;display:none;">🚪 Logout</button>
    <button class="btn btn-secondary" id="btn-switch" style="margin-top:4px;display:none;">🔄 Switch Account</button>
  </div>

  <!-- Tools panel -->
  <div class="panel" id="panel-tools">
    <div class="label">Available Tools</div>
    <div id="tools-list"></div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    let identifiedUser = null;

    // Tab switching
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById('panel-' + tab.dataset.panel).classList.add('active');
      });
    });

    // Reconnect
    document.getElementById('btn-reconnect').addEventListener('click', () => {
      vscode.postMessage({ type: 'reconnect' });
    });

    // Settings
    document.getElementById('btn-save-token').addEventListener('click', () => {
      const t = document.getElementById('settings-token').value.trim();
      if (t) vscode.postMessage({ type: 'setDevToken', token: t });
    });
    document.getElementById('btn-login').addEventListener('click', () => {
      vscode.postMessage({ type: 'login' });
    });
    document.getElementById('btn-logout').addEventListener('click', () => {
      vscode.postMessage({ type: 'logout' });
    });
    document.getElementById('btn-switch').addEventListener('click', () => {
      vscode.postMessage({ type: 'switchAccount' });
    });

    // Render helpers
    function setStatus(className, text) {
      const el = document.getElementById('project-status');
      el.className = 'status-row ' + className;
      el.textContent = text;
    }

    function showReconnect(username) {
      setStatus('status-ok', 'Welcome back, ' + username + '!');
      document.getElementById('reconnect-box').style.display = 'block';
    }

    function showProjects(projects) {
      const list = document.getElementById('project-list');
      if (!projects || projects.length === 0) {
        list.innerHTML = '<p class="muted">No projects yet. Open the Tutor tab to create one.</p>';
        return;
      }
      let html = '';
      for (const p of projects) {
        html += '<div class="card" data-id="' + p.id + '" style="margin:4px 0;">' +
          '<div class="card-title">' + esc(p.title || 'Untitled') + '</div>' +
          '<div class="card-meta">' + (p.section_count || 0) + ' sections | ' + (p.status || 'unknown') + '</div>' +
          '</div>';
      }
      list.innerHTML = html;
      list.querySelectorAll('.card').forEach(c => {
        c.addEventListener('click', () => {
          vscode.postMessage({ type: 'openProject', projectId: c.dataset.id });
        });
      });
    }

    function showProjectDetail(project) {
      const detail = document.getElementById('project-detail');
      detail.style.display = 'block';
      const sections = project.sections || [];
      let html = '<div class="label" style="margin:8px 0 4px;">' + esc(project.title || '') + '</div>';
      for (const s of sections) {
        html += '<div style="margin-left:4px;margin-top:4px;"><strong>' + esc(s.name) + '</strong>';
        html += ' <span class="muted">(' + (s.tasks||[]).length + ' tasks)</span></div>';
        for (const t of s.tasks||[]) {
          html += '<div style="margin-left:12px;font-size:10px;color:var(--muted);">• ' + esc(t.instructions||'') + '</div>';
        }
      }
      detail.innerHTML = html;
    }

    function renderTools(tools) {
      const list = document.getElementById('tools-list');
      let html = '';
      for (const t of tools || []) {
        html += '<div class="tool-item">' +
          '<div class="tool-name">' + esc(t.function?.name || t.name || '') + '</div>' +
          '<div class="tool-desc">' + esc(t.function?.description || t.description || '') + '</div>' +
          '</div>';
      }
      list.innerHTML = html || '<p class="muted">No tools loaded</p>';
    }

    function updateAuthState(auth, user) {
      document.getElementById('btn-login').style.display = auth ? 'none' : 'block';
      document.getElementById('btn-logout').style.display = auth ? 'block' : 'none';
      document.getElementById('btn-switch').style.display = auth ? 'block' : 'none';
      document.getElementById('settings-user').textContent = auth
        ? 'Logged in as ' + (user?.username || user?.email || 'Unknown')
        : 'Not logged in';
    }

    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

    // Incoming messages
    window.addEventListener('message', (e) => {
      const m = e.data;
      if (m.type === 'identifyResult') {
        if (m.found) {
          identifiedUser = m.user;
          showReconnect(m.user?.username || m.user?.email || 'unknown');
        } else {
          setStatus('status-warn', 'Not identified — login to get started');
        }
      }
      if (m.type === 'authState') {
        updateAuthState(m.authenticated, m.user);
        if (m.authenticated && identifiedUser) {
          showReconnect(identifiedUser.username || identifiedUser.email);
        }
      }
      if (m.type === 'projects') { showProjects(m.projects); }
      if (m.type === 'projectDetail') { showProjectDetail(m.project); }
      if (m.type === 'tools') { renderTools(m.tools); }
    });

    // Init — request auth state + tools
    vscode.postMessage({ type: 'getAuthState' });
    vscode.postMessage({ type: 'getTools' });
  </script>
</body>
</html>`;
}
