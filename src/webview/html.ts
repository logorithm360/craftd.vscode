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
      --card-bg: var(--vscode-input-background, #262637);
      --text: var(--vscode-foreground, #cdd6f4);
      --muted: var(--vscode-descriptionForeground, #6c7086);
      --border: var(--vscode-panel-border, #313244);
      --accent: #89b4fa;
      --accent-hover: #b4d0fb;
      --success: #a6e3a1;
      --error: #f38ba8;
      --warning: #fab387;
      --radius: 8px;
      --font: var(--vscode-font-family, 'Segoe UI', sans-serif);
      --font-mono: var(--vscode-editor-font-family, 'Cascadia Code', monospace);
    }
    body {
      font-family: var(--font);
      font-size: 13px;
      color: var(--text);
      background: var(--bg);
      height: 100vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    /* ---- Auth bar ---- */
    #auth-bar {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border);
      background: var(--card-bg);
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex-shrink: 0;
    }
    #auth-bar.hidden { display: none; }
    .hidden { display: none !important; }
    #auth-bar .auth-label {
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
    }
    .auth-row {
      display: flex;
      gap: 6px;
    }
    #dev-token-input {
      flex: 1;
      padding: 6px 8px;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-mono);
      font-size: 11px;
      outline: none;
    }
    #dev-token-input:focus { border-color: var(--accent); }

    .btn {
      padding: 6px 12px;
      border-radius: var(--radius);
      border: none;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
      white-space: nowrap;
    }
    .btn-primary { background: var(--accent); color: #1e1e2e; }
    .btn-primary:hover { background: var(--accent-hover); }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
    .btn-secondary { background: transparent; color: var(--text); border: 1px solid var(--border); }
    .btn-secondary:hover { background: rgba(255,255,255,0.04); }
    .btn-sm { padding: 4px 8px; font-size: 11px; }

    /* ---- Chat area ---- */
    .chat-messages {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-height: 0;
    }
    .chat-bubble {
      max-width: 95%;
      padding: 8px 12px;
      border-radius: var(--radius);
      font-size: 13px;
      line-height: 1.5;
      word-wrap: break-word;
      white-space: pre-wrap;
    }
    .chat-bubble.tutor {
      align-self: flex-start;
      background: var(--card-bg);
      border: 1px solid var(--border);
    }
    .chat-bubble.tutor.streaming {
      border-left: 2px solid var(--accent);
    }
    .chat-bubble.info {
      align-self: center;
      background: none;
      font-size: 11px;
      color: var(--muted);
      font-style: italic;
      border: none;
      padding: 4px;
    }
    .chat-bubble.error {
      align-self: center;
      background: rgba(243,139,168,0.1);
      border: 1px solid var(--error);
      font-size: 11px;
      color: var(--error);
      padding: 6px 10px;
    }

    /* ---- Project card (after creation) ---- */
    .project-card {
      align-self: flex-start;
      width: 100%;
      border: 1px solid var(--accent);
      border-radius: var(--radius);
      background: rgba(137,180,250,0.05);
      overflow: hidden;
    }
    .project-card .pc-header {
      padding: 10px 12px;
      background: rgba(137,180,250,0.1);
      font-weight: 700;
      font-size: 13px;
    }
    .project-card .pc-desc {
      padding: 8px 12px;
      font-size: 11px;
      color: var(--muted);
      border-bottom: 1px solid var(--border);
    }
    .project-card .section-item {
      border-bottom: 1px solid var(--border);
    }
    .project-card .section-header {
      padding: 8px 12px;
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .project-card .section-header:hover { background: rgba(137,180,250,0.05); }
    .project-card .section-tasks {
      display: none;
      padding: 0 12px 8px;
    }
    .project-card .section-tasks.expanded { display: block; }
    .task-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px;
      margin: 2px 0;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .task-item:hover { background: rgba(137,180,250,0.08); }
    .task-item .task-dot { margin-right: 8px; color: var(--muted); }
    .task-item .task-start {
      padding: 3px 8px;
      border-radius: 4px;
      background: var(--accent);
      color: #1e1e2e;
      font-size: 10px;
      font-weight: 700;
      border: none;
      cursor: pointer;
      white-space: nowrap;
    }
    .task-item .task-start:hover { background: var(--accent-hover); }

    /* ---- Input bar ---- */
    .input-bar {
      padding: 10px 12px;
      border-top: 1px solid var(--border);
      display: flex;
      gap: 8px;
      align-items: flex-end;
      flex-shrink: 0;
    }
    .input-bar textarea {
      flex: 1;
      padding: 8px 10px;
      border: 1px solid var(--border);
      border-radius: var(--radius);
      background: var(--card-bg);
      color: var(--text);
      font-family: var(--font);
      font-size: 12px;
      outline: none;
      resize: none;
      min-height: 36px;
      max-height: 120px;
      line-height: 1.4;
    }
    .input-bar textarea:focus { border-color: var(--accent); }
    .input-bar .btn-send {
      padding: 8px 14px;
      flex-shrink: 0;
    }

    /* ---- Status bar ---- */
    .status-bar {
      padding: 6px 12px;
      border-top: 1px solid var(--border);
      font-size: 11px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .status-dot.connected { background: var(--success); }
    .status-dot.disconnected { background: var(--error); }
    .status-dot.connecting { background: var(--warning); animation: pulse 1s infinite; }
    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }

    /* ---- Debug log ---- */
    #debug-log {
      display: block;
      max-height: 100px;
      overflow-y: auto;
      padding: 6px 12px;
      border-top: 1px dashed var(--border);
      background: rgba(0,0,0,0.15);
      font-family: var(--font-mono);
      font-size: 10px;
      color: var(--muted);
      line-height: 1.6;
      flex-shrink: 0;
    }
    #debug-log .dl-entry { margin: 1px 0; }
    #debug-log .dl-in { color: var(--accent); }
    #debug-log .dl-out { color: var(--success); }
    #debug-log .dl-err { color: var(--error); }
  </style>
</head>
<body>
  <!-- Status banner — always visible -->
  <div id="status-banner" style="padding:8px 12px;background:#f38ba8;color:#1e1e2e;font-weight:700;font-size:12px;text-align:center;display:none;">
    <span id="banner-text"></span>
    <button id="btn-retry" style="margin-left:10px;padding:3px 8px;border:1px solid #1e1e2e;border-radius:4px;background:transparent;color:#1e1e2e;font-weight:700;cursor:pointer;font-size:11px;display:none;">Retry</button>
  </div>

  <!-- Auth bar (hidden when authenticated) -->
  <div id="auth-bar">
    <span class="auth-label" id="auth-label">Paste your dev token to start</span>
    <div class="auth-row">
      <input id="dev-token-input" type="password" placeholder="JWT from POST /teaching/dev-token" spellcheck="false" />
      <button class="btn btn-primary" id="btn-save-token">Save</button>
    </div>
    <span id="auth-hint" style="font-size:10px;color:var(--muted)">Ctrl+Enter to submit or use Command Palette: Craftd: Set Dev Token</span>
  </div>

  <!-- Tutor Header -->
  <div id="tutor-header" class="hidden" style="padding: 10px 12px; border-bottom: 1px solid var(--border); background: var(--card-bg); display: flex; align-items: center; flex-shrink: 0;">
    <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
      <div>
        <div style="font-weight: 700; font-size: 13px;">Craftd Tutor</div>
        <div id="tutor-task-title" style="font-size: 11px; color: var(--muted);">Task: Loading...</div>
      </div>
      <button class="btn btn-secondary btn-sm" id="btn-back-projects">Back</button>
    </div>
  </div>

  <!-- Project Selection -->
  <div id="project-selection-container" class="hidden" style="padding: 10px 12px; border-bottom: 1px solid var(--border); background: var(--card-bg); display: flex; flex-direction: column; gap: 6px; flex-shrink: 0;">
    <span class="auth-label">SELECT EXISTING PROJECT</span>
    <select id="project-select" style="width: 100%; padding: 6px 8px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg); color: var(--text); outline: none; font-size: 12px;">
      <option value="">-- Create new project (Describe below) --</option>
    </select>

    <div id="task-list-container" class="hidden" style="margin-top: 6px; display: flex; flex-direction: column; gap: 6px;">
      <span class="auth-label">TASKS</span>
      <div id="task-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto; border: 1px solid var(--border); border-radius: var(--radius); padding: 6px; background: var(--bg);">
        <!-- Tasks will be rendered here -->
      </div>
    </div>
  </div>

  <!-- Chat messages -->
  <div class="chat-messages" id="chat-messages"></div>

  <!-- Input bar -->
  <div class="input-bar" id="input-bar">
    <textarea id="chat-input" placeholder="Describe the project you want to build..." rows="2"></textarea>
    <button class="btn btn-primary btn-send" id="btn-send">Send</button>
  </div>

  <!-- Status -->
  <div class="status-bar">
    <span class="status-dot disconnected" id="status-dot"></span>
    <span id="status-text">Disconnected — add your dev token to begin</span>
  </div>
  <div id="debug-log"></div>

  <script>
    // ---- Debug log ----
    const debugLog = document.getElementById('debug-log');

    function dlog(dir, type, detail) {
      const ts = new Date().toISOString().split('T')[1].slice(0,12);
      const entry = document.createElement('div');
      entry.className = 'dl-entry dl-' + dir;
      entry.textContent = ts + ' ' + dir + ' ' + type + (detail ? ': ' + detail : '');
      debugLog.appendChild(entry);
      debugLog.scrollTop = debugLog.scrollHeight;
      console.log(dir, type, detail);
    }

    const vscode = acquireVsCodeApi();
    dlog('--', 'init', 'vscode api acquired');
    let msgCount = 0;
    let isAuthenticated = false;
    let isStreaming = false;
    const banner = document.getElementById('status-banner');
    const bannerText = document.getElementById('banner-text');
    const btnRetry = document.getElementById('btn-retry');

    function showBanner(color, text, showRetry) {
      banner.style.display = 'block';
      banner.style.background = color;
      bannerText.textContent = text;
      btnRetry.style.display = showRetry ? 'inline-block' : 'none';
    }

    function hideBanner() {
      banner.style.display = 'none';
    }

    btnRetry.addEventListener('click', () => {
      dlog('out', 'retry', 're-requesting auth state');
      vscode.postMessage({ type: 'getAuthState' });
    });
    let currentBubble = null;
    let currentProjectId = null;
    let currentProjectData = null;

    const chatMessages = document.getElementById('chat-messages');
    const chatInput = document.getElementById('chat-input');
    const btnSend = document.getElementById('btn-send');
    const authBar = document.getElementById('auth-bar');
    const authLabel = document.getElementById('auth-label');
    const authHint = document.getElementById('auth-hint');
    const devTokenInput = document.getElementById('dev-token-input');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');

    const tutorHeader = document.getElementById('tutor-header');
    const tutorTaskTitle = document.getElementById('tutor-task-title');
    const btnBackProjects = document.getElementById('btn-back-projects');
    const projectSelectionContainer = document.getElementById('project-selection-container');
    const projectSelect = document.getElementById('project-select');
    const taskListContainer = document.getElementById('task-list-container');
    const taskList = document.getElementById('task-list');
    const inputBar = document.getElementById('input-bar');

    function setStatus(type, text) {
      statusDot.className = 'status-dot ' + type;
      statusText.textContent = text;
    }

    function setAuthVisible(visible) {
      authBar.classList.toggle('hidden', !visible);
      if (visible && devTokenInput) {
        devTokenInput.placeholder = 'JWT from POST /teaching/dev-token';
      }
    }

    function updateAuthUi() {
      if (!authLabel || !authHint) return;
      if (isAuthenticated) {
        authLabel.textContent = 'You are connected. Paste a different token to replace it.';
        authHint.textContent = 'Use a new dev token if you need to switch accounts. You can also use Command Palette: Craftd: Set Dev Token.';
      } else {
        authLabel.textContent = 'Paste your dev token to start';
        authHint.textContent = 'Ctrl+Enter to submit';
      }
    }

    function setSending(active) {
      isStreaming = active;
      btnSend.disabled = active;
      chatInput.disabled = active;
      if (!active) chatInput.focus();
    }

    // ---- Chat rendering ----
    function addBubble(className, content) {
      const div = document.createElement('div');
      div.className = 'chat-bubble ' + className;
      div.textContent = content;
      chatMessages.appendChild(div);
      scrollDown();
      return div;
    }

    function addInfo(text) {
      const div = document.createElement('div');
      div.className = 'chat-bubble info';
      div.textContent = text;
      chatMessages.appendChild(div);
      scrollDown();
    }

    function addError(text) {
      const div = document.createElement('div');
      div.className = 'chat-bubble error';
      div.textContent = text;
      chatMessages.appendChild(div);
      scrollDown();
    }

    function startStream() {
      currentBubble = document.createElement('div');
      currentBubble.className = 'chat-bubble tutor streaming';
      chatMessages.appendChild(currentBubble);
      scrollDown();
    }

    function appendToken(token) {
      if (!currentBubble) startStream();
      currentBubble.textContent += token;
      scrollDown();
    }

    function finishStream() {
      if (currentBubble) {
        currentBubble.classList.remove('streaming');
        currentBubble = null;
      }
    }

    function scrollDown() {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function renderProjectsDropdown(projects) {
      dlog('in', 'renderProjectsDropdown', 'count=' + projects.length);
      if (!projectSelect) return;

      // Clear existing options, keep the default one
      projectSelect.innerHTML = '<option value="">-- Create new project (Describe below) --</option>';

      if (projects.length > 0) {
        projectSelectionContainer.classList.remove('hidden');
        projects.forEach(p => {
          const opt = document.createElement('option');
          opt.value = p.id;
          const sectionLabel = p.section_count !== undefined ? ' (' + p.section_count + ' sections)' : '';
          opt.textContent = (p.title || 'Untitled Project') + sectionLabel;
          projectSelect.appendChild(opt);
        });
      } else {
        projectSelectionContainer.classList.add('hidden');
      }
    }

    if (projectSelect) {
      projectSelect.addEventListener('change', () => {
        const projectId = projectSelect.value;
        dlog('out', 'projectSelectChange', 'id=' + projectId);
        if (projectId) {
          taskListContainer.classList.add('hidden');
          taskList.innerHTML = '<div style="color:var(--muted); font-size:11px; font-style:italic; text-align:center; padding:8px;">Loading tasks...</div>';
          taskListContainer.classList.remove('hidden');
          vscode.postMessage({ type: 'getTasks', projectId });
        } else {
          taskListContainer.classList.add('hidden');
          taskList.innerHTML = '';
        }
      });
    }

    if (btnBackProjects) {
      btnBackProjects.addEventListener('click', () => {
        dlog('out', 'disconnectTutor', 'back button clicked');
        vscode.postMessage({ type: 'disconnectTutor' });
      });
    }

    function renderTasksList(tasks) {
      dlog('in', 'renderTasksList', 'count=' + tasks.length);
      if (!taskList) return;
      taskList.innerHTML = '';

      if (tasks.length === 0) {
        taskList.innerHTML = '<div style="color:var(--muted); font-size:11px; font-style:italic; text-align:center; padding:8px;">No tasks found in this project.</div>';
        return;
      }

      tasks.forEach(task => {
        const item = document.createElement('div');
        item.style.display = 'flex';
        item.style.alignItems = 'center';
        item.style.justifyContent = 'space-between';
        item.style.padding = '6px 8px';
        item.style.borderBottom = '1px solid var(--border)';
        item.style.fontSize = '12px';
        item.style.gap = '8px';

        const infoDiv = document.createElement('div');
        infoDiv.style.display = 'flex';
        infoDiv.style.flexDirection = 'column';
        infoDiv.style.gap = '2px';
        infoDiv.style.flex = '1';
        infoDiv.style.minWidth = '0';

        const instructionsSpan = document.createElement('span');
        instructionsSpan.style.fontWeight = '600';
        instructionsSpan.style.whiteSpace = 'nowrap';
        instructionsSpan.style.overflow = 'hidden';
        instructionsSpan.style.textOverflow = 'ellipsis';
        instructionsSpan.textContent = task.instructions || 'Task Instructions';
        instructionsSpan.title = task.instructions || '';
        infoDiv.appendChild(instructionsSpan);

        const metaDiv = document.createElement('div');
        metaDiv.style.display = 'flex';
        metaDiv.style.gap = '6px';
        metaDiv.style.fontSize = '10px';
        metaDiv.style.color = 'var(--muted)';

        if (task.difficulty) {
          const diffBadge = document.createElement('span');
          diffBadge.style.background = 'rgba(137,180,250,0.15)';
          diffBadge.style.color = 'var(--accent)';
          diffBadge.style.padding = '1px 4px';
          diffBadge.style.borderRadius = '4px';
          diffBadge.textContent = task.difficulty;
          metaDiv.appendChild(diffBadge);
        }

        if (task.passed) {
          const passedSpan = document.createElement('span');
          passedSpan.style.color = 'var(--success)';
          passedSpan.style.fontWeight = 'bold';
          passedSpan.textContent = '✓ passed';
          metaDiv.appendChild(passedSpan);
        }

        if (task.attempts !== undefined) {
          const attemptsSpan = document.createElement('span');
          attemptsSpan.textContent = '(' + task.attempts + ' att.)';
          metaDiv.appendChild(attemptsSpan);
        }

        infoDiv.appendChild(metaDiv);
        item.appendChild(infoDiv);

        const startBtn = document.createElement('button');
        startBtn.className = 'task-start';
        startBtn.style.padding = '3px 8px';
        startBtn.style.borderRadius = '4px';
        startBtn.style.background = 'var(--accent)';
        startBtn.style.color = '#1e1e2e';
        startBtn.style.fontSize = '10px';
        startBtn.style.fontWeight = '700';
        startBtn.style.border = 'none';
        startBtn.style.cursor = 'pointer';
        startBtn.style.whiteSpace = 'nowrap';
        startBtn.textContent = 'Start';

        startBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const projectId = projectSelect.value;
          dlog('out', 'startTask', 'projectId=' + projectId + ' taskId=' + task.id);
          vscode.postMessage({
            type: 'connectTutor',
            projectId,
            taskId: task.id,
            taskTitle: task.instructions
          });
        });

        item.appendChild(startBtn);
        taskList.appendChild(item);
      });
    }

    // ---- Project card rendering ----
    function renderProjectCard(project) {
      currentProjectId = project.id;
      currentProjectData = project;

      const card = document.createElement('div');
      card.className = 'project-card';
      card.id = 'project-card';

      let html = '<div class="pc-header">' + escapeHtml(project.title || 'Your Project') + '</div>';
      if (project.description) {
        html += '<div class="pc-desc">' + escapeHtml(project.description) + '</div>';
      }

      const sections = project.sections || [];
      for (const sec of sections) {
        html += '<div class="section-item">';
        html += '<div class="section-header" data-section="' + sec.id + '">';
        html += '<span>' + escapeHtml((sec.order_index || 0) + 1) + '. ' + escapeHtml(sec.name || 'Section') + '</span>';
        html += '<span style="font-size:10px;color:var(--muted)">' + (sec.tasks || []).length + ' tasks</span>';
        html += '</div>';
        html += '<div class="section-tasks" id="tasks-' + sec.id + '">';
        for (const task of sec.tasks || []) {
          html += '<div class="task-item">';
          html += '<span><span class="task-dot">•</span>' + escapeHtml(task.instructions || '') + '</span>';
          html += '<button class="task-start" data-task-id="' + task.id + '">Start</button>';
          html += '</div>';
        }
        html += '</div>';
        html += '</div>';
      }

      card.innerHTML = html;
      chatMessages.appendChild(card);
      scrollDown();

      card.querySelectorAll('.section-header').forEach(header => {
        header.addEventListener('click', () => {
          const sid = header.dataset.section;
          const tasksEl = document.getElementById('tasks-' + sid);
          if (tasksEl) tasksEl.classList.toggle('expanded');
        });
      });

      card.querySelectorAll('.task-start').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const taskId = btn.dataset.taskId;
          vscode.postMessage({ type: 'connectTutor', projectId: currentProjectId, taskId });
        });
      });
    }

    // ---- Message sending ----
    function sendMessage() {
      const text = chatInput.value.trim();
      dlog('out', 'sendMessage', 'len=' + text.length + ' auth=' + isAuthenticated + ' streaming=' + isStreaming);
      if (!text || isStreaming) { dlog('err', 'sendMessage', 'blocked'); return; }

      chatInput.value = '';
      setSending(true);
      addBubble('tutor', text);
      finishStream();
      vscode.postMessage({ type: 'sendMessage', content: text });
    }

    btnSend.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      sendMessage();
    };
    btnSend.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sendMessage();
    });
    chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    document.getElementById('btn-save-token').addEventListener('click', () => {
      const token = devTokenInput.value.trim();
      dlog('out', 'setDevToken', 'length=' + token.length);
      if (!token) { dlog('err', 'setDevToken', 'empty token'); return; }
      vscode.postMessage({ type: 'setDevToken', token });
      devTokenInput.value = '';
    });

    devTokenInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        document.getElementById('btn-save-token').click();
      }
    });

    // ---- Incoming messages ----
    window.addEventListener('message', (event) => {
      const msg = event.data;
      msgCount++;
      dlog('in', msg.type, JSON.stringify(msg).substring(0, 120));
      
      // Update banner on first message received
      if (msgCount === 1) {
        showBanner('#a6e3a1', 'MSG RECEIVED — webview communication works', false);
      }
      
      // Update banner count every message
      bannerText.textContent = 'Messages received: ' + msgCount + ' | Last: ' + msg.type;
      switch (msg.type) {
        case 'authState':
          isAuthenticated = !!msg.authenticated;
          setAuthVisible(true);
          updateAuthUi();
          if (isAuthenticated) {
            setStatus('connected', 'Ready. Describe your project idea below.');
            addInfo('Welcome! I\'m your project architect. Describe the frontend project you\'d like to build, and I\'ll help you plan it into sections and tasks.');
            vscode.postMessage({ type: 'getProjects' });
          } else {
            setStatus('disconnected', 'Add your dev token to begin');
            if (projectSelectionContainer) projectSelectionContainer.classList.add('hidden');
          }
          break;

        case 'authResult':
          if (msg.success) {
            isAuthenticated = true;
            setAuthVisible(true);
            updateAuthUi();
            setStatus('connected', 'Token saved. Describe your project below.');
            vscode.postMessage({ type: 'getProjects' });
          } else {
            addError('Token save failed: ' + (msg.message || 'Unknown error'));
          }
          break;

        case 'projects':
          renderProjectsDropdown(msg.projects || []);
          break;

        case 'tasks':
          renderTasksList(msg.tasks || []);
          break;

        case 'token':
          appendToken(msg.content || '');
          break;

        case 'info':
          finishStream();
          addInfo(msg.content || msg.message || '');
          break;

        case 'error':
          finishStream();
          addError('❌ ' + (msg.content || msg.message || 'An error occurred'));
          setSending(false);
          break;

        case 'project_created':
          finishStream();
          addInfo('Project plan created! Here\'s your curriculum:');
          renderProjectCard(msg.project);
          setStatus('connected', 'Project ready — select a task to start');
          setSending(false);
          break;

        case 'done':
          finishStream();
          if (!currentProjectData) {
            addInfo('Session complete. Describe your project further or pick a task below.');
          }
          setSending(false);
          break;

        case 'showChat':
          dlog('in', 'showChat', 'transitioning to tutor chat mode');
          if (projectSelectionContainer) projectSelectionContainer.classList.add('hidden');
          if (tutorHeader) {
            tutorHeader.classList.remove('hidden');
            if (tutorTaskTitle) {
              tutorTaskTitle.textContent = 'Task: ' + (msg.taskTitle || 'Teaching Session');
            }
          }
          chatMessages.innerHTML = '';
          if (inputBar) inputBar.style.display = 'none';
          setStatus('connecting', 'Connecting to tutor...');
          break;

        case 'showWelcome':
          dlog('in', 'showWelcome', 'transitioning to welcome/browse mode');
          if (isAuthenticated && projectSelectionContainer) {
            projectSelectionContainer.classList.remove('hidden');
            vscode.postMessage({ type: 'getProjects' });
          }
          if (tutorHeader) tutorHeader.classList.add('hidden');
          chatMessages.innerHTML = '';
          if (inputBar) {
            inputBar.style.display = 'flex';
            chatInput.placeholder = 'Describe the project you want to build...';
          }
          setStatus('connected', 'Ready. Describe your project idea below.');
          setSending(false);
          addInfo('Welcome! I\'m your project architect. Describe the frontend project you\'d like to build, and I\'ll help you plan it into sections and tasks.');
          break;

        case 'connectResult':
          if (!msg.success) {
            addError('Failed to start session: ' + (msg.error || 'Unknown error'));
            setTimeout(() => {
              vscode.postMessage({ type: 'disconnectTutor' });
            }, 3000);
          } else {
            setStatus('connected', 'Tutor session active');
          }
          break;
      }
    });

    // Init
    dlog('out', 'getAuthState', 'requesting initial auth state');
    vscode.postMessage({ type: 'getAuthState' });
    
    // Show banner after 2 seconds if no messages received
    setTimeout(() => {
      if (msgCount === 0) {
        showBanner('#f38ba8', 'NO MESSAGES RECEIVED — webview is isolated from extension', true);
      }
    }, 2000);

    function escapeHtml(str) {
      return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  </script>
</body>
</html>`;
}
