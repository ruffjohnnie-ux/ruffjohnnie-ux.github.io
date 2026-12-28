// Build page: chat drawing and chat buttons.
// Setup is in build-setup.js. The AI logic is in build-agent.js. The GitHub
// tools are in build-gh.js, build-api.js, build-branch.js, build-save.js and build-undo.js.
(function (B) {
  var chatRepo = document.getElementById("chat-repo");
  var modelLabel = document.getElementById("chat-model");
  var openSettings = document.getElementById("open-settings");
  var log = document.getElementById("chat-log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var sendBtn = document.getElementById("send-btn");
  var clearBtn = document.getElementById("clear-chat");
  var undoBtn = document.getElementById("undo-btn");
  var prBtn = document.getElementById("open-pr");
  var chatDownloadBtn = document.getElementById("chat-download");
  var chatImportBtn = document.getElementById("chat-import-btn");
  var chatImportInput = document.getElementById("chat-import");
  if (!log || !form || !input || !sendBtn) return;

  function S() { return B.settings; }

  // ---- Chat drawing ----

  function scrollDown() { log.scrollTop = log.scrollHeight; }

  var rendering = false;
  var MAX_LOG = 80;

  function remember(entry) {
    if (rendering) return;
    B.log = B.log || [];
    B.log.push(entry);
    if (B.log.length > MAX_LOG) B.log = B.log.slice(-MAX_LOG);
  }

  function makeBubble(role, text, extra) {
    var div = document.createElement("div");
    div.className = "msg " + (role === "user" ? "msg-user" : "msg-ai") + (extra ? " " + extra : "");
    div.textContent = text;
    return div;
  }

  function appendNote(text, isError) {
    var div = document.createElement("p");
    div.className = "tool-note" + (isError ? " tool-note-err" : "");
    div.textContent = text;
    return div;
  }

  function addBubble(role, text, extra) {
    var div = makeBubble(role, text, extra);
    log.appendChild(div);
    scrollDown();
    if (extra !== "msg-pending") remember({ r: role === "user" ? "u" : "a", t: text });
    return div;
  }

  function addRetry(bubble, fn) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "clear-btn retry-btn";
    btn.textContent = "Try again";
    btn.addEventListener("click", function () {
      if (B.busy) return;
      btn.disabled = true;
      fn();
    });
    bubble.appendChild(btn);
  }

  function note(text, isError) {
    log.appendChild(appendNote(text, isError));
    scrollDown();
    remember({ r: "n", t: text, e: isError ? 1 : 0 });
  }

  // A note with links, for example the commit on GitHub after a save.
  function noteLink(text, links) {
    var p = document.createElement("p");
    p.className = "tool-note";
    if (text) p.appendChild(document.createTextNode(text));
    var plain = text || "";
    (links || []).forEach(function (l) {
      var a = document.createElement("a");
      a.href = l.h;
      a.textContent = l.t;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      if (p.childNodes.length) p.appendChild(document.createElement("br"));
      p.appendChild(a);
      plain += (plain ? "\n" : "") + l.t + ": " + l.h;
    });
    log.appendChild(p);
    scrollDown();
    remember({ r: "n", t: plain });
  }

  // Pick one of the last saves to undo. Older picks also undo the newer saves.
  function showUndoCard() {
    if (B.busy) return;
    if (B.loadUndo) B.loadUndo();
    var list = (B.undos || []).slice().reverse();
    if (!list.length) { note("There is nothing to undo."); return; }
    if (document.getElementById("undo-card")) return;
    var card = document.createElement("div");
    card.id = "undo-card";
    card.className = "approve-card undo-card";
    var title = document.createElement("p");
    title.className = "approve-title";
    title.textContent = "Undo a save";
    card.appendChild(title);
    var hint = document.createElement("p");
    hint.className = "approve-path";
    hint.textContent = "Pick a save to go back to. That save and the newer ones are undone.";
    card.appendChild(hint);
    list.forEach(function (rec, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "clear-btn undo-item";
      var when = "";
      if (rec.at) {
        var d = new Date(rec.at);
        if (!isNaN(d.getTime())) {
          when = " (" + d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " +
            d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) + ")";
        }
      }
      var label = String(rec.label || "Saved files").slice(0, 80);
      btn.textContent = (idx === 0 ? "Undo: " : "Undo " + (idx + 1) + " saves, back to: ") + label + when;
      btn.addEventListener("click", function () {
        if (B.busy) return;
        card.remove();
        var n = idx + 1;
        if (!window.confirm("Undo " + n + (n === 1 ? " save" : " saves") + "? The old files go back on GitHub.")) return;
        undoBtn.disabled = true;
        B.undoCount(n).then(function (out) {
          if (out && out.error) note(out.error, true);
          else note((out && out.result) || "Undone.");
          refreshUndo();
          if (B.refreshCommits) B.refreshCommits();
        }).catch(function (e) {
          note("Could not undo: " + e.message, true);
          refreshUndo();
        }).then(function () {
          if (undoBtn) undoBtn.disabled = B.busy;
        });
      });
      card.appendChild(btn);
    });
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "clear-btn approve-preview-btn";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", function () { card.remove(); });
    card.appendChild(cancel);
    addCard(card);
  }

  function addCard(card) {
    log.appendChild(card);
    scrollDown();
  }

  function renderChat() {
    log.textContent = "";
    rendering = true;
    var entries = B.log || [];
    if (!entries.length) {
      log.appendChild(makeBubble("ai", B.WELCOME));
    } else {
      entries.forEach(function (item) {
        if (item.r === "n") log.appendChild(appendNote(item.t, !!item.e));
        else log.appendChild(makeBubble(item.r === "u" ? "user" : "ai", item.t));
      });
    }
    rendering = false;
    scrollDown();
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
    if (prBtn) prBtn.disabled = state;
  }

  // ---- Top lines: repo, branch, model and undo ----

  function updateRepoLabel() {
    var text = "Working on: " + S().repo + " (" + S().branch + ")";
    if (B.workBranch) {
      text = "Working on: " + S().repo + ". New branch: " + B.workBranch + ". Saves go here until you open a pull request. Main branch: " + S().branch + ".";
    }
    chatRepo.textContent = text;
  }

  function refreshPr() {
    if (prBtn) prBtn.hidden = !B.workBranch;
  }

  function showModel(model) {
    if (modelLabel) {
      modelLabel.textContent = "Free AI model: " + (model || "gemini-3.5-flash-lite") + ". The free plan has a daily limit.";
    }
  }

  function refreshUndo() {
    if (!undoBtn) return;
    if (B.loadUndo) B.loadUndo();
    var list = B.undos || [];
    var rec = list[list.length - 1] || null;
    undoBtn.hidden = !rec;
    if (rec) undoBtn.title = rec.label || "";
  }

  // ---- Events ----

  openSettings.addEventListener("click", function () {
    if (B.busy) return;
    if (B.showSetup) B.showSetup();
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
    showUndoCard();
  });

  if (prBtn) prBtn.addEventListener("click", function () {
    if (B.busy || !B.workBranch) return;
    var title = window.prompt("Pull request title", "Update from Build");
    if (title === null) return;
    title = title.trim() || "Update from Build";
    prBtn.disabled = true;
    B.branchTool("open_pull_request", { title: title, body: "Changes from the Build page." }).then(function (out) {
      if (out && out.error) note(out.error, true);
      else note((out && out.result) || "Opened the pull request.");
      refreshPr();
      if (B.refreshCommits) B.refreshCommits();
    }).catch(function (e) {
      note("Could not open the pull request: " + e.message, true);
    }).then(function () {
      if (prBtn) prBtn.disabled = B.busy;
    });
  });

  clearBtn.addEventListener("click", function () {
    if (B.busy) return;
    B.contents = [];
    B.log = [];
    B.saveChat();
    log.textContent = "";
    addBubble("ai", B.WELCOME);
    remember({ r: "a", t: B.WELCOME });
    input.focus();
  });

  if (chatDownloadBtn) chatDownloadBtn.addEventListener("click", function () {
    if (B.busy) return;
    B.downloadChat();
    note("Chat saved to all-in-one-chat.txt.");
  });

  if (chatImportBtn && chatImportInput) {
    chatImportBtn.addEventListener("click", function () {
      if (!B.busy) chatImportInput.click();
    });
    chatImportInput.addEventListener("change", function () {
      var file = chatImportInput.files && chatImportInput.files[0];
      chatImportInput.value = "";
      if (!file) return;
      if (file.size > 1000000) {
        note("That file is too big. Use a chat file under 1 MB.", true);
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        if (!window.confirm("Replace the chat on this page with the loaded chat?")) return;
        var n = B.loadChatText(String(reader.result || ""));
        if (n < 0) {
          note("That file has no chat in it. Load a file saved with Download chat.", true);
          return;
        }
        renderChat();
        note("Loaded " + n + (n === 1 ? " line" : " lines") + " from " + file.name + ".");
      };
      reader.onerror = function () { note("Could not read that file.", true); };
      reader.readAsText(file);
    });
  }

  // ---- Wire the shared helpers ----

  B.addBubble = addBubble;
  B.addRetry = addRetry;
  B.note = note;
  B.noteLink = noteLink;
  B.addCard = addCard;
  B.setBusy = setBusy;
  B.renderChat = renderChat;
  B.showModel = showModel;
  B.focusInput = function () { input.focus(); };
  B.onModelChange = showModel;
  B.onUndoChange = refreshUndo;
  B.onBranchChange = function () { updateRepoLabel(); refreshPr(); if (B.refreshCommits) B.refreshCommits(); };

  // Called by build-setup.js when the keys, repo and branch are ready.
  B.startView = function () {
    updateRepoLabel();
    refreshPr();
    showModel(B.model);
    refreshUndo();
    renderChat();
    autoGrow();
    if (B.refreshCommits) B.refreshCommits();
  };
})(window.AIOBuild);
