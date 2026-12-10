import type { UserProfile } from '../types';

export function buildStandaloneHtml(currentUser?: UserProfile | null): string {
  const prefillName = currentUser?.name ? currentUser.name.replace(/</g, '&lt;').replace(/"/g, '&quot;') : '';
  const prefillPhone = currentUser?.phone ? currentUser.phone.replace(/</g, '&lt;').replace(/"/g, '&quot;') : '';

  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>MT Near Chat</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%23064e3b'/%3E%3Cstop offset='100%25' stop-color='%230f766e'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='512' height='512' rx='112' fill='url(%23g)'/%3E%3Cpath d='M244 136c-64 0-116 49-116 110 0 24 8 46 22 64l-16 52 54-16c17 9 36 14 56 14 64 0 116-49 116-110s-52-114-116-114z' fill='%23fff'/%3E%3Cpath d='M180 282v-72l36 42 36-42v72M264 218h48M288 218v64' fill='none' stroke='%23064e3b' stroke-width='18' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M372 162c28 24 44 58 44 94s-16 70-44 94M346 190c20 18 32 42 32 66s-12 48-32 66' fill='none' stroke='%23fff' stroke-width='16' stroke-linecap='round'/%3E%3C/svg%3E" />
  <style>
    :root {
      --bg: #0b141a;
      --surface: #111b21;
      --panel: #202c33;
      --input: #2a3942;
      --text: #e9edef;
      --muted: #8696a0;
      --accent: #00a884;
      --bubble-out: #005c4b;
      --bubble-in: #202c33;
      --border: rgba(134, 150, 160, 0.18);
    }
    html.light {
      --bg: #f1f5f9;
      --surface: #ffffff;
      --panel: #f8fafc;
      --input: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --accent: #059669;
      --bubble-out: #d1fae5;
      --bubble-in: #ffffff;
      --border: rgba(15, 23, 42, 0.12);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      height: 100dvh;
      overflow: hidden;
    }
    button, input, textarea { font-family: inherit; color: inherit; }
    .hidden { display: none !important; }
    .app { display: flex; height: 100dvh; width: 100%; }
    .rail {
      width: 68px;
      background: var(--panel);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 6px;
      gap: 8px;
      flex-shrink: 0;
    }
    .rail button {
      width: 48px;
      height: 48px;
      border-radius: 14px;
      border: none;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      gap: 3px;
    }
    .rail button.active {
      background: rgba(0, 168, 132, 0.16);
      color: var(--accent);
      font-weight: 600;
    }
    .sidebar {
      width: 340px;
      max-width: 100%;
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }
    .main {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: var(--bg);
      min-width: 0;
    }
    .header {
      height: 60px;
      padding: 0 16px;
      background: var(--panel);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-shrink: 0;
    }
    .btn {
      height: 40px;
      padding: 0 14px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--panel);
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .btn-primary {
      background: var(--accent);
      border-color: transparent;
      color: #fff;
    }
    .btn-danger {
      background: #dc2626;
      border-color: transparent;
      color: #fff;
    }
    .input {
      width: 100%;
      height: 42px;
      padding: 0 12px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--input);
      font-size: 14px;
      outline: none;
    }
    .textarea {
      width: 100%;
      min-height: 76px;
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--input);
      font-size: 12px;
      font-family: monospace;
      resize: vertical;
    }
    .list { flex: 1; overflow-y: auto; padding: 8px; }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 14px;
      margin-bottom: 12px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 11px 12px;
      border-radius: 14px;
      cursor: pointer;
      border: none;
      background: transparent;
      width: 100%;
      text-align: left;
    }
    .row:hover, .row.active { background: rgba(134, 150, 160, 0.14); }
    .avatar {
      width: 44px;
      height: 44px;
      border-radius: 999px;
      background: var(--accent);
      color: #fff;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      overflow: hidden;
    }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .messages {
      flex: 1;
      overflow-y: auto;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .bubble {
      max-width: 78%;
      padding: 9px 13px;
      border-radius: 16px;
      font-size: 14px;
      line-height: 1.45;
      word-break: break-word;
    }
    .bubble.out { align-self: flex-end; background: var(--bubble-out); }
    .bubble.in { align-self: flex-start; background: var(--bubble-in); border: 1px solid var(--border); }
    .bubble img { max-width: 240px; border-radius: 10px; display: block; margin-bottom: 6px; }
    .meta { font-size: 11px; color: var(--muted); margin-top: 4px; text-align: right; }
    .composer {
      padding: 10px 12px;
      background: var(--panel);
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .auth-wrap {
      position: fixed;
      inset: 0;
      z-index: 40;
      background: var(--bg);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .auth-box {
      width: 100%;
      max-width: 400px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 24px;
    }
    .call-overlay {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: #0b141a;
      color: #fff;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 36px 20px;
    }
    .video-stage { position: relative; width: 100%; max-width: 720px; flex: 1; margin: 16px 0; border-radius: 20px; overflow: hidden; background: #111b21; }
    .video-stage video#remoteVideo { width: 100%; height: 100%; object-fit: cover; }
    .video-stage video#localVideo { position: absolute; right: 14px; bottom: 14px; width: 110px; height: 150px; object-fit: cover; border-radius: 14px; border: 2px solid rgba(255,255,255,0.3); }
    @media (max-width: 768px) {
      .rail {
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        width: 100%;
        height: 62px;
        flex-direction: row;
        justify-content: space-around;
        border-right: none;
        border-top: 1px solid var(--border);
        z-index: 30;
      }
      .sidebar { width: 100%; padding-bottom: 62px; }
      .main { position: fixed; inset: 0; z-index: 35; }
      .main.mobile-hidden { display: none; }
    }
  </style>
</head>
<body>
  <div id="authScreen" class="auth-wrap">
    <div class="auth-box">
      <div style="display:flex;flex-direction:column;align-items:center;text-align:center;margin-bottom:20px;">
        <svg width="72" height="72" viewBox="0 0 512 512" style="border-radius:18px;margin-bottom:12px;">
          <defs><linearGradient id="iconG" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#064e3b"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs>
          <rect width="512" height="512" rx="112" fill="url(#iconG)"/>
          <path d="M244 136c-64 0-116 49-116 110 0 24 8 46 22 64l-16 52 54-16c17 9 36 14 56 14 64 0 116-49 116-110s-52-114-116-114z" fill="#fff"/>
          <path d="M180 282v-72l36 42 36-42v72M264 218h48M288 218v64" fill="none" stroke="#064e3b" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M372 162c28 24 44 58 44 94s-16 70-44 94M346 190c20 18 32 42 32 66s-12 48-32 66" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round"/>
        </svg>
        <h1 style="font-size:22px;font-weight:700;">MT Near Chat</h1>
        <p style="font-size:13px;color:var(--muted);margin-top:6px;">Standalone Offline & Peer-to-Peer Edition</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:12px;">
        <input id="authName" class="input" placeholder="Your Name" value="${prefillName}" />
        <input id="authPhone" class="input" type="tel" placeholder="Your Phone Number (e.g. +923001234567)" value="${prefillPhone}" />
        <button id="authSubmit" class="btn btn-primary" style="height:46px;">Create Account & Enter</button>
      </div>
    </div>
  </div>

  <div id="appRoot" class="app hidden">
    <nav class="rail">
      <button class="active" data-tab="chats"><span>Chats</span></button>
      <button data-tab="status"><span>Status</span></button>
      <button data-tab="nearby"><span>Nearby</span></button>
      <button data-tab="calls"><span>Calls</span></button>
      <button data-tab="profile"><span>Profile</span></button>
      <button data-tab="settings"><span>Settings</span></button>
    </nav>

    <aside class="sidebar">
      <div class="header">
        <div style="display:flex;align-items:center;gap:10px;">
          <svg width="32" height="32" viewBox="0 0 512 512" style="border-radius:9px;">
            <rect width="512" height="512" rx="112" fill="#065f46"/>
            <path d="M244 136c-64 0-116 49-116 110 0 24 8 46 22 64l-16 52 54-16c17 9 36 14 56 14 64 0 116-49 116-110s-52-114-116-114z" fill="#fff"/>
            <path d="M180 282v-72l36 42 36-42v72M264 218h48M288 218v64" fill="none" stroke="#065f46" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <strong style="font-size:16px;">MT Near Chat</strong>
        </div>
        <button id="addContactBtn" class="btn btn-primary" style="height:34px;padding:0 10px;font-size:12px;">+ Contact</button>
      </div>
      <div id="sidebarContent" class="list"></div>
    </aside>

    <main id="mainPanel" class="main mobile-hidden">
      <div class="header">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <button id="mobileBackBtn" class="btn" style="height:34px;padding:0 10px;">Back</button>
          <div id="activePeerTitle" style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Select a chat</div>
        </div>
        <div id="callButtons" class="hidden" style="display:flex;gap:6px;">
          <button id="voiceCallBtn" class="btn" style="height:36px;">Voice Call</button>
          <button id="videoCallBtn" class="btn btn-primary" style="height:36px;">Video Call</button>
        </div>
      </div>
      <div id="messagesList" class="messages"></div>
      <div id="composerBar" class="composer hidden">
        <input id="photoPicker" type="file" accept="image/*" class="hidden" />
        <button id="photoBtn" class="btn" type="button">Photo</button>
        <button id="voiceBtn" class="btn" type="button">Voice</button>
        <input id="msgInput" class="input" placeholder="Type a message..." />
        <button id="sendBtn" class="btn btn-primary" type="button">Send</button>
      </div>
    </main>
  </div>

  <div id="callOverlay" class="call-overlay hidden">
    <div style="text-align:center;">
      <div id="callTypeLabel" style="color:#34d399;font-size:13px;font-weight:600;">MT Near Call</div>
      <h2 id="callPeerLabel" style="font-size:24px;margin-top:6px;"></h2>
      <p id="callTimerLabel" style="color:#94a3b8;font-size:14px;margin-top:4px;">Connecting...</p>
    </div>
    <div class="video-stage">
      <video id="remoteVideo" autoplay playsinline></video>
      <video id="localVideo" autoplay muted playsinline></video>
    </div>
    <div style="display:flex;gap:12px;">
      <button id="toggleMuteBtn" class="btn">Mute</button>
      <button id="endCallBtn" class="btn btn-danger">End Call</button>
    </div>
  </div>

  <script>
  (function() {
    var STORAGE_KEY = 'mt_near_chat_standalone_v1';
    var state = loadState();
    var activeTab = 'chats';
    var activePeerPhone = null;
    var bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mt_near_chat_bus') : null;
    var pc = null;
    var dc = null;
    var localStream = null;
    var callTimer = null;
    var callSecs = 0;
    var recorder = null;
    var recChunks = [];
    var isMuted = false;

    function loadState() {
      try {
        var raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return { user: null, contacts: [], messages: [], calls: [], statuses: [], theme: 'dark' };
    }
    function saveState() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }
    function norm(p) { return String(p || '').replace(/\\D/g, '').slice(-10); }
    function fmtTime(ts) { return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

    if (state.theme === 'light') document.documentElement.classList.add('light');

    var authScreen = document.getElementById('authScreen');
    var appRoot = document.getElementById('appRoot');
    var sidebarContent = document.getElementById('sidebarContent');
    var mainPanel = document.getElementById('mainPanel');
    var messagesList = document.getElementById('messagesList');
    var composerBar = document.getElementById('composerBar');
    var callButtons = document.getElementById('callButtons');

    if (state.user) {
      authScreen.classList.add('hidden');
      appRoot.classList.remove('hidden');
      renderSidebar();
    }

    document.getElementById('authSubmit').onclick = function() {
      var name = document.getElementById('authName').value.trim();
      var phone = document.getElementById('authPhone').value.trim();
      if (!name || norm(phone).length < 6) {
        alert('Please enter your name and valid phone number.');
        return;
      }
      state.user = { name: name, phone: phone, about: 'Available on MT Near Chat', btDevice: '' };
      saveState();
      authScreen.classList.add('hidden');
      appRoot.classList.remove('hidden');
      renderSidebar();
    };

    document.querySelectorAll('.rail button').forEach(function(btn) {
      btn.onclick = function() {
        document.querySelectorAll('.rail button').forEach(function(b) { b.classList.remove('active'); });
        btn.classList.add('active');
        activeTab = btn.getAttribute('data-tab');
        renderSidebar();
      };
    });

    document.getElementById('mobileBackBtn').onclick = function() {
      mainPanel.classList.add('mobile-hidden');
    };

    document.getElementById('addContactBtn').onclick = function() {
      var name = prompt('Contact Name:');
      if (!name) return;
      var phone = prompt('Contact Phone Number:');
      if (!phone || norm(phone).length < 6) return;
      var exist = state.contacts.find(function(c) { return norm(c.phone) === norm(phone); });
      if (!exist) {
        state.contacts.push({ name: name.trim(), phone: phone.trim() });
        saveState();
      }
      activeTab = 'chats';
      openChat(phone.trim());
      renderSidebar();
    };

    function renderSidebar() {
      sidebarContent.innerHTML = '';
      if (activeTab === 'chats') {
        if (!state.contacts.length) {
          sidebarContent.innerHTML = '<div class="card"><p style="font-size:13px;color:var(--muted);">No contacts saved yet. Tap "+ Contact" to save a phone number and start chatting.</p></div>';
          return;
        }
        state.contacts.forEach(function(c) {
          var row = document.createElement('button');
          row.className = 'row' + (norm(activePeerPhone) === norm(c.phone) ? ' active' : '');
          row.innerHTML = '<div class="avatar">' + c.name.slice(0,2).toUpperCase() + '</div><div style="min-width:0;flex:1;"><div style="font-weight:600;font-size:14px;">' + escapeHtml(c.name) + '</div><div style="font-size:12px;color:var(--muted);font-family:monospace;">' + escapeHtml(c.phone) + '</div></div>';
          row.onclick = function() { openChat(c.phone); };
          sidebarContent.appendChild(row);
        });
      } else if (activeTab === 'status') {
        var box = document.createElement('div');
        box.className = 'card';
        box.innerHTML = '<h3 style="font-size:15px;margin-bottom:8px;">Post Status</h3><input id="stText" class="input" placeholder="Write status update..." style="margin-bottom:8px;"/><button id="stPost" class="btn btn-primary" style="width:100%;">Post Status</button>';
        sidebarContent.appendChild(box);
        document.getElementById('stPost').onclick = function() {
          var t = document.getElementById('stText').value.trim();
          if (!t) return;
          state.statuses.unshift({ author: state.user.name, text: t, at: Date.now() });
          saveState();
          renderSidebar();
        };
        state.statuses.forEach(function(s) {
          var el = document.createElement('div');
          el.className = 'card';
          el.innerHTML = '<div style="font-weight:600;font-size:13px;">' + escapeHtml(s.author) + ' · ' + fmtTime(s.at) + '</div><p style="margin-top:6px;font-size:14px;">' + escapeHtml(s.text) + '</p>';
          sidebarContent.appendChild(el);
        });
      } else if (activeTab === 'nearby') {
        var nCard = document.createElement('div');
        nCard.className = 'card';
        nCard.innerHTML = '<h3 style="font-size:15px;margin-bottom:8px;">Bluetooth & Direct Peer Link</h3><p style="font-size:12px;color:var(--muted);margin-bottom:10px;">Scan nearby Bluetooth devices or exchange a WebRTC peer code to chat and call directly without a server.</p><button id="btScanBtn" class="btn btn-primary" style="width:100%;margin-bottom:12px;">Scan Bluetooth Device</button><div id="btStatus" style="font-size:12px;color:var(--accent);margin-bottom:12px;">' + (state.user.btDevice ? 'Paired: ' + escapeHtml(state.user.btDevice) : '') + '</div><button id="mkOfferBtn" class="btn" style="width:100%;margin-bottom:8px;">1. Create Direct Peer Offer</button><textarea id="sdpOut" class="textarea" placeholder="Your Offer / Answer code appears here..."></textarea><textarea id="sdpIn" class="textarea" style="margin-top:8px;" placeholder="Paste friend Offer or Answer code here..."></textarea><button id="applySdpBtn" class="btn btn-primary" style="width:100%;margin-top:8px;">2. Connect Peer Code</button>';
        sidebarContent.appendChild(nCard);
        document.getElementById('btScanBtn').onclick = async function() {
          if (!navigator.bluetooth) {
            document.getElementById('btStatus').textContent = 'Web Bluetooth not supported in this browser. Use Direct Peer Offer below.';
            return;
          }
          try {
            var dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true });
            state.user.btDevice = dev.name || dev.id;
            saveState();
            document.getElementById('btStatus').textContent = 'Paired: ' + state.user.btDevice;
          } catch (e) {}
        };
        document.getElementById('mkOfferBtn').onclick = async function() {
          setupPeerConnection();
          dc = pc.createDataChannel('mt-near');
          wireDataChannel(dc);
          var offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await waitIce(pc);
          document.getElementById('sdpOut').value = btoa(JSON.stringify(pc.localDescription));
        };
        document.getElementById('applySdpBtn').onclick = async function() {
          try {
            var raw = document.getElementById('sdpIn').value.trim();
            var desc = JSON.parse(atob(raw));
            if (desc.type === 'offer') {
              setupPeerConnection();
              pc.ondatachannel = function(ev) { dc = ev.channel; wireDataChannel(dc); };
              await pc.setRemoteDescription(desc);
              var ans = await pc.createAnswer();
              await pc.setLocalDescription(ans);
              await waitIce(pc);
              document.getElementById('sdpOut').value = btoa(JSON.stringify(pc.localDescription));
            } else {
              await pc.setRemoteDescription(desc);
            }
          } catch (e) { alert('Invalid peer code.'); }
        };
      } else if (activeTab === 'calls') {
        if (!state.calls.length) {
          sidebarContent.innerHTML = '<div class="card"><p style="font-size:13px;color:var(--muted);">No call history yet.</p></div>';
          return;
        }
        state.calls.forEach(function(c) {
          var el = document.createElement('div');
          el.className = 'card';
          el.innerHTML = '<div style="font-weight:600;font-size:14px;">' + escapeHtml(c.peer) + '</div><div style="font-size:12px;color:var(--muted);margin-top:4px;">' + c.kind + ' call · ' + fmtTime(c.at) + ' · ' + c.duration + 's</div>';
          sidebarContent.appendChild(el);
        });
      } else if (activeTab === 'profile') {
        var pCard = document.createElement('div');
        pCard.className = 'card';
        pCard.innerHTML = '<h3 style="font-size:15px;margin-bottom:10px;">My Profile</h3><input id="pName" class="input" value="' + escapeHtml(state.user.name) + '" style="margin-bottom:8px;"/><input id="pAbout" class="input" value="' + escapeHtml(state.user.about) + '" style="margin-bottom:8px;"/><div style="font-size:13px;font-family:monospace;color:var(--accent);margin-bottom:12px;">' + escapeHtml(state.user.phone) + '</div><button id="saveProfBtn" class="btn btn-primary" style="width:100%;">Save Profile</button>';
        sidebarContent.appendChild(pCard);
        document.getElementById('saveProfBtn').onclick = function() {
          state.user.name = document.getElementById('pName').value.trim() || state.user.name;
          state.user.about = document.getElementById('pAbout').value.trim();
          saveState();
          alert('Profile updated.');
        };
      } else if (activeTab === 'settings') {
        var sCard = document.createElement('div');
        sCard.className = 'card';
        sCard.innerHTML = '<h3 style="font-size:15px;margin-bottom:10px;">Settings & App File</h3><button id="themeBtn" class="btn" style="width:100%;margin-bottom:8px;">Toggle Dark / Light Mode</button><button id="dlSelfBtn" class="btn btn-primary" style="width:100%;">Download Complete HTML File</button>';
        sidebarContent.appendChild(sCard);
        document.getElementById('themeBtn').onclick = function() {
          state.theme = state.theme === 'dark' ? 'light' : 'dark';
          document.documentElement.classList.toggle('light', state.theme === 'light');
          saveState();
        };
        document.getElementById('dlSelfBtn').onclick = function() {
          var blob = new Blob([document.documentElement.outerHTML], { type: 'text/html' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'MT-Near-Chat.html';
          a.click();
        };
      }
    }

    function openChat(phone) {
      activePeerPhone = phone;
      var contact = state.contacts.find(function(c) { return norm(c.phone) === norm(phone); });
      document.getElementById('activePeerTitle').textContent = (contact ? contact.name + ' · ' : '') + phone;
      mainPanel.classList.remove('mobile-hidden');
      composerBar.classList.remove('hidden');
      callButtons.classList.remove('hidden');
      renderMessages();
    }

    function renderMessages() {
      messagesList.innerHTML = '';
      var peerK = norm(activePeerPhone);
      var list = state.messages.filter(function(m) { return norm(m.peer) === peerK; });
      list.forEach(function(m) {
        var b = document.createElement('div');
        b.className = 'bubble ' + (m.dir === 'out' ? 'out' : 'in');
        if (m.type === 'image') {
          b.innerHTML = '<img src="' + m.data + '" alt="Photo"/><div class="meta">' + fmtTime(m.at) + '</div>';
        } else if (m.type === 'audio') {
          b.innerHTML = '<audio controls src="' + m.data + '" style="max-width:220px;"></audio><div class="meta">' + fmtTime(m.at) + '</div>';
        } else {
          b.innerHTML = '<div>' + escapeHtml(m.text) + '</div><div class="meta">' + fmtTime(m.at) + '</div>';
        }
        messagesList.appendChild(b);
      });
      messagesList.scrollTop = messagesList.scrollHeight;
    }

    function pushMessage(msg, broadcast) {
      state.messages.push(msg);
      saveState();
      if (norm(msg.peer) === norm(activePeerPhone)) renderMessages();
      if (broadcast) {
        var wire = Object.assign({}, msg, { fromPhone: state.user.phone, toPhone: activePeerPhone });
        if (bc) bc.postMessage({ kind: 'chat', payload: wire });
        if (dc && dc.readyState === 'open') dc.send(JSON.stringify({ kind: 'chat', payload: wire }));
      }
    }

    document.getElementById('sendBtn').onclick = function() {
      var inp = document.getElementById('msgInput');
      var txt = inp.value.trim();
      if (!txt || !activePeerPhone) return;
      inp.value = '';
      pushMessage({ peer: activePeerPhone, dir: 'out', type: 'text', text: txt, at: Date.now() }, true);
    };

    document.getElementById('photoBtn').onclick = function() { document.getElementById('photoPicker').click(); };
    document.getElementById('photoPicker').onchange = function(ev) {
      var f = ev.target.files[0];
      if (!f || !activePeerPhone) return;
      var r = new FileReader();
      r.onload = function() {
        pushMessage({ peer: activePeerPhone, dir: 'out', type: 'image', data: r.result, at: Date.now() }, true);
      };
      r.readAsDataURL(f);
    };

    document.getElementById('voiceBtn').onclick = async function() {
      var btn = this;
      if (recorder && recorder.state === 'recording') {
        recorder.stop();
        btn.textContent = 'Voice';
        return;
      }
      try {
        var st = await navigator.mediaDevices.getUserMedia({ audio: true });
        recChunks = [];
        recorder = new MediaRecorder(st);
        recorder.ondataavailable = function(e) { if (e.data.size) recChunks.push(e.data); };
        recorder.onstop = function() {
          st.getTracks().forEach(function(t) { t.stop(); });
          var blob = new Blob(recChunks, { type: 'audio/webm' });
          var r = new FileReader();
          r.onload = function() {
            pushMessage({ peer: activePeerPhone, dir: 'out', type: 'audio', data: r.result, at: Date.now() }, true);
          };
          r.readAsDataURL(blob);
        };
        recorder.start();
        btn.textContent = 'Stop';
      } catch (e) { alert('Microphone permission needed.'); }
    };

    if (bc) {
      bc.onmessage = function(ev) {
        var d = ev.data;
        if (!d || d.kind !== 'chat' || !state.user) return;
        if (norm(d.payload.toPhone) === norm(state.user.phone)) {
          pushMessage({
            peer: d.payload.fromPhone,
            dir: 'in',
            type: d.payload.type,
            text: d.payload.text,
            data: d.payload.data,
            at: d.payload.at
          }, false);
        }
      };
    }

    function setupPeerConnection() {
      pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      pc.ontrack = function(ev) {
        document.getElementById('remoteVideo').srcObject = ev.streams[0];
      };
    }
    function wireDataChannel(channel) {
      channel.onmessage = function(ev) {
        try {
          var d = JSON.parse(ev.data);
          if (d.kind === 'chat') {
            var p = d.payload;
            pushMessage({ peer: activePeerPhone || p.fromPhone, dir: 'in', type: p.type, text: p.text, data: p.data, at: p.at }, false);
          }
        } catch (e) {}
      };
    }
    function waitIce(peerConn) {
      return new Promise(function(resolve) {
        if (peerConn.iceGatheringState === 'complete') return resolve();
        var done = function() {
          if (peerConn.iceGatheringState === 'complete') {
            peerConn.removeEventListener('icegatheringstatechange', done);
            resolve();
          }
        };
        peerConn.addEventListener('icegatheringstatechange', done);
        setTimeout(resolve, 1800);
      });
    }

    async function startCall(kind) {
      if (!activePeerPhone) return;
      try {
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === 'video' });
        document.getElementById('localVideo').srcObject = localStream;
        document.getElementById('callTypeLabel').textContent = kind === 'video' ? 'MT Near Video Call' : 'MT Near Voice Call';
        document.getElementById('callPeerLabel').textContent = activePeerPhone;
        document.getElementById('callOverlay').classList.remove('hidden');
        callSecs = 0;
        document.getElementById('callTimerLabel').textContent = '00:00';
        callTimer = setInterval(function() {
          callSecs++;
          var m = String(Math.floor(callSecs/60)).padStart(2,'0');
          var s = String(callSecs%60).padStart(2,'0');
          document.getElementById('callTimerLabel').textContent = m + ':' + s;
        }, 1000);
        if (pc) {
          localStream.getTracks().forEach(function(t) { pc.addTrack(t, localStream); });
        }
        state.calls.unshift({ peer: activePeerPhone, kind: kind, at: Date.now(), duration: 0 });
        saveState();
      } catch (e) { alert('Microphone/camera access required for calls.'); }
    }
    document.getElementById('voiceCallBtn').onclick = function() { startCall('voice'); };
    document.getElementById('videoCallBtn').onclick = function() { startCall('video'); };
    document.getElementById('toggleMuteBtn').onclick = function() {
      isMuted = !isMuted;
      if (localStream) localStream.getAudioTracks().forEach(function(t) { t.enabled = !isMuted; });
      this.textContent = isMuted ? 'Unmute' : 'Mute';
    };
    document.getElementById('endCallBtn').onclick = function() {
      if (callTimer) clearInterval(callTimer);
      if (localStream) localStream.getTracks().forEach(function(t) { t.stop(); });
      if (state.calls[0]) { state.calls[0].duration = callSecs; saveState(); }
      document.getElementById('callOverlay').classList.add('hidden');
    };

    function escapeHtml(s) {
      return String(s || '').replace(/[&<>"']/g, function(ch) {
        return ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[ch];
      });
    }
  })();
  </script>
</body>
</html>`;
}
