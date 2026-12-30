// GitHub connection, path helpers and branch state for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  function S() { return B.getSettings(); }

  function gh(path, opts, token) {
    opts = opts || {};
    var headers = {
      "Authorization": "Bearer " + (token || S().githubToken),
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    var init = { method: opts.method || "GET", headers: headers };
    if (opts.body) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    return fetch("https://api.github.com" + path, init).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) {}
        if (!res.ok) {
          var err = new Error((data && data.message) || ("GitHub error " + res.status));
          err.status = res.status;
          var words = (data && data.message) || "";
          if (res.status === 401) err.userMessage = "That GitHub token did not work. Check it and try again.";
          else if (res.status === 403 && /rate limit|abuse detection|too many requests/i.test(words)) err.userMessage = "GitHub's limit for this token is reached for now. Wait a few minutes, then try again.";
          else if (res.status === 403) err.userMessage = "GitHub said no. Check the token has Contents: Read and write for this repo.";
          else if (res.status === 404) err.userMessage = "GitHub could not find that. Check the repo, branch and file path.";
          else if (res.status === 409 || res.status === 422) err.userMessage = "GitHub could not save that change. The file may have changed. Try again.";
          throw err;
        }
        return data;
      });
    }, function () {
      var e = new Error("network");
      e.userMessage = "I could not connect to GitHub. Check your internet and try again.";
      throw e;
    });
  }

  // A plain line for Johnnie, plus GitHub's own words when they add a reason.
  function errText(e) {
    var plain = (e && e.userMessage) || "";
    var raw = (e && e.message) || "";
    if (plain && raw && raw !== plain && raw !== "network") return plain + " GitHub's words: " + raw;
    if (plain) return plain;
    return raw || "Unknown error";
  }

  function repoInfo() {
    var p = S().repo.split("/");
    return { owner: p[0] || "", repo: p[1] || "" };
  }

  function cleanPath(path) {
    path = String(path || "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/\/+$/, "");
    var parts = path.split("/");
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i] || parts[i] === "." || parts[i] === "..") return "";
    }
    return path;
  }

  function encPath(path) {
    return cleanPath(path).split("/").map(encodeURIComponent).join("/");
  }

  function b64encode(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64decode(b64) {
    var bin = atob(String(b64 || "").replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // The branch Johnnie picked, and the branch the AI works on now (a new one after start_branch).
  function baseBranch() { return S().branch; }
  function curBranch() { return B.workBranch || S().branch; }

  // Read the current file: { sha, content }. sha is null when the file is new.
  function getOld(path, branch) {
    var r = repoInfo();
    return gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + encPath(path) + "?ref=" + encodeURIComponent(branch || curBranch()))
      .then(function (data) {
        if (!data || data.type !== "file") return { sha: null, content: null };
        return { sha: data.sha, content: b64decode(data.content || "") };
      })
      .catch(function (e) { if (e.status === 404) return { sha: null, content: null }; throw e; });
  }

  // Check a repo: can this token save there, and what branches does it have?
  function checkRepo(fullName) {
    var p = String(fullName || "").split("/");
    if (!p[0] || !p[1]) return Promise.reject(new Error("Pick a repo first."));
    var base = "/repos/" + p[0] + "/" + p[1];
    return gh(base).then(function (data) {
      // permissions.push is your right on the repo, not the token's right.
      // Only an explicit false is a warning. A missing field means "try it".
      var canWrite = !(data && data.permissions && data.permissions.push === false);
      var def = (data && data.default_branch) || "main";
      return gh(base + "/branches?per_page=100").then(function (list) {
        var names = (list || []).map(function (b) { return b && b.name; }).filter(Boolean);
        return { canWrite: canWrite, defaultBranch: def, branches: names };
      });
    });
  }

  // The public web address of a file in the repo, for GitHub Pages sites.
  function siteUrl(path) {
    var r = repoInfo();
    if (!r.owner || !r.repo) return "";
    var root = "https://" + r.owner + ".github.io/";
    if (r.repo.toLowerCase() !== (r.owner + ".github.io").toLowerCase()) root += r.repo + "/";
    return root + cleanPath(path).split("/").map(encodeURIComponent).join("/");
  }

  B.checkRepo = checkRepo;
  B.errText = errText;
  B.siteUrl = siteUrl;
  B.gh = gh;
  B.repoInfo = repoInfo;
  B.cleanPath = cleanPath;
  B.encPath = encPath;
  B.b64encode = b64encode;
  B.b64decode = b64decode;
  B.baseBranch = baseBranch;
  B.curBranch = curBranch;
  B.getOld = getOld;
})(window.AIOBuild);
