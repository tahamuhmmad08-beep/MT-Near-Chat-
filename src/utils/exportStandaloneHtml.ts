export function buildOnlineHtmlApp(serverOrigin: string): string {
  const safeOrigin = serverOrigin.replace(/"/g, '');
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>TA Pro AI — Your Intelligent AI Assistant</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Crect width='512' height='512' rx='112' fill='%230b1120'/%3E%3Cpath d='M118 168h140v34h-52v144h-36V202h-52z' fill='%2334d399'/%3E%3Cpath d='M292 168h38l74 178h-38l-15-38h-79l-15 38h-36zm19 42l-26 68h52z' fill='%23f8fafc'/%3E%3C/svg%3E" />
  <style>
    :root { --bg:#0f1117; --side:#14171f; --card:#1b1f2b; --text:#f1f5f9; --muted:#94a3b8; --accent:#10b981; --border:rgba(148,163,184,0.16); }
    html.light { --bg:#f8fafc; --side:#ffffff; --card:#f1f5f9; --text:#0f172a; --muted:#64748b; --accent:#059669; --border:rgba(15,23,42,0.12); }
    * { box-sizing:border-box; margin:0; padding:0; }
    body { font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; background:var(--bg); color:var(--text); height:100dvh; display:flex; overflow:hidden; }
    button, input, select, textarea { font-family:inherit; color:inherit; }
    .hidden { display:none !important; }
    .welcome { position:fixed; inset:0; z-index:50; background:var(--bg); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:24px; text-align:center; }
    .sidebar { width:260px; background:var(--side); border-right:1px solid var(--border); display:flex; flex-direction:column; padding:12px; gap:10px; flex-shrink:0; }
    .main { flex:1; display:flex; flex-direction:column; min-width:0; height:100dvh; }
    .topbar { height:56px; padding:0 16px; border-bottom:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:10px; }
    .chat { flex:1; overflow-y:auto; padding:20px 16px; display:flex; flex-direction:column; gap:14px; max-width:860px; width:100%; margin:0 auto; }
    .msg { padding:12px 16px; border-radius:18px; line-height:1.6; font-size:15px; max-width:88%; white-space:pre-wrap; word-break:break-word; }
    .msg.user { align-self:flex-end; background:var(--accent); color:#fff; }
    .msg.ai { align-self:flex-start; background:var(--card); border:1px solid var(--border); }
    .composer { padding:12px 16px; border-top:1px solid var(--border); display:flex; gap:8px; max-width:860px; width:100%; margin:0 auto; align-items:center; }
    .input { flex:1; height:44px; padding:0 14px; border-radius:14px; border:1px solid var(--border); background:var(--card); font-size:14px; outline:none; }
    .btn { height:40px; padding:0 14px; border-radius:12px; border:1px solid var(--border); background:var(--card); font-size:13px; font-weight:600; cursor:pointer; }
    .btn-primary { background:var(--accent); border-color:transparent; color:#fff; }
    .conv-btn { width:100%; text-align:left; padding:9px 11px; border-radius:10px; border:none; background:transparent; cursor:pointer; font-size:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .conv-btn.active { background:rgba(16,185,129,0.16); color:var(--accent); font-weight:600; }
    @media (max-width:768px) { .sidebar { display:none; } }
  </style>
</head>
<body>
  <div id="welcomeOverlay" class="welcome">
    <svg width="88" height="88" viewBox="0 0 512 512" style="border-radius:22px;margin-bottom:16px;">
      <rect width="512" height="512" rx="112" fill="#0b1120"/>
      <path d="M118 168h140v34h-52v144h-36V202h-52z" fill="#34d399"/>
      <path d="M292 168h38l74 178h-38l-15-38h-79l-15 38h-36zm19 42l-26 68h52z" fill="#f8fafc"/>
    </svg>
    <h1 style="font-size:28px;font-weight:800;">Welcome to TA Pro AI</h1>
    <p style="color:var(--muted);margin-top:8px;max-width:420px;font-size:14px;">Your Intelligent AI Assistant developed by Muhammad Taha Ansari. Online AI chat with English, Urdu, and Roman Urdu support.</p>
    <button id="enterBtn" class="btn btn-primary" style="margin-top:20px;height:46px;padding:0 24px;">Start Chatting</button>
  </div>

  <aside class="sidebar">
    <button id="newChatBtn" class="btn btn-primary">+ New Chat</button>
    <div id="convList" style="flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
    <div style="font-size:11px;color:var(--muted);padding-top:8px;border-top:1px solid var(--border);">
      TA Pro AI · Muhammad Taha Ansari
    </div>
  </aside>

  <main class="main">
    <header class="topbar">
      <div style="display:flex;align-items:center;gap:10px;">
        <strong style="font-size:15px;">TA Pro AI</strong>
        <select id="modeSelect" class="btn" style="height:34px;font-size:12px;">
          <option value="chat">Smart Chat</option>
          <option value="mdcat">MDCAT Expert</option>
          <option value="coding">Coding Assistant</option>
          <option value="designer">Design Copy</option>
        </select>
      </div>
      <div style="display:flex;gap:6px;">
        <button id="themeBtn" class="btn" style="height:34px;">Theme</button>
        <button id="aboutBtn" class="btn" style="height:34px;">About</button>
      </div>
    </header>

    <div id="chatBox" class="chat"></div>

    <form id="chatForm" class="composer">
      <input id="promptInput" class="input" placeholder="Ask anything in English, Urdu, or Roman Urdu..." />
      <button id="sendBtn" type="submit" class="btn btn-primary" style="height:44px;">Send</button>
    </form>
  </main>

  <script>
  (function() {
    var SERVER_ORIGIN = "${safeOrigin}";
    var KEY = 'ta_pro_online_html_v1';
    var guestId = localStorage.getItem('ta_pro_guest_id') || ('g-' + Math.random().toString(36).slice(2));
    localStorage.setItem('ta_pro_guest_id', guestId);

    var convs = [];
    try { convs = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
    if (!convs.length) convs = [{ id: 'c1', title: 'New Chat', messages: [] }];
    var activeId = convs[0].id;

    var welcome = document.getElementById('welcomeOverlay');
    var chatBox = document.getElementById('chatBox');
    var convList = document.getElementById('convList');
    var input = document.getElementById('promptInput');
    var modeSel = document.getElementById('modeSelect');

    document.getElementById('enterBtn').onclick = function() {
      welcome.classList.add('hidden');
      input.focus();
    };
    document.getElementById('themeBtn').onclick = function() {
      document.documentElement.classList.toggle('light');
    };
    document.getElementById('aboutBtn').onclick = function() {
      var cur = activeConv();
      cur.messages.push({
        role: 'assistant',
        content: 'TA Pro AI — Your Intelligent AI Assistant\\nDeveloper: Muhammad Taha Ansari\\nConnected online to: ' + SERVER_ORIGIN
      });
      save(); render();
    };
    document.getElementById('newChatBtn').onclick = function() {
      var c = { id: 'c' + Date.now(), title: 'New Chat', messages: [] };
      convs.unshift(c);
      activeId = c.id;
      save(); render();
    };

    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(convs.slice(0, 30))); } catch (e) {}
    }
    function activeConv() {
      return convs.find(function(c) { return c.id === activeId; }) || convs[0];
    }
    function render() {
      convList.innerHTML = '';
      convs.forEach(function(c) {
        var b = document.createElement('button');
        b.className = 'conv-btn' + (c.id === activeId ? ' active' : '');
        b.textContent = c.title;
        b.onclick = function() { activeId = c.id; render(); };
        convList.appendChild(b);
      });
      chatBox.innerHTML = '';
      var cur = activeConv();
      if (!cur.messages.length) {
        var empty = document.createElement('div');
        empty.style.cssText = 'text-align:center;color:var(--muted);margin-top:48px;font-size:14px;';
        empty.textContent = 'Ask TA Pro AI anything — coding, MDCAT, science, writing, Urdu/English translation.';
        chatBox.appendChild(empty);
      } else {
        cur.messages.forEach(function(m) {
          var div = document.createElement('div');
          div.className = 'msg ' + (m.role === 'user' ? 'user' : 'ai');
          div.textContent = m.content;
          chatBox.appendChild(div);
        });
      }
      chatBox.scrollTop = chatBox.scrollHeight;
    }
    render();

    document.getElementById('chatForm').onsubmit = async function(e) {
      e.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      var cur = activeConv();
      if (!cur.messages.length) cur.title = text.slice(0, 32);
      cur.messages.push({ role: 'user', content: text });
      cur.messages.push({ role: 'assistant', content: 'Thinking...' });
      input.value = '';
      render();
      try {
        var res = await fetch(SERVER_ORIGIN + '/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Guest-Id': guestId },
          body: JSON.stringify({
            history: cur.messages.slice(0, -2),
            message: text,
            mode: modeSel.value
          })
        });
        var data = await res.json();
        cur.messages[cur.messages.length - 1].content = res.ok ? (data.text || 'No response.') : (data.error || 'Error');
      } catch (err) {
        cur.messages[cur.messages.length - 1].content = 'Online connection required. Make sure you have internet access and the TA Pro AI server is running.';
      }
      save(); render();
    };
  })();
  </script>
</body>
</html>`;
}
