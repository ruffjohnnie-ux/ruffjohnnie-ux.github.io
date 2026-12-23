// Private notes. They stay in this browser only.
(function () {
  var STORE = "aio-notes-v1";
  var box = document.getElementById("notes-box");
  var status = document.getElementById("notes-status");
  var clearBtn = document.getElementById("notes-clear");
  if (!box || !status || !clearBtn) return;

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
})();
