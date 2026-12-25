// Recent saves list for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  function refreshCommits() {
    var el = document.getElementById("chat-commits");
    if (!el || !B.settings || !B.settings.githubToken || !B.settings.repo || !B.repoInfo) return;
    var r = B.repoInfo();
    var b = B.curBranch ? B.curBranch() : B.settings.branch;
    B.gh("/repos/" + r.owner + "/" + r.repo + "/commits?per_page=5&sha=" + encodeURIComponent(b)).then(function (list) {
      el.textContent = "";
      var items = Array.isArray(list) ? list : [];
      if (!items.length) { el.hidden = true; return; }
      items.forEach(function (c) {
        var li = document.createElement("li");
        var msg = String((c && c.commit && c.commit.message) || "").split("\n")[0];
        var sha = c && c.sha ? String(c.sha).slice(0, 7) : "";
        var when = "";
        var iso = c && c.commit && c.commit.author && c.commit.author.date;
        if (iso) {
          var d = new Date(iso);
          if (!isNaN(d.getTime())) {
            when = d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " " +
              d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
          }
        }
        li.textContent = msg + " \u00b7 " + sha + (when ? " \u00b7 " + when : "");
        el.appendChild(li);
      });
      el.hidden = false;
    }).catch(function () { el.hidden = true; });
  }

  B.refreshCommits = refreshCommits;
})(window.AIOBuild);
