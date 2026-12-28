// Save and delete tools for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  function S() { return B.getSettings(); }
  function repo() { return B.repoInfo(); }
  function url(path) { return "/repos/" + repo().owner + "/" + repo().repo + "/contents/" + B.encPath(path); }
  function cur() { return B.curBranch ? B.curBranch() : S().branch; }
  function errText(e) { return B.errText ? B.errText(e) : ((e && e.message) || "Unknown error"); }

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

  // Links after a save: the commit on GitHub and any changed page on the site.
  function addSaveLinks(sha, pagePaths) {
    if (!B.noteLink) return;
    var r = repo();
    var links = [];
    if (sha) links.push({ t: "Open the commit on GitHub", h: "https://github.com/" + r.owner + "/" + r.repo + "/commit/" + sha });
    (pagePaths || []).forEach(function (p) {
      if (B.siteUrl) links.push({ t: "Open " + p + " on your site", h: B.siteUrl(p) });
    });
    if (links.length) B.noteLink("", links);
  }

  function htmlPaths(paths) {
    return (paths || []).filter(function (p) { return /\.html?$/i.test(p); });
  }

  function refPath(branch) {
    return encodeURIComponent(branch).replace(/%2F/gi, "/");
  }

  // Save many files as one commit with the GitHub Git data calls.
  // The branch moves only at the end, so a failure leaves GitHub as it was.
  function putFilesBatch(items, message, branch) {
    var r = repo();
    var base = "/repos/" + r.owner + "/" + r.repo;
    var refSha = "";
    return B.gh(base + "/git/ref/heads/" + refPath(branch)).then(function (ref) {
      refSha = ref && ref.object && ref.object.sha;
      if (!refSha) throw new Error("Could not find the branch " + branch + ".");
      return B.gh(base + "/git/commits/" + refSha);
    }).then(function (commit) {
      var treeSha = commit && commit.tree && commit.tree.sha;
      if (!treeSha) throw new Error("Could not read the last commit.");
      return items.reduce(function (chain, it) {
        return chain.then(function () {
          return B.gh(base + "/git/blobs", { method: "POST", body: { content: it.content, encoding: "utf-8" } }).then(function (blob) {
            if (!blob || !blob.sha) throw new Error("Could not send " + it.path + ".");
            it.blobSha = blob.sha;
          });
        });
      }, Promise.resolve()).then(function () { return treeSha; });
    }).then(function (baseTree) {
      return B.gh(base + "/git/trees", {
        method: "POST",
        body: {
          base_tree: baseTree,
          tree: items.map(function (it) { return { path: it.path, mode: "100644", type: "blob", sha: it.blobSha }; })
        }
      });
    }).then(function (tree) {
      if (!tree || !tree.sha) throw new Error("Could not build the new file list.");
      return B.gh(base + "/git/commits", { method: "POST", body: { message: message, tree: tree.sha, parents: [refSha] } });
    }).then(function (commit) {
      if (!commit || !commit.sha) throw new Error("Could not make the commit.");
      return B.gh(base + "/git/refs/heads/" + refPath(branch), { method: "PATCH", body: { sha: commit.sha } }).then(function () {
        return commit.sha;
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
          addSaveLinks(out.sha, htmlPaths([path]));
          return { result: "Saved " + path + " to GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not save " + path + ": " + errText(e), true);
      return { error: "Could not save " + path + ": " + errText(e) };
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
        }).then(function (data) {
          var sha = data && data.commit && data.commit.sha ? data.commit.sha.slice(0, 7) : "";
          savedNote(B.saveUndo({ label: message, files: [{ path: path, prev: before.content, branch: branch }] }));
          B.note("Deleted " + path + " on GitHub." + (sha ? " Commit " + sha + "." : ""));
          addSaveLinks(sha, []);
          return { result: "Deleted " + path + " from GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not delete " + path + ": " + errText(e), true);
      return { error: "Could not delete " + path + ": " + errText(e) };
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
        return putFilesBatch(items, message, branch).then(function (fullSha) {
          var sha = String(fullSha).slice(0, 7);
          var saved = items.map(function (it, idx) {
            return { path: it.path, prev: olds[idx].content, branch: branch };
          });
          savedNote(B.saveUndo({ label: message, files: saved }));
          var names = items.map(function (it) { return it.path; }).join(", ");
          B.note("Saved " + names + " to GitHub in one commit " + sha + ".");
          addSaveLinks(sha, htmlPaths(items.map(function (it) { return it.path; })));
          return { result: "Saved " + names + " to GitHub in one commit " + sha + "." };
        }, function (e) {
          B.note("Could not save the files: " + errText(e) + " Nothing was saved on GitHub.", true);
          return { error: "Could not save the files: " + errText(e) + " Nothing was saved on GitHub." };
        });
      });
    }).catch(function (e) {
      B.note("Could not save files: " + errText(e), true);
      return { error: "Could not save files: " + errText(e) };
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
