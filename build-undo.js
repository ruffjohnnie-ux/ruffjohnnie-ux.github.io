// Undo records for the Build page (this browser only).
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var UNDO = "aio-build-undo-v1";
  var KEEP = 5; // how many saves Undo can step back through

  function S() { return B.getSettings(); }
  function url(path) {
    var r = B.repoInfo();
    return "/repos/" + r.owner + "/" + r.repo + "/contents/" + B.encPath(path);
  }
  function notify() { if (B.onUndoChange) B.onUndoChange(); }

  // B.undos is a list, oldest first. Undo steps back one record at a time.

  function store() {
    try {
      if (B.undos && B.undos.length) localStorage.setItem(UNDO, JSON.stringify(B.undos));
      else localStorage.removeItem(UNDO);
    } catch (e) {}
  }

  B.loadUndo = function () {
    var list = [];
    try {
      var raw = localStorage.getItem(UNDO);
      var o = raw ? JSON.parse(raw) : null;
      if (Array.isArray(o)) list = o;
      else if (o && Array.isArray(o.files) && o.files.length) list = [o];
    } catch (e) { list = []; }
    B.undos = list.filter(function (r) { return r && Array.isArray(r.files) && r.files.length; }).slice(-KEEP);
    B.undo = B.undos[B.undos.length - 1] || null;
    return B.undo;
  };

  // Keep up to KEEP saves. Drop older ones first when the browser storage is full.
  // Returns false when even this one save is too big to keep.
  B.saveUndo = function (rec) {
    rec.at = Date.now();
    var list = (B.undos || []).concat([rec]).slice(-KEEP);
    while (list.length) {
      try {
        localStorage.setItem(UNDO, JSON.stringify(list));
        B.undos = list;
        B.undo = rec;
        notify();
        return true;
      } catch (e) {
        if (list.length === 1) break;
        list = list.slice(1);
      }
    }
    notify();
    return false;
  };

  B.clearUndo = function () {
    B.undos = [];
    B.undo = null;
    try { localStorage.removeItem(UNDO); } catch (e) {}
    notify();
  };

  // ---- Undo the last save (one step back) ----

  B.undoLast = function () {
    B.loadUndo();
    var list = B.undos || [];
    if (!list.length) return Promise.resolve({ error: "There is nothing to undo." });
    var rec = list[list.length - 1];
    var done = [], failed = "";
    return rec.files.reduce(function (chain, f) {
      return chain.then(function () {
        var br = f.branch || S().branch;
        if (typeof f.prev !== "string") {
          return B.getOld(f.path, br).then(function (curFile) {
            if (!curFile.sha) { done.push(f.path); return; }
            return B.gh(url(f.path), {
              method: "DELETE",
              body: { message: "Undo last change to " + f.path, sha: curFile.sha, branch: br }
            }).then(function () { done.push(f.path); });
          });
        }
        return B.putFile(f.path, f.prev, "Undo last change to " + f.path, br).then(function () { done.push(f.path); });
      }).catch(function (e) {
        failed = f.path + " (" + e.message + ")";
        B.note("Could not undo " + f.path + ": " + e.message, true);
      });
    }, Promise.resolve()).then(function () {
      if (!failed) {
        B.undos = list.slice(0, -1);
        B.undo = B.undos[B.undos.length - 1] || null;
        store();
        notify();
        return { result: "Undid the last save for: " + done.join(", ") };
      }
      return { error: "Could not undo all files. Failed: " + failed + ". Undone: " + done.join(", ") + "." };
    });
  };
})(window.AIOBuild);
