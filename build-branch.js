// Branch and pull request tools for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  function toolStartBranch(name) {
    name = String(name || "").trim();
    var base = B.baseBranch();
    if (!/^[A-Za-z0-9._\/-]{1,60}$/.test(name) || name.indexOf("..") !== -1 || name.charAt(0) === "/" || name.charAt(name.length - 1) === "/" || name === base) {
      return Promise.resolve({ error: "That branch name is not allowed. Use letters, numbers, dash or slash, and a new name." });
    }
    var r = B.repoInfo();
    return B.gh("/repos/" + r.owner + "/" + r.repo + "/git/ref/heads/" + encodeURIComponent(base)).then(function (ref) {
      var sha = ref && ref.object && ref.object.sha;
      if (!sha) throw new Error("Could not find the main branch.");
      return B.gh("/repos/" + r.owner + "/" + r.repo + "/git/refs", { method: "POST", body: { ref: "refs/heads/" + name, sha: sha } });
    }).then(function () {
      B.workBranch = name;
      if (B.onBranchChange) B.onBranchChange();
      B.note("Made branch " + name + " from " + base + ". New saves go to this branch.");
      return { result: "Made a new branch " + name + " from " + base + ". New saves go to this branch. When it is ready, call open_pull_request." };
    }).catch(function (e) {
      if (e.status === 422) return { error: "GitHub did not make the branch. The name may already exist. Try a new name." };
      return { error: "Could not make the branch: " + e.message };
    });
  }

  function toolOpenPr(title, body) {
    var cur = B.curBranch();
    var base = B.baseBranch();
    if (cur === base) return Promise.resolve({ error: "You are on " + base + ". Call start_branch first, then save files there." });
    title = String(title || "Update from Build").trim().slice(0, 200) || "Update from Build";
    var r = B.repoInfo();
    return B.gh("/repos/" + r.owner + "/" + r.repo + "/pulls", {
      method: "POST",
      body: { title: title, head: cur, base: base, body: String(body || "") }
    }).then(function (data) {
      B.workBranch = null;
      if (B.onBranchChange) B.onBranchChange();
      var num = data && data.number ? " #" + data.number : "";
      var link = data && data.html_url ? " " + data.html_url : "";
      B.note("Opened pull request" + num + ". Open it on GitHub to check and merge it. New saves go back to " + base + " now.");
      return { result: "Opened pull request" + num + "." + link + " New saves go back to " + base + " now." };
    }).catch(function (e) {
      if (e.status === 422) return { error: "GitHub did not open the pull request. There may be no new commits on the branch." };
      return { error: "Could not open the pull request: " + e.message };
    });
  }

  B.branchTool = function (name, args) {
    args = args || {};
    if (name === "start_branch") return toolStartBranch(args.name);
    if (name === "open_pull_request") return toolOpenPr(args.title, args.body);
    return Promise.resolve({ error: "Unknown branch tool: " + name });
  };
})(window.AIOBuild);
