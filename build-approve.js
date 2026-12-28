// Approve card and line-by-line change view for the Build page.
window.AIOBuild = window.AIOBuild || {};
(function (B) {

  // ---- Lines changed, for the approve card ----

  function splitLines(text) {
    return String(text == null ? "" : text).replace(/\r\n/g, "\n").split("\n");
  }

  function diffLines(oldText, newText) {
    var a = oldText == null ? [] : splitLines(oldText);
    var b = splitLines(newText);
    var n = a.length, m = b.length;
    if (n > 700 || m > 700) return null;
    var dp = [], i, j;
    for (i = 0; i <= n; i++) dp.push(new Uint16Array(m + 1));
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var rows = [], adds = 0, dels = 0;
    i = 0; j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ t: "-", s: a[i] }); dels++; i++; }
      else { rows.push({ t: "+", s: b[j] }); adds++; j++; }
    }
    while (i < n) { rows.push({ t: "-", s: a[i] }); dels++; i++; }
    while (j < m) { rows.push({ t: "+", s: b[j] }); adds++; j++; }
    return { rows: rows, adds: adds, dels: dels };
  }

  // ---- Preview an HTML page before saving it ----

  function siteBase() {
    var r = B.repoInfo ? B.repoInfo() : { owner: "", repo: "" };
    if (!r.owner || !r.repo) return "";
    if (r.repo.toLowerCase() === (r.owner + ".github.io").toLowerCase()) return "https://" + r.owner + ".github.io/";
    return "https://" + r.owner + ".github.io/" + r.repo + "/";
  }

  // Put new CSS and JS files from the same change into the preview page,
  // so a style or script change shows up in the preview.
  function dirOf(path) {
    var p = String(path || "").split("/");
    p.pop();
    return p;
  }

  function resolvePath(fromPath, ref) {
    if (/^[a-z]+:|^\/\//i.test(ref)) return "";
    ref = String(ref || "").split("#")[0].split("?")[0];
    if (!ref) return "";
    var parts = ref.charAt(0) === "/" ? [] : dirOf(fromPath);
    ref.split("/").forEach(function (seg) {
      if (!seg || seg === ".") return;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    });
    return parts.join("/");
  }

  function inlineAssets(html, path, files) {
    var assets = {};
    (files || []).forEach(function (f) {
      if (f && f.path && typeof f.content === "string") assets[f.path] = f.content;
    });
    html = html.replace(/<link\b[^>]*>/gi, function (tag) {
      if (!/rel\s*=\s*["']?stylesheet/i.test(tag)) return tag;
      var m = tag.match(/href\s*=\s*["']([^"']+)["']/i);
      if (!m) return tag;
      var key = resolvePath(path, m[1]);
      if (!key || typeof assets[key] !== "string") return tag;
      return "<style>\n" + assets[key].replace(/<\/style/gi, "<\\/style") + "\n</style>";
    });
    html = html.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi, function (tag, src) {
      var key = resolvePath(path, src);
      if (!key || typeof assets[key] !== "string") return tag;
      return "<script>\n" + assets[key].replace(/<\/script/gi, "<\\/script") + "\n</script>";
    });
    return html;
  }

  function previewHtml(path, content, files) {
    var base = siteBase();
    var html = inlineAssets(String(content || ""), path, files);
    var tag = base ? '<base href="' + base + '">' : "";
    if (tag) {
      if (/<head[^>]*>/i.test(html)) html = html.replace(/<head[^>]*>/i, function (m) { return m + tag; });
      else html = tag + html;
    }
    var url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    var win = window.open(url, "_blank");
    if (!win) window.location.href = url;
    setTimeout(function () { URL.revokeObjectURL(url); }, 300000);
  }

  function addPreviewButton(card, path, newText, files) {
    if (!/\.html?$/i.test(path)) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "clear-btn approve-preview-btn";
    btn.textContent = "Preview in new tab";
    btn.addEventListener("click", function () { previewHtml(path, newText, files); });
    card.appendChild(btn);
  }

  function addDiffBlock(card, path, oldText, newText, files) {
    var box = document.createElement("div");
    box.className = "approve-diff";
    var d = diffLines(oldText, newText);
    if (!d) {
      box.textContent = "This file is long. Open it on GitHub to check the change.";
    } else if (!d.rows.length) {
      box.textContent = "No text change in " + path + ".";
    } else {
      var head = document.createElement("p");
      head.className = "approve-diff-head";
      head.textContent = "-" + d.dels + " removed, +" + d.adds + " added";
      box.appendChild(head);
      var limit = 60;
      d.rows.slice(0, limit).forEach(function (r) {
        var line = document.createElement("div");
        line.className = "diff-line " + (r.t === "+" ? "diff-add" : "diff-del");
        line.textContent = r.t + " " + r.s;
        box.appendChild(line);
      });
      if (d.rows.length > limit) {
        var more = document.createElement("div");
        more.className = "diff-more";
        more.textContent = "... and " + (d.rows.length - limit) + " more changed lines.";
        box.appendChild(more);
      }
    }
    card.appendChild(box);
    addPreviewButton(card, path, newText, files);

    var det = document.createElement("details");
    det.className = "approve-full";
    var sum = document.createElement("summary");
    sum.textContent = "Show the full new file";
    det.appendChild(sum);
    var pre = document.createElement("pre");
    pre.className = "approve-preview";
    pre.textContent = newText.length > 4000 ? newText.slice(0, 4000) + "\n..." : newText;
    det.appendChild(pre);
    card.appendChild(det);
  }

  // ---- Ask before saving (when the box is ticked) ----

  function withApproval(kind, path, message, content, more) {
    if (!B.settings.askFirst) return Promise.resolve(true);
    return new Promise(function (resolve) {
      showApproval(kind, path, message, content, more, resolve);
    });
  }

  function showApproval(kind, path, message, content, more, resolve) {
    var card = document.createElement("div");
    card.className = "approve-card";
    var title = document.createElement("p");
    title.className = "approve-title";
    title.textContent = kind === "delete" ? "Delete this file?" : "Save this change?";
    card.appendChild(title);
    var info = document.createElement("p");
    info.className = "approve-path";
    info.textContent = path + " \u2014 " + message;
    card.appendChild(info);
    if (kind === "write") {
      if (more && more.files) {
        var totalAdd = 0, totalDel = 0, longFiles = 0;
        more.files.forEach(function (f) {
          var d = diffLines(f.old, f.content);
          if (!d) longFiles++;
          else { totalAdd += d.adds; totalDel += d.dels; }
        });
        var sum = document.createElement("p");
        sum.className = "approve-summary";
        sum.textContent = more.files.length + (more.files.length === 1 ? " file: " : " files: ") +
          "+" + totalAdd + " added, -" + totalDel + " removed" +
          (longFiles ? " (" + longFiles + (longFiles === 1 ? " long file" : " long files") + " not counted)" : "") + ".";
        card.appendChild(sum);
        more.files.forEach(function (f) {
          var sub = document.createElement("p");
          sub.className = "approve-file";
          sub.textContent = f.path;
          card.appendChild(sub);
          addDiffBlock(card, f.path, f.old, f.content, more.files);
        });
      } else {
        addDiffBlock(card, path, more == null ? null : more, content);
      }
    }
    var row = document.createElement("div");
    row.className = "approve-actions";
    var save = document.createElement("button");
    save.type = "button";
    save.className = "btn-primary";
    save.textContent = kind === "delete" ? "Delete on GitHub" : "Save to GitHub";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "clear-btn";
    cancel.textContent = "Cancel";
    row.appendChild(save);
    row.appendChild(cancel);
    card.appendChild(row);
    var stateLine = document.createElement("p");
    stateLine.className = "notes-status";
    card.appendChild(stateLine);
    if (B.addCard) B.addCard(card);
    else document.getElementById("chat-log").appendChild(card);

    function finish(ok) {
      save.disabled = true;
      cancel.disabled = true;
      stateLine.textContent = ok ? "Saving to GitHub..." : "Cancelled. Nothing was saved.";
      resolve(ok);
    }
    save.addEventListener("click", function () { finish(true); });
    cancel.addEventListener("click", function () { finish(false); });
  }

  B.ask = withApproval;
})(window.AIOBuild);
