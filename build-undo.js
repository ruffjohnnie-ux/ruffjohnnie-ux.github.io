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

  // ---- Undo the last n saves, newest first ----
  // Each save goes back to the files it changed. Saves are dropped only when
  // all their files went back.

  B.undoCount = function (n) {
    B.loadUndo();
    var list = B.undos || [];
    n = Math.min(Math.max(1, n | 0), list.length);
    if (!n) return Promise.resolve({ error: "There is nothing to undo." });
    var recs = list.slice(list.length - n).reverse();
    var done = [], count = 0, failed = "";

    function undoFile(f) {
      var br = f.branch || S().branch;
      if (typeof f.prev !== "string") {
        return B.getOld(f.path, br).then(function (curFile) {
          if (!curFile.sha) return;
          return B.gh(url(f.path), {
            method: "DELETE",
            body: { message: "Undo last change to " + f.path, sha: curFile.sha, branch: br }
          });
        });
      }
      return B.putFile(f.path, f.prev, "Undo last change to " + f.path, br);
    }

    return recs.reduce(function (chain, rec) {
      return chain.then(function () {
        if (failed) return;
        return rec.files.reduce(function (c, f) {
          return c.then(function () {
            if (failed) return;
            return undoFile(f).then(function () {
              done.push(f.path);
            }, function (e) {
              failed = f.path + " (" + e.message + ")";
              B.note("Could not undo " + f.path + ": " + e.message, true);
            });
          });
        }, Promise.resolve()).then(function () {
          if (failed) return;
          count++;
          B.undos = B.undos.slice(0, -1);
        });
      });
    }, Promise.resolve()).then(function () {
      B.undo = B.undos[B.undos.length - 1] || null;
      store();
      notify();
      if (!failed) {
        return { result: "Undid " + count + (count === 1 ? " save" : " saves") + " for: " + done.join(", ") };
      }
      return { error: "Could not undo all files. Failed: " + failed + ". Undone: " + done.join(", ") + "." };
    });
  };

  // Undo the last save (one step back).
  B.undoLast = function () {
    return B.undoCount(1);
  };
})(window.AIOBuild);
