// Tools page: filter the links, and move the links you open most to the top.
(function () {
  var list = document.querySelector(".tool-list");
  if (!list) return;
  var KEY = "aio-tool-use-v1";
  var state = { clicks: {}, last: "" };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var o = JSON.parse(raw);
      if (o && typeof o === "object") {
        state.clicks = (o.clicks && typeof o.clicks === "object") ? o.clicks : {};
        state.last = String(o.last || "");
      }
    }
  } catch (e) {}

  var items = Array.prototype.slice.call(list.children);

  function hrefOf(item) {
    var a = item.querySelector("a");
    return a ? (a.getAttribute("href") || "") : "";
  }

  function score(item) {
    return state.clicks[hrefOf(item)] || 0;
  }

  function sortList() {
    items.sort(function (a, b) {
      var la = (state.last && hrefOf(a) === state.last) ? 1 : 0;
      var lb = (state.last && hrefOf(b) === state.last) ? 1 : 0;
      if (la !== lb) return lb - la;
      return score(b) - score(a);
    });
    items.forEach(function (it) { list.appendChild(it); });
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  sortList();

  list.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (!href) return;
    state.clicks[href] = (state.clicks[href] || 0) + 1;
    state.last = href;
    save();
  });

  var box = document.getElementById("tools-filter");
  var empty = document.getElementById("tools-empty");
  if (box) {
    box.addEventListener("input", function () {
      var q = box.value.trim().toLowerCase();
      var shown = 0;
      items.forEach(function (it) {
        var ok = !q || it.textContent.toLowerCase().indexOf(q) !== -1;
        it.hidden = !ok;
        if (ok) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    });
  }
})();
