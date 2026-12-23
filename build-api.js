// GitHub helpers and tools for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var MAX_FILE = 60000;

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
          if (res.status === 401) err.userMessage = "That GitHub token did not work. Check it and try again.";
          else if (res.status === 403) err.userMessage = "GitHub said no. Check the token has Contents: Read and write for this repo.";
          else if (res.status === 404) err.userMessage = "GitHub could not find that. Check the repo, branch and file path.";
          else if (res.status === 422) err.userMessage = "GitHub could not save that change. The file may have changed. Try again.";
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

  function getSha(r, path) {
    return gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + encPath(path) + "?ref=" + encodeURIComponent(S().branch))
      .then(function (data) { return data && data.type === "file" ? data.sha : null; })
      .catch(function (e) { if (e.status === 404) return null; throw e; });
  }

  var TOOLS = [
    {
      name: "list_files",
      description: "List file paths in the repository. You can give a folder to list only that folder.",
      parameters: {
        type: "object",
        properties: {
          folder: { type: "string", description: "Optional folder path, for example projects or src. Leave empty for the whole repo." }
        }
      }
    },
    {
      name: "read_file",
      description: "Read one text file from the repository.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "File path from the repo root, for example index.html." }
        },
        required: ["path"]
      }
    },
    {
      name: "write_file",
      description: "Save a whole text file to the repository. This makes a commit on the branch. Use read_file first so you keep the existing code.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "File path from the repo root." },
          content: { type: "string", description: "The full new text of the file." },
          message: { type: "string", description: "Short commit message that says what changed." }
        },
        required: ["path", "content", "message"]
      }
    },
    {
      name: "delete_file",
      description: "Delete one file from the repository. This makes a commit on the branch.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "File path from the repo root." },
          message: { type: "string", description: "Short commit message that says why." }
        },
        required: ["path", "message"]
      }
    }
  ];

  function toolList(folder) {
    var r = repoInfo();
    var prefix = cleanPath(folder || "");
    return gh("/repos/" + r.owner + "/" + r.repo + "/git/trees/" + encodeURIComponent(S().branch) + "?recursive=1").then(function (data) {
      var list = (data.tree || []).filter(function (e) { return e.type === "blob"; }).map(function (e) { return e.path; });
      if (prefix) list = list.filter(function (p) { return p.indexOf(prefix + "/") === 0; });
      if (data.truncated) list = list.slice(0, 400);
      if (!list.length) return { result: "No files found." };
      return { result: list.join("\n") };
    }).catch(function (e) { return { error: "Could not list files: " + e.message }; });
  }

  function toolRead(path) {
    var clean = cleanPath(path);
    if (!clean) return Promise.resolve({ error: "That file path is not allowed." });
    var r = repoInfo();
    return gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + encPath(clean) + "?ref=" + encodeURIComponent(S().branch)).then(function (data) {
      if (Array.isArray(data)) {
        return { result: "That is a folder, not a file. Items:\n" + data.map(function (i) { return i.path; }).join("\n") };
      }
      if (!data || data.type !== "file") return { error: "That is not a file." };
      var text = b64decode(data.content || "");
      if (text.indexOf("\u0000") !== -1) return { error: "That looks like a binary file. I cannot read it as text." };
      if (text.length > MAX_FILE) {
        return { result: text.slice(0, MAX_FILE) + "\n\n[File is long. Only the first " + MAX_FILE + " characters are shown.]" };
      }
      return { result: text };
    }).catch(function (e) {
      return { error: e.status === 404 ? "File not found: " + clean : "Could not read " + clean + ": " + e.message };
    });
  }

  function toolWrite(args) {
    var s = S();
    var path = cleanPath(args.path);
    var content = typeof args.content === "string" ? args.content : "";
    var message = String(args.message || ("Update " + path));
    if (!path) return Promise.resolve({ error: "That file path is not allowed." });
    if (content.length > 800000) return Promise.resolve({ error: "That file is too big to save here." });
    var r = repoInfo();
    return B.ask("write", path, message, content).then(function (ok) {
      if (!ok) return { result: "Johnnie did not save this change." };
      return getSha(r, path).then(function (sha) {
        var body = { message: message, content: b64encode(content), branch: s.branch };
        if (sha) body.sha = sha;
        return gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + encPath(path), { method: "PUT", body: body });
      }).then(function (data) {
        var sha = data && data.commit && data.commit.sha ? data.commit.sha.slice(0, 7) : "";
        B.note("Saved " + path + " to GitHub." + (sha ? " Commit " + sha + "." : ""));
        return { result: "Saved " + path + " to GitHub." };
      }).catch(function (e) {
        B.note("Could not save " + path + ": " + e.message, true);
        return { error: "Could not save " + path + ": " + e.message };
      });
    });
  }

  function toolDelete(args) {
    var s = S();
    var path = cleanPath(args.path);
    var message = String(args.message || ("Delete " + path));
    if (!path) return Promise.resolve({ error: "That file path is not allowed." });
    var r = repoInfo();
    return B.ask("delete", path, message, "").then(function (ok) {
      if (!ok) return { result: "Johnnie did not delete this file." };
      return getSha(r, path).then(function (sha) {
        if (!sha) throw new Error("File not found: " + path);
        return gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + encPath(path), {
          method: "DELETE",
          body: { message: message, sha: sha, branch: s.branch }
        });
      }).then(function () {
        B.note("Deleted " + path + " on GitHub.");
        return { result: "Deleted " + path + " from GitHub." };
      }).catch(function (e) {
        B.note("Could not delete " + path + ": " + e.message, true);
        return { error: "Could not delete " + path + ": " + e.message };
      });
    });
  }

  function runTool(name, args) {
    args = args || {};
    if (name === "list_files") return toolList(args.folder);
    if (name === "read_file") return toolRead(args.path);
    if (name === "write_file") return toolWrite(args);
    if (name === "delete_file") return toolDelete(args);
    return Promise.resolve({ error: "Unknown tool: " + name });
  }

  function toolLine(name, args) {
    args = args || {};
    if (name === "list_files") return args.folder ? "Looking in " + args.folder : "Listing files";
    if (name === "read_file") return "Reading " + (args.path || "file");
    if (name === "write_file") return "Saving " + (args.path || "file");
    if (name === "delete_file") return "Deleting " + (args.path || "file");
    return name;
  }

  B.gh = gh;
  B.tools = TOOLS;
  B.runTool = runTool;
  B.toolLine = toolLine;
})(window.AIOBuild);
