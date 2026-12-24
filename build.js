// Build page: setup, chat drawing and buttons.
// The AI logic is in build-agent.js, the GitHub tools in build-api.js and build-save.js.
(function (B) {
  var setupPanel = document.getElementById("setup-panel");
  var chatPanel = document.getElementById("chat-panel");
  var keyForm = document.getElementById("key-form");
  var geminiInput = document.getElementById("gemini-key");
  var tokenInput = document.getElementById("github-token");
  var keyStatus = document.getElementById("key-status");
  var repoStep = document.getElementById("repo-step");
  var repoSelect = document.getElementById("repo-select");
  var branchInput = document.getElementById("branch-input");
  var askFirst = document.getElementById("ask-first");
  var startBtn = document.getElementById("start-build");
  var forgetBtn = document.getElementById("forget-keys");
  var chatRepo = document.getElementById("chat-repo");
  var modelLabel = document.getElementById("chat-model");
  var openSettings = document.getElementById("open-settings");
  var log = document.getElementById("chat-log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var sendBtn = document.getElementById("send-btn");
  var clearBtn = document.getElementById("clear-chat");
  var undoBtn = document.getElementById("undo-btn");
  if (!setupPanel || !chatPanel || !keyForm || !geminiInput || !tokenInput || !log || !form || !input || !sendBtn) return;

  function S() { return B.settings; }

  // ---- Chat drawing ----

  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function addBubble(role, text, extra) {
    var div = document.createElement("div");
    div.className = "msg " + (role === "user" ? "msg-user" : "msg-ai") + (extra ? " " + extra : "");
    div.textContent = text;
    log.appendChild(div);
    scrollDown();
    return div;
  }

  function note(text, isError) {
    var div = document.createElement("p");
    div.className = "tool-note" + (isError ? " tool-note-err" : "");
    div.textContent = text;
    log.appendChild(div);
    scrollDown();
  }

  function renderChat() {
    log.textContent = "";
    if (!B.contents.length) { addBubble("ai", B.WELCOME); return; }
    B.textOnly(B.contents).forEach(function (c) {
      addBubble(c.role === "user" ? "user" : "ai", c.parts[0].text);
    });
  }

  function autoGrow() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }

  // While the AI works, the Send button becomes a Stop button.
  function setBusy(state) {
    sendBtn.disabled = false;
    sendBtn.textContent = state ? "Stop" : "Send";
    input.disabled = state;
    openSettings.disabled = state;
    clearBtn.disabled = state;
    if (undoBtn) undoBtn.disabled = state;
  }

  // ---- Model label and undo button ----

  function showModel(model) {
    if (modelLabel) {
      modelLabel.textContent = "Free AI model: " + (model || "gemini-3.5-flash-lite") + ". The free plan has a daily limit.";
    }
  }

  function refreshUndo() {
    if (!undoBtn) return;
    var rec = B.undo;
    if (!rec && B.loadUndo) rec = B.loadUndo();
    undoBtn.hidden = !(rec && rec.files && rec.files.length);
  }

  // ---- Ask before saving (when the box is ticked) ----

  function withApproval(kind, path, message, content) {
    if (!S().askFirst) return Promise.resolve(true);
    return new Promise(function (resolve) {
      showApproval(kind, path, message, content, resolve);
    });
  }

  function showApproval(kind, path, message, content, resolve) {
    var card = document.createElement("div");
    card.className = "approve-card";
    var title = document.createElement("p");
    title.className = "approve-title";
    title.textContent = kind === "delete" ? "Delete this file?" : "Save this change?";
    card.appendChild(title);
    var info = document.createElement("p");
    info.className = "approve-path";
    info.textContent = path + " \u2014 " + message;
    card.appendChild(info);
    if (kind === "write") {
      var pre = document.createElement("pre");
      pre.className = "approve-preview";
      pre.textContent = content.length > 1800 ? content.slice(0, 1800) + "\n..." : content;
      card.appendChild(pre);
    }
    var row = document.createElement("div");
    row.className = "approve-actions";
    var save = document.createElement("button");
    save.type = "button";
    save.className = "btn-primary";
    save.textContent = kind === "delete" ? "Delete on GitHub" : "Save to GitHub";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "clear-btn";
    cancel.textContent = "Cancel";
    row.appendChild(save);
    row.appendChild(cancel);
    card.appendChild(row);
    var stateLine = document.createElement("p");
    stateLine.className = "notes-status";
    card.appendChild(stateLine);
    log.appendChild(card);
    scrollDown();

    function finish(ok) {
      save.disabled = true;
      cancel.disabled = true;
      stateLine.textContent = ok ? "Saving to GitHub..." : "Cancelled. Nothing was saved.";
      resolve(ok);
    }
    save.addEventListener("click", function () { finish(true); });
    cancel.addEventListener("click", function () { finish(false); });
  }

  // ---- Setup flow ----

  function loadRepos() {
    return B.gh("/user/repos?per_page=100&sort=pushed", {}, S().githubToken).then(function (list) {
      repoSelect.textContent = "";
      var repos = (list || []).filter(function (r) { return r && r.full_name; });
      if (!repos.length) {
        repoSelect.appendChild(new Option("No repos found for this token", ""));
      } else {
        repos.forEach(function (r) {
          repoSelect.appendChild(new Option(r.full_name + (r.private ? " (private)" : ""), r.full_name));
        });
        var found = repos.some(function (r) { return r.full_name === S().repo; });
        if (found) repoSelect.value = S().repo;
        else if (repos.length === 1) repoSelect.value = repos[0].full_name;
      }
      branchInput.value = S().branch || "main";
      askFirst.checked = S().askFirst !== false;
      return repos;
    }).catch(function (e) {
      var err = new Error(e.message);
      err.userMessage = (e.status === 401 || e.status === 403)
        ? "That GitHub token did not work. Make sure it can read the repos you picked."
        : (e.userMessage || "Could not load your repos: " + e.message);
      throw err;
    });
  }

  function showSetup() {
    chatPanel.hidden = true;
    setupPanel.hidden = false;
    keyStatus.textContent = "";
    geminiInput.value = "";
    tokenInput.value = "";
    geminiInput.placeholder = S().geminiKey ? "Saved. Paste a new key to change it." : "Paste your Gemini key";
    tokenInput.placeholder = S().githubToken ? "Saved. Paste a new token to change it." : "github_pat_...";
    forgetBtn.hidden = !(S().geminiKey || S().githubToken || S().repo);
    repoStep.hidden = true;
    if (S().githubToken) {
      keyStatus.textContent = "Loading your repos...";
      loadRepos().then(function () {
        keyStatus.textContent = "Pick a repo below.";
        repoStep.hidden = false;
      }).catch(function (e) {
        keyStatus.textContent = e.userMessage || e.message;
      });
    }
  }

  function showChat() {
    setupPanel.hidden = true;
    chatPanel.hidden = false;
    chatRepo.textContent = "Working on: " + S().repo + " (" + S().branch + ")";
    showModel(B.model);
    refreshUndo();
    renderChat();
    autoGrow();
  }

  // ---- Events ----

  keyForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var gk = geminiInput.value.trim();
    var tk = tokenInput.value.trim();
    if (gk) S().geminiKey = gk;
    if (tk) S().githubToken = tk;
    if (!S().geminiKey || !S().githubToken) {
      keyStatus.textContent = "Paste both keys first.";
      return;
    }
    keyStatus.textContent = "Checking keys...";
    B.checkGemini(S().geminiKey).then(function () {
      return loadRepos();
    }).then(function () {
      B.saveSettings();
      keyStatus.textContent = "Keys look good. Pick a repo below.";
      geminiInput.value = "";
      tokenInput.value = "";
      geminiInput.placeholder = "Saved. Paste a new key to change it.";
      tokenInput.placeholder = "Saved. Paste a new token to change it.";
      forgetBtn.hidden = false;
      repoStep.hidden = false;
      repoSelect.focus();
    }).catch(function (e) {
      keyStatus.textContent = e.userMessage || ("Could not check the keys: " + (e.message || "try again."));
    });
  });

  startBtn.addEventListener("click", function () {
    var repo = repoSelect.value;
    if (!repo) { keyStatus.textContent = "Pick a repo first."; return; }
    S().repo = repo;
    S().branch = branchInput.value.trim() || "main";
    S().askFirst = askFirst.checked;
    B.saveSettings();
    showChat();
  });

  forgetBtn.addEventListener("click", function () {
    if (!window.confirm("Remove the saved keys and repo from this browser?")) return;
    B.forgetSettings();
    showSetup();
  });

  openSettings.addEventListener("click", function () {
    if (B.busy) return;
    showSetup();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (B.send(input.value)) {
      input.value = "";
      autoGrow();
    }
  });

  input.addEventListener("input", autoGrow);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (B.send(input.value)) {
        input.value = "";
        autoGrow();
      }
    }
  });

  sendBtn.addEventListener("click", function (e) {
    if (!B.busy) return;
    e.preventDefault();
    B.requestStop();
    sendBtn.disabled = true;
    sendBtn.textContent = "Stopping...";
  });

  if (undoBtn) undoBtn.addEventListener("click", function () {
    if (B.busy) return;
    if (!window.confirm("Undo the last save? The old files go back on GitHub.")) return;
    undoBtn.disabled = true;
    B.undoLast().then(function (out) {
      if (out && out.error) note(out.error, true);
      else note((out && out.result) || "Undone.");
      refreshUndo();
    }).catch(function (e) {
      note("Could not undo: " + e.message, true);
      refreshUndo();
    }).then(function () {
      if (undoBtn) undoBtn.disabled = B.busy;
    });
  });

  clearBtn.addEventListener("click", function () {
    if (B.busy) return;
    B.contents = [];
    B.saveChat();
    log.textContent = "";
    addBubble("ai", B.WELCOME);
    input.focus();
  });

  // ---- Wire the shared helpers and start ----

  B.addBubble = addBubble;
  B.note = note;
  B.setBusy = setBusy;
  B.ask = withApproval;
  B.onNeedSetup = showSetup;
  B.focusInput = function () { input.focus(); };
  B.onModelChange = showModel;
  B.onUndoChange = refreshUndo;

  B.loadSettings();
  B.loadChat();
  if (B.loadUndo) B.loadUndo();
  if (S().geminiKey && S().githubToken && S().repo) showChat();
  else showSetup();
})(window.AIOBuild);
