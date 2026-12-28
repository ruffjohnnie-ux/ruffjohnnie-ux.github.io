// Private notes. They stay in this browser only.
(function () {
  var STORE = "aio-notes-v1";
  var box = document.getElementById("notes-box");
  var status = document.getElementById("notes-status");
  var clearBtn = document.getElementById("notes-clear");
  var downloadBtn = document.getElementById("notes-download");
  var importBtn = document.getElementById("notes-import-btn");
  var importInput = document.getElementById("notes-import");
  if (!box || !status || !clearBtn) return;

  var findInput = document.getElementById("notes-find");
  var findNext = document.getElementById("notes-find-next");
  var findStatus = document.getElementById("notes-find-status");
  var findPos = 0;

  var timer = null;

  function save() {
    try {
      localStorage.setItem(STORE, box.value);
      var now = new Date();
      var hh = String(now.getHours()).padStart(2, "0");
      var mm = String(now.getMinutes()).padStart(2, "0");
      status.textContent = "Saved on this device at " + hh + ":" + mm + ".";
    } catch (e) {
      status.textContent = "Could not save. Your browser may be blocking storage.";
    }
  }

  try {
    box.value = localStorage.getItem(STORE) || "";
  } catch (e) {
    status.textContent = "Could not load saved notes. Your browser may be blocking storage.";
  }

  box.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  });

  clearBtn.addEventListener("click", function () {
    if (!box.value) return;
    if (!window.confirm("Clear all notes? This cannot be undone.")) return;
    box.value = "";
    clearTimeout(timer);
    try {
      localStorage.removeItem(STORE);
      status.textContent = "Notes cleared.";
    } catch (e) {
      status.textContent = "Could not clear. Your browser may be blocking storage.";
    }
    box.focus();
  });

  if (downloadBtn) downloadBtn.addEventListener("click", function () {
    if (!box.value) {
      status.textContent = "There are no notes to download.";
      return;
    }
    var blob = new Blob([box.value], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "all-in-one-notes.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    status.textContent = "Notes downloaded.";
  });

  if (importBtn && importInput) {
    importBtn.addEventListener("click", function () {
      importInput.click();
    });
    importInput.addEventListener("change", function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      if (file.size > 2000000) {
        status.textContent = "That file is too big. Pick a text file under 2 MB.";
        importInput.value = "";
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || "");
        if (box.value && !window.confirm("Replace your current notes with the text from this file?")) {
          importInput.value = "";
          return;
        }
        box.value = text;
        clearTimeout(timer);
        save();
        status.textContent = "Notes loaded from " + file.name + ".";
        importInput.value = "";
      };
      reader.onerror = function () {
        status.textContent = "Could not read that file.";
        importInput.value = "";
      };
      reader.readAsText(file);
    });
  }

  // ---- Find in notes ----
  // It scrolls the notes box to the match. It does not change the text.

  function scrollToPos(pos) {
    var lineIdx = box.value.slice(0, pos).split("\n").length - 1;
    var lh = parseFloat(window.getComputedStyle(box).lineHeight) || 24;
    box.scrollTop = Math.max(0, lineIdx * lh - box.clientHeight / 3);
  }

  function findJump(next) {
    if (!findInput || !findStatus) return;
    var raw = findInput.value.trim();
    if (!raw) { findStatus.textContent = ""; findPos = 0; return; }
    var q = raw.toLowerCase();
    var text = box.value.toLowerCase();
    var starts = [];
    var at = text.indexOf(q);
    while (at !== -1) { starts.push(at); at = text.indexOf(q, at + q.length); }
    if (!starts.length) { findStatus.textContent = "No match for \"" + raw + "\"."; return; }
    var cur = 0;
    if (next) {
      for (var i = 0; i < starts.length; i++) {
        if (starts[i] >= findPos) { cur = i; break; }
      }
    }
    findPos = starts[cur] + 1;
    scrollToPos(starts[cur]);
    var line = box.value.slice(0, starts[cur]).split("\n").length;
    findStatus.textContent = "Match " + (cur + 1) + " of " + starts.length + " on line " + line + ".";
  }

  if (findInput) {
    findInput.addEventListener("input", function () { findPos = 0; findJump(false); });
    findInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); findJump(true); }
    });
  }
  if (findNext) findNext.addEventListener("click", function () { findJump(true); });
})();
