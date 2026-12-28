// Settings and chat storage for the Build page (this browser only).
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var SETTINGS = "aio-build-settings-v1";
  var CHAT = "aio-build-chat-v1";
  var CHAT_LOG = "aio-build-log-v1";
  var WORK_BRANCH = "aio-build-work-branch-v1";

  B.settings = { geminiKey: "", githubToken: "", repo: "", branch: "main", askFirst: true };

  // ---- Settings (this browser only) ----

  B.loadSettings = function () {
    try {
      var raw = localStorage.getItem(SETTINGS);
      var obj = raw ? JSON.parse(raw) : null;
      if (obj && typeof obj === "object") {
        B.settings.geminiKey = String(obj.geminiKey || "");
        B.settings.githubToken = String(obj.githubToken || "");
        B.settings.repo = String(obj.repo || "");
        B.settings.branch = String(obj.branch || "main");
        B.settings.askFirst = obj.askFirst !== false;
      }
    } catch (e) {}
  };

  B.saveSettings = function () {
    try { localStorage.setItem(SETTINGS, JSON.stringify(B.settings)); } catch (e) {}
  };

  B.forgetSettings = function () {
    B.settings = { geminiKey: "", githubToken: "", repo: "", branch: "main", askFirst: true };
    try { localStorage.removeItem(SETTINGS); } catch (e) {}
    B.contents = [];
    B.log = [];
    B.saveChat();
    if (B.clearUndo) B.clearUndo();
  };

  // ---- The working branch (a branch the AI made), kept after a reload ----
  // It is saved with the repo name, so it only comes back for the same repo.

  B.loadWorkBranch = function () {
    B.workBranch = null;
    try {
      var o = JSON.parse(localStorage.getItem(WORK_BRANCH) || "null");
      if (o && o.repo === B.settings.repo && o.branch) B.workBranch = String(o.branch);
    } catch (e) { B.workBranch = null; }
    return B.workBranch;
  };

  B.setWorkBranch = function (name) {
    B.workBranch = name ? String(name) : null;
    try {
      if (B.workBranch) localStorage.setItem(WORK_BRANCH, JSON.stringify({ repo: B.settings.repo, branch: B.workBranch }));
      else localStorage.removeItem(WORK_BRANCH);
    } catch (e) {}
    if (B.onBranchChange) B.onBranchChange();
  };

  // ---- Chat storage (this browser only) ----
  // Keep only plain text turns. Tool calls and file text are not saved.

  function textOnly(list) {
    var out = [];
    (list || []).forEach(function (c) {
      var parts = (c && c.parts) || [];
      var text = parts.filter(function (p) { return p && typeof p.text === "string" && !p.thought; })
        .map(function (p) { return p.text; }).join("");
      if (!text) return;
      var role = c.role === "assistant" ? "model" : c.role;
      if (role === "user" || role === "model") out.push({ role: role, parts: [{ text: text }] });
    });
    return out;
  }
  B.textOnly = textOnly;

  B.loadChat = function () {
    B.contents = [];
    B.log = [];
    try {
      var raw = localStorage.getItem(CHAT);
      var list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) B.contents = textOnly(list).slice(-30);
    } catch (e) { B.contents = []; }
    try {
      var rawLog = localStorage.getItem(CHAT_LOG);
      var entries = rawLog ? JSON.parse(rawLog) : [];
      if (Array.isArray(entries)) {
        B.log = entries.filter(function (e) { return e && typeof e.t === "string"; }).slice(-80);
      }
    } catch (e) { B.log = []; }
  };

  B.saveChat = function () {
    try { localStorage.setItem(CHAT, JSON.stringify(textOnly(B.contents).slice(-30))); } catch (e) {}
    try { localStorage.setItem(CHAT_LOG, JSON.stringify((B.log || []).slice(-80))); } catch (e) {}
  };

  // ---- Chat as a plain text file (download and load) ----

  function chatToText(entries) {
    return (entries || []).map(function (e) {
      var who = e.r === "u" ? "You" : (e.r === "n" ? "Note" : "AI");
      return who + ": " + e.t;
    }).join("\n\n") + "\n";
  }

  function textToChat(text) {
    var out = [];
    var blocks = String(text || "").replace(/\r\n/g, "\n").split(/^(?=You: |AI: |Note: )/m);
    blocks.forEach(function (b) {
      var m = b.match(/^(You: |AI: |Note: )/);
      if (!m) return;
      var t = b.slice(m[1].length).replace(/\n+$/, "");
      if (!t) return;
      out.push({ r: m[1] === "You: " ? "u" : (m[1] === "Note: " ? "n" : "a"), t: t });
    });
    return out.slice(-80);
  }

  B.chatToText = chatToText;
  B.textToChat = textToChat;

  B.downloadChat = function () {
    var blob = new Blob([chatToText(B.log)], { type: "text/plain" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "all-in-one-chat.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  };

  // Replace the chat with the text file. Returns the number of lines loaded, or -1.
  B.loadChatText = function (text) {
    var list = textToChat(text);
    if (!list.length) return -1;
    B.log = list;
    B.contents = textOnly(list.map(function (e) {
      return { role: e.r === "u" ? "user" : "assistant", parts: [{ text: e.t }] };
    }));
    B.saveChat();
    return list.length;
  };
})(window.AIOBuild);
