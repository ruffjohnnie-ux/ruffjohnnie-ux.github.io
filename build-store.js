// Settings and chat storage for the Build page (this browser only).
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var SETTINGS = "aio-build-settings-v1";
  var CHAT = "aio-build-chat-v1";
  var CHAT_LOG = "aio-build-log-v1";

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
})(window.AIOBuild);
