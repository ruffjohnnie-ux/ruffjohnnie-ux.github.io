// Build page: key check, repo pick, branch pick and setup show/hide.
// Chat drawing is in build.js. AI and GitHub code are in the other build-*.js files.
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
  var branchList = document.getElementById("branch-list");
  var askFirst = document.getElementById("ask-first");
  var startBtn = document.getElementById("start-build");
  var forgetBtn = document.getElementById("forget-keys");
  var savedTarget = document.getElementById("saved-target");
  var savedBox = document.getElementById("saved-box");
  var dropBranch = document.getElementById("drop-branch");
  if (!setupPanel || !chatPanel || !keyForm || !geminiInput || !tokenInput || !keyStatus || !repoStep || !repoSelect || !branchInput || !startBtn) return;

  function S() { return B.settings; }

  // The last repo check: { repo, canWrite, branches }.
  var lastCheck = null;

  // ---- Repo list, branch list and write check ----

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

  function fillBranches(list, def) {
    if (branchList) {
      branchList.textContent = "";
      (list || []).forEach(function (name) { branchList.appendChild(new Option(name, name)); });
    }
    if (!branchInput.value || (list && list.length && list.indexOf(branchInput.value) === -1)) {
      branchInput.value = def || (list && list[0]) || "main";
    }
  }

  // Check the picked repo: branches and save permission.
  function checkSelected() {
    var repo = repoSelect.value;
    if (!repo) return Promise.resolve(null);
    keyStatus.textContent = "Checking the repo...";
    return B.checkRepo(repo).then(function (info) {
      lastCheck = { repo: repo, canWrite: info.canWrite, branches: info.branches };
      fillBranches(info.branches, info.defaultBranch);
      if (!info.branches.length) {
        keyStatus.textContent = "This repo has no branches yet. Make a first commit on GitHub, then try again.";
      } else if (!info.canWrite) {
        keyStatus.textContent = "GitHub says this token may not be able to save to this repo. You can still start. If a save fails, set Contents to Read and write, then check the keys again.";
      } else {
        keyStatus.textContent = "You can save to this repo. Branches are in the list.";
      }
      return lastCheck;
    }).catch(function (e) {
      lastCheck = null;
      keyStatus.textContent = e.userMessage || ("Could not check the repo: " + e.message);
      return null;
    });
  }

  // ---- Show and hide ----

  // Show where saves go, and let Johnnie stop using a test branch.
  function renderSaved() {
    if (!savedTarget) return;
    if (!S().repo) {
      if (savedBox) savedBox.hidden = true;
      savedTarget.hidden = true;
      if (dropBranch) dropBranch.hidden = true;
      return;
    }
    var text = "Saved: " + S().repo + ", main branch " + S().branch + ".";
    if (B.workBranch) {
      text = "Saved: " + S().repo + ", main branch " + S().branch + ". Test branch: " + B.workBranch + ". Saves go to " + B.workBranch + ".";
    }
    savedTarget.textContent = text;
    if (savedBox) savedBox.hidden = false;
    savedTarget.hidden = false;
    if (dropBranch) dropBranch.hidden = !B.workBranch;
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
    renderSaved();
    repoStep.hidden = true;
    if (S().githubToken) {
      keyStatus.textContent = "Loading your repos...";
      loadRepos().then(function () {
        keyStatus.textContent = "Pick a repo below.";
        repoStep.hidden = false;
        return checkSelected();
      }).catch(function (e) {
        keyStatus.textContent = e.userMessage || e.message;
      });
    }
  }

  function showChat() {
    setupPanel.hidden = true;
    chatPanel.hidden = false;
    if (B.startView) B.startView();
    // A saved working branch may be gone on GitHub (merged or deleted).
    if (B.workBranch && B.checkRepo) {
      var wb = B.workBranch;
      B.checkRepo(S().repo).then(function (info) {
        if (wb !== B.workBranch) return;
        if (info.branches.indexOf(wb) !== -1) return;
        B.setWorkBranch(null);
        if (B.note) B.note("The branch " + wb + " is gone on GitHub. New saves go to " + S().branch + ".", true);
      }).catch(function () {});
    }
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
      geminiInput.value = "";
      tokenInput.value = "";
      geminiInput.placeholder = "Saved. Paste a new key to change it.";
      tokenInput.placeholder = "Saved. Paste a new token to change it.";
      forgetBtn.hidden = false;
      repoStep.hidden = false;
      repoSelect.focus();
      if (!repoSelect.value) {
        keyStatus.textContent = "Keys look good. Pick a repo below.";
        return;
      }
      return checkSelected();
    }).catch(function (e) {
      keyStatus.textContent = e.userMessage || ("Could not check the keys: " + (e.message || "try again."));
    });
  });

  repoSelect.addEventListener("change", function () {
    lastCheck = null;
    checkSelected();
  });

  startBtn.addEventListener("click", function () {
    var repo = repoSelect.value;
    if (!repo) { keyStatus.textContent = "Pick a repo first."; return; }
    startBtn.disabled = true;
    var p = (lastCheck && lastCheck.repo === repo) ? Promise.resolve(lastCheck) : checkSelected();
    p.then(function (info) {
      startBtn.disabled = false;
      if (!info) return;
      if (!info.branches.length) { keyStatus.textContent = "This repo has no branches yet."; return; }
      var br = branchInput.value.trim() || info.defaultBranch || "main";
      if (info.branches.indexOf(br) === -1) {
        keyStatus.textContent = "Branch \"" + br + "\" was not found in this repo. Pick one from the list.";
        return;
      }
      // Keep the test branch when the repo is the same; drop it for another repo.
      var sameRepo = !!(B.workBranch && S().repo === repo);
      S().repo = repo;
      S().branch = br;
      S().askFirst = askFirst.checked;
      if (!sameRepo) B.setWorkBranch(null);
      B.saveSettings();
      showChat();
      if (sameRepo && B.workBranch && B.note) {
        B.note("Still on the test branch " + B.workBranch + ". New saves go there, not to " + br + ".", false);
      }
      if (!info.canWrite && B.note) {
        B.note("GitHub says this token may not save to this repo. Try a small change. If the save fails, set Contents to Read and write, then check the keys again.", true);
      }
    }, function () { startBtn.disabled = false; });
  });

  if (dropBranch) dropBranch.addEventListener("click", function () {
    if (!B.workBranch) return;
    var name = B.workBranch;
    if (!window.confirm("Stop using the test branch " + name + "? New saves go to " + S().branch + ". Nothing on GitHub changes.")) return;
    B.setWorkBranch(null);
    renderSaved();
  });

  forgetBtn.addEventListener("click", function () {
    if (!window.confirm("Remove the saved keys and repo from this browser?")) return;
    B.forgetSettings();
    B.setWorkBranch(null);
    lastCheck = null;
    showSetup();
  });

  // ---- Start ----

  B.showSetup = showSetup;
  B.showChat = showChat;
  B.onNeedSetup = showSetup;

  B.loadSettings();
  B.loadChat();
  if (B.loadUndo) B.loadUndo();
  if (B.loadWorkBranch) B.loadWorkBranch();
  if (S().geminiKey && S().githubToken && S().repo) showChat();
  else showSetup();
})(window.AIOBuild);
