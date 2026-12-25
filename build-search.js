// Fallback file search for the Build page: used when GitHub code search says no.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  // Text files that are safe to scan for a word.
  var TEXT_EXT = /\.(html?|css|js|json|md|txt|svg|xml|yml|yaml|py|java|kt|c|h|cpp|cs|sh|bat|cmd|toml|ini|webmanifest|gitignore|nojekyll)$/i;

  function isTextPath(p) {
    var name = String(p || "").split("/").pop() || "";
    if (name.indexOf(".") === -1) return /^(readme|license|makefile|dockerfile)$/i.test(name);
    return TEXT_EXT.test(name);
  }

  // List the files, then read the first few text files and look for the word.
  function searchTree(query) {
    var r = B.repoInfo();
    var q = String(query || "").toLowerCase();
    var SCAN = 24;
    return B.gh("/repos/" + r.owner + "/" + r.repo + "/git/trees/" + encodeURIComponent(B.curBranch()) + "?recursive=1").then(function (data) {
      var files = ((data && data.tree) || []).filter(function (e) {
        return e.type === "blob" && isTextPath(e.path) && !(e.size > 120000);
      });
      if (!files.length) return { result: "No text files to search." };
      var slice = files.slice(0, SCAN);
      var hits = [];
      return slice.reduce(function (chain, f) {
        return chain.then(function () {
          return B.gh("/repos/" + r.owner + "/" + r.repo + "/git/blobs/" + f.sha).then(function (blob) {
            var text = blob && blob.encoding === "base64" ? B.b64decode(blob.content || "") : String((blob && blob.content) || "");
            if (text.toLowerCase().indexOf(q) !== -1) hits.push(f.path);
          }).catch(function () {});
        });
      }, Promise.resolve()).then(function () {
        var more = files.length > SCAN ? "\n\n[Searched the first " + SCAN + " of " + files.length + " text files.]" : "";
        if (!hits.length) return { result: "No files matched." + more };
        return { result: hits.join("\n") + more };
      });
    });
  }

  B.searchTree = searchTree;
})(window.AIOBuild);
