// Tool list and read tools for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {
  var MAX_FILE = 60000;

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
      name: "search_files",
      description: "Search the repository for a word or phrase. Returns the file paths that match.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "A word or short phrase to look for, for example a button id or some text." }
        },
        required: ["query"]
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
      name: "save_files",
      description: "Save one or more text files in one go. Johnnie approves once, then all files are saved in one commit. Use this when you change more than one file.",
      parameters: {
        type: "object",
        properties: {
          files: {
            type: "array",
            description: "The files to save, 1 to 10.",
            items: {
              type: "object",
              properties: {
                path: { type: "string", description: "File path from the repo root." },
                content: { type: "string", description: "The full new text of the file." }
              },
              required: ["path", "content"]
            }
          },
          message: { type: "string", description: "Short commit message that says what changed." }
        },
        required: ["files", "message"]
      }
    },
    {
      name: "start_branch",
      description: "Make a new branch from the current branch and work on it. New saves go to the new branch until a pull request is opened. Use this for bigger changes.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Short branch name, for example build/fix-nav. Letters, numbers, dash, slash, dot and underscore only." }
        },
        required: ["name"]
      }
    },
    {
      name: "open_pull_request",
      description: "Open a pull request from the new branch into the main branch, for Johnnie to check and merge on GitHub. New saves go back to the main branch after this.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short title for the pull request." },
          body: { type: "string", description: "Short list of what changed." }
        },
        required: ["title"]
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
    var r = B.repoInfo();
    var prefix = B.cleanPath(folder || "");
    return B.gh("/repos/" + r.owner + "/" + r.repo + "/git/trees/" + encodeURIComponent(B.curBranch()) + "?recursive=1").then(function (data) {
      var list = (data.tree || []).filter(function (e) { return e.type === "blob"; }).map(function (e) { return e.path; });
      if (prefix) list = list.filter(function (p) { return p.indexOf(prefix + "/") === 0; });
      if (data.truncated) list = list.slice(0, 400);
      if (!list.length) return { result: "No files found." };
      return { result: list.join("\n") };
    }).catch(function (e) { return { error: "Could not list files: " + e.message }; });
  }

  function toolRead(path) {
    var clean = B.cleanPath(path);
    if (!clean) return Promise.resolve({ error: "That file path is not allowed." });
    var r = B.repoInfo();
    return B.gh("/repos/" + r.owner + "/" + r.repo + "/contents/" + B.encPath(clean) + "?ref=" + encodeURIComponent(B.curBranch())).then(function (data) {
      if (Array.isArray(data)) {
        return { result: "That is a folder, not a file. Items:\n" + data.map(function (i) { return i.path; }).join("\n") };
      }
      if (!data || data.type !== "file") return { error: "That is not a file." };
      var text = B.b64decode(data.content || "");
      if (text.indexOf("\u0000") !== -1) return { error: "That looks like a binary file. I cannot read it as text." };
      if (text.length > MAX_FILE) {
        return { result: text.slice(0, MAX_FILE) + "\n\n[File is long. Only the first " + MAX_FILE + " characters are shown. Do not save a whole changed copy of this file. Tell Johnnie the file is too big to change safely here.]" };
      }
      return { result: text };
    }).catch(function (e) {
      return { error: e.status === 404 ? "File not found: " + clean : "Could not read " + clean + ": " + e.message };
    });
  }

  function toolSearch(query) {
    query = String(query || "").trim();
    if (!query) return Promise.resolve({ error: "Give a word or phrase to search for." });
    var r = B.repoInfo();
    var q = query + " repo:" + r.owner + "/" + r.repo;
    return B.gh("/search/code?per_page=30&q=" + encodeURIComponent(q)).then(function (data) {
      var items = (data && data.items) || [];
      if (!items.length) return { result: "No files matched." };
      return { result: items.map(function (i) { return i.path; }).join("\n") };
    }).catch(function (e) {
      if (!B.searchTree) return { error: "Search failed (" + e.message + "). Use list_files and read_file instead." };
      return B.searchTree(query).then(function (out) {
        if (out && out.result) out.result = "GitHub search did not work. Searched the files instead.\n" + out.result;
        return out;
      }).catch(function () {
        return { error: "Search failed (" + e.message + "). Use list_files and read_file instead." };
      });
    });
  }

  function runTool(name, args) {
    args = args || {};
    if (name === "list_files") return toolList(args.folder);
    if (name === "read_file") return toolRead(args.path);
    if (name === "search_files") return toolSearch(args.query);
    if (name === "start_branch" || name === "open_pull_request") {
      if (!B.branchTool) return Promise.resolve({ error: "The branch tools did not load. Reload the page." });
      return B.branchTool(name, args);
    }
    if (name === "write_file" || name === "delete_file" || name === "save_files") {
      if (!B.saveTool) return Promise.resolve({ error: "The save tools did not load. Reload the page." });
      return B.saveTool(name, args);
    }
    return Promise.resolve({ error: "Unknown tool: " + name });
  }

  function toolLine(name, args) {
    args = args || {};
    if (name === "list_files") return args.folder ? "Looking in " + args.folder : "Listing files";
    if (name === "read_file") return "Reading " + (args.path || "file");
    if (name === "search_files") return "Searching for " + (args.query || "text");
    if (name === "write_file") return "Saving " + (args.path || "file");
    if (name === "save_files") {
      var n = Array.isArray(args.files) ? args.files.length : 0;
      return "Saving " + n + (n === 1 ? " file" : " files");
    }
    if (name === "delete_file") return "Deleting " + (args.path || "file");
    if (name === "start_branch") return "Making a new branch " + (args.name || "");
    if (name === "open_pull_request") return "Opening a pull request: " + (args.title || "");
    return name;
  }

  B.tools = TOOLS;
  B.runTool = runTool;
  B.toolLine = toolLine;
})(window.AIOBuild);
