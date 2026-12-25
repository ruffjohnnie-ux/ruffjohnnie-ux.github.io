// Save and delete tools for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  function S() { return B.getSettings(); }
  function repo() { return B.repoInfo(); }
  function url(path) { return "/repos/" + repo().owner + "/" + repo().repo + "/contents/" + B.encPath(path); }
  function cur() { return B.curBranch ? B.curBranch() : S().branch; }

  function savedNote(ok) {
    if (!ok) B.note("Saved to GitHub. Undo could not remember this save because the browser storage is full.", true);
  }

  function putFile(path, content, message, branch) {
    branch = branch || cur();
    return B.getOld(path, branch).then(function (old) {
      var body = { message: message, content: B.b64encode(content), branch: branch };
      if (old.sha) body.sha = old.sha;
      return B.gh(url(path), { method: "PUT", body: body }).then(function (data) {
        var sha = data && data.commit && data.commit.sha ? data.commit.sha.slice(0, 7) : "";
        return { old: old, sha: sha };
      });
    });
  }

  function toolWrite(args) {
    var path = B.cleanPath(args.path);
    var content = typeof args.content === "string" ? args.content : "";
    var message = String(args.message || ("Update " + path));
    if (!path) return Promise.resolve({ error: "That file path is not allowed." });
    if (content.length > 800000) return Promise.resolve({ error: "That file is too big to save here." });
    var branch = cur();
    return B.getOld(path, branch).then(function (before) {
      return B.ask("write", path, message, content, before.content).then(function (ok) {
        if (!ok) return { result: "Johnnie did not save this change." };
        return putFile(path, content, message, branch).then(function (out) {
          savedNote(B.saveUndo({ label: message, files: [{ path: path, prev: before.content, branch: branch }] }));
          B.note("Saved " + path + " to GitHub." + (out.sha ? " Commit " + out.sha + "." : ""));
          return { result: "Saved " + path + " to GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not save " + path + ": " + e.message, true);
      return { error: "Could not save " + path + ": " + e.message };
    });
  }

  function toolDelete(args) {
    var path = B.cleanPath(args.path);
    var message = String(args.message || ("Delete " + path));
    if (!path) return Promise.resolve({ error: "That file path is not allowed." });
    var branch = cur();
    return B.getOld(path, branch).then(function (before) {
      return B.ask("delete", path, message, "").then(function (ok) {
        if (!ok) return { result: "Johnnie did not delete this file." };
        if (!before.sha) throw new Error("File not found: " + path);
        return B.gh(url(path), {
          method: "DELETE",
          body: { message: message, sha: before.sha, branch: branch }
        }).then(function () {
          savedNote(B.saveUndo({ label: message, files: [{ path: path, prev: before.content, branch: branch }] }));
          B.note("Deleted " + path + " on GitHub.");
          return { result: "Deleted " + path + " from GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not delete " + path + ": " + e.message, true);
      return { error: "Could not delete " + path + ": " + e.message };
    });
  }

  function toolSaveFiles(args) {
    var message = String(args.message || "Update files");
    var list = Array.isArray(args.files) ? args.files : [];
    var items = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i] || {};
      var p = B.cleanPath(f.path);
      var c = typeof f.content === "string" ? f.content : "";
      if (!p) return Promise.resolve({ error: "That file path is not allowed: " + String(f.path || "") });
      if (c.length > 800000) return Promise.resolve({ error: "File is too big to save here: " + p });
      items.push({ path: p, content: c });
    }
    if (!items.length) return Promise.resolve({ error: "No files to save." });
    if (items.length > 10) return Promise.resolve({ error: "Too many files in one save. Save 10 files or less." });
    var paths = items.map(function (it) { return it.path; });
    var label = paths.length + (paths.length === 1 ? " file: " : " files: ") + paths.join(", ");
    var branch = cur();
    return Promise.all(items.map(function (it) { return B.getOld(it.path, branch); })).then(function (olds) {
      var preview = {
        files: items.map(function (it, idx) {
          return { path: it.path, content: it.content, old: olds[idx].content };
        })
      };
      return B.ask("write", label, message, "", preview).then(function (ok) {
        if (!ok) return { result: "Johnnie did not save these changes." };
        var saved = [], failed = "";
        return items.reduce(function (chain, it, idx) {
          return chain.then(function () {
            return putFile(it.path, it.content, message, branch).then(function (out) {
              saved.push({ path: it.path, prev: olds[idx].content, branch: branch });
              B.note("Saved " + it.path + " to GitHub." + (out.sha ? " Commit " + out.sha + "." : ""));
            }, function (e) {
              failed = it.path + " (" + e.message + ")";
              B.note("Could not save " + it.path + ": " + e.message, true);
            });
          });
        }, Promise.resolve()).then(function () {
          if (saved.length) savedNote(B.saveUndo({ label: message, files: saved }));
          var names = saved.map(function (s) { return s.path; }).join(", ");
          if (!saved.length) return { error: "Could not save any file: " + failed };
          if (failed) return { result: "Saved " + names + ". Failed to save " + failed + "." };
          return { result: "Saved " + names + " to GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not save files: " + e.message, true);
      return { error: "Could not save files: " + e.message };
    });
  }

  B.saveTool = function (name, args) {
    args = args || {};
    if (name === "write_file") return toolWrite(args);
    if (name === "delete_file") return toolDelete(args);
    if (name === "save_files") return toolSaveFiles(args);
    return Promise.resolve({ error: "Unknown tool: " + name });
  };

  B.putFile = putFile;
})(window.AIOBuild);
