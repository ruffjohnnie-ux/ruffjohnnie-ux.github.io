// Settings, chat history and Gemini calls for the Build page.
// Keys stay in this browser only.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
  // Free models, best first. If one is used up or gone, the next one is tried.
  var MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-flash-latest"];
  var SETTINGS = "aio-build-settings-v1";
  var CHAT = "aio-build-chat-v1";
  var MAX_STEPS = 20;

  B.WELCOME = "Hi Johnnie.\nPick a project and tell me what to change. I can read your files and save changes to GitHub.";
  B.settings = { geminiKey: "", githubToken: "", repo: "", branch: "main", askFirst: true };
  B.contents = [];
  B.busy = false;
  B.model = MODELS[0];
  B.stopRequested = false;

  B.getSettings = function () { return B.settings; };
  B.requestStop = function () { B.stopRequested = true; };

  // ---- Settings and chat storage (this browser only) ----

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
    B.saveChat();
    if (B.clearUndo) B.clearUndo();
  };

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
    try {
      var raw = localStorage.getItem(CHAT);
      var list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) B.contents = textOnly(list).slice(-30);
    } catch (e) { B.contents = []; }
  };

  B.saveChat = function () {
    try { localStorage.setItem(CHAT, JSON.stringify(textOnly(B.contents).slice(-30))); } catch (e) {}
  };

  // ---- Gemini key check ----

  B.checkGemini = function (key) {
    return fetch(GEMINI_BASE + "/models?key=" + encodeURIComponent(key)).then(function (res) {
      if (res.ok || res.status === 429) return;
      var err = new Error("bad key");
      err.userMessage = (res.status === 400 || res.status === 401 || res.status === 403)
        ? "That Gemini key did not work. Copy it again from Google AI Studio."
        : "Could not check the Gemini key right now. Try again in a moment.";
      throw err;
    }, function () {
      var e = new Error("network");
      e.userMessage = "I could not connect. Check your internet and try again.";
      throw e;
    });
  };

  // ---- Talking to the AI ----

  function systemPrompt() {
    var s = B.settings;
    return "You are the coding helper on All In One, Johnnie Ruff's personal site. " +
      "You work on his GitHub repo " + s.repo + " on branch " + s.branch + ". " +
      "You can list files, search files, read files, save whole files and delete files. Saved changes go straight to GitHub as a commit. " +
      "Work in small steps. Read the files first, then make the change. Never guess file contents. " +
      "If you change more than one file, use save_files so Johnnie approves once. " +
      "Only change what Johnnie asked for. Keep his code simple and keep the same style. " +
      "When you are done, tell him in plain, short English what you changed. " +
      "Keep answers short and friendly. Do not use markdown headings, bold, or tables. Use simple line breaks.";
  }

  function askModel(model) {
    var url = GEMINI_BASE + "/models/" + model + ":generateContent?key=" + encodeURIComponent(B.settings.geminiKey);
    var body = {
      system_instruction: { parts: [{ text: systemPrompt() }] },
      contents: B.contents,
      tools: [{ function_declarations: B.tools }],
      tool_config: { function_calling_config: { mode: "AUTO" } },
      generationConfig: { maxOutputTokens: 2048 }
    };
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.error) {
          var err = new Error((data && data.error && data.error.message) || ("AI error " + res.status));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    }, function () {
      var e = new Error("network");
      e.userMessage = "I could not connect. Check your internet and try again.";
      throw e;
    });
  }

  // Try the free models in order when one is full (429) or gone (404).
  function geminiRequest() {
    var i = Math.max(0, MODELS.indexOf(B.model));
    function tryNext() {
      return askModel(MODELS[i]).then(function (data) {
        B.model = MODELS[i];
        if (B.onModelChange) B.onModelChange(B.model);
        return data;
      }, function (err) {
        if ((err.status === 429 || err.status === 404) && i + 1 < MODELS.length) {
          i++;
          return tryNext();
        }
        throw err;
      });
    }
    return tryNext();
  }

  function aiErrorMessage(err) {
    if (err && err.userMessage) return err.userMessage;
    var s = err && err.status;
    if (s === 400 || s === 401 || s === 403) return "The AI did not accept the request. Check your Gemini key in Settings.";
    if (s === 429) return "The free AI limit is reached for now. Wait a minute and try again, or try again tomorrow.";
    if (s === 404) return "The AI model was not found. Try again later.";
    if (s >= 500) return "The AI service is busy right now. Please try again in a moment.";
    return "I could not reach the AI just now. Please try again in a moment.";
  }

  function isUserText(c) {
    if (!c || c.role !== "user") return false;
    var parts = c.parts || [];
    var hasText = false, hasFn = false;
    parts.forEach(function (p) {
      if (p && p.functionResponse) hasFn = true;
      if (p && typeof p.text === "string") hasText = true;
    });
    return hasText && !hasFn;
  }

  function trimForRequest() {
    var start = 0;
    while (B.contents.length - start > 40) {
      start++;
      while (start < B.contents.length && !isUserText(B.contents[start])) start++;
    }
    if (start > 0 && start < B.contents.length) B.contents = B.contents.slice(start);
  }

  function runSteps(step) {
    if (B.stopRequested) {
      B.addBubble("ai", "Stopped.");
      return Promise.resolve();
    }
    if (step >= MAX_STEPS) {
      B.addBubble("ai", "I stopped after many steps. Tell me to go on if you want more.");
      return Promise.resolve();
    }
    trimForRequest();
    var pending = B.addBubble("ai", "Thinking... (step " + (step + 1) + " of " + MAX_STEPS + ")", "msg-pending");
    return geminiRequest().then(function (data) {
      pending.remove();
      if (B.stopRequested) {
        B.addBubble("ai", "Stopped.");
        return;
      }
      var cand = data.candidates && data.candidates[0];
      var content = cand && cand.content;
      var parts = (content && content.parts) || [];
      if (!parts.length) {
        var empty = new Error("empty");
        empty.userMessage = "The AI did not give an answer. Try asking in a different way.";
        throw empty;
      }
      B.contents.push(content);
      var text = parts.filter(function (p) { return p && !p.thought && typeof p.text === "string"; })
        .map(function (p) { return p.text; }).join("").trim();
      if (text) B.addBubble("ai", text);
      var calls = parts.filter(function (p) { return p && p.functionCall; }).map(function (p) { return p.functionCall; });
      if (!calls.length) return;
      var responses = [];
      return calls.reduce(function (chain, call) {
        return chain.then(function () {
          if (B.stopRequested) {
            responses.push({ name: call.name, response: { result: "Johnnie stopped the run before this step." } });
            return;
          }
          B.note(B.toolLine(call.name, call.args));
          return B.runTool(call.name, call.args).then(function (out) {
            var reply = { name: call.name, response: out };
            if (call.id) reply.id = call.id;
            responses.push({ functionResponse: reply });
          });
        });
      }, Promise.resolve()).then(function () {
        B.contents.push({ role: "user", parts: responses });
        return runSteps(step + 1);
      });
    }, function (err) {
      if (pending && pending.parentNode) pending.remove();
      throw err;
    });
  }

  B.send = function (raw) {
    if (B.busy) return false;
    var text = String(raw || "").trim();
    if (!text) return false;
    var s = B.settings;
    if (!s.geminiKey || !s.githubToken || !s.repo) {
      if (B.onNeedSetup) B.onNeedSetup();
      return false;
    }
    text = text.slice(0, 8000);
    B.stopRequested = false;
    if (B.onModelChange) B.onModelChange(B.model);
    B.contents.push({ role: "user", parts: [{ text: text }] });
    B.addBubble("user", text);
    B.busy = true;
    if (B.setBusy) B.setBusy(true);
    runSteps(0).catch(function (err) {
      B.addBubble("ai", aiErrorMessage(err), "msg-error");
    }).then(function () {
      B.busy = false;
      B.stopRequested = false;
      if (B.setBusy) B.setBusy(false);
      B.saveChat();
      if (B.focusInput) B.focusInput();
    });
    return true;
  };
})(window.AIOBuild);
