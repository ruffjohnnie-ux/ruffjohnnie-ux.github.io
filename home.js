// Builds the Projects list on the home page from the shared list in projects.js.
(function () {
  var list = document.getElementById("project-list");
  var projects = window.PROJECTS || [];
  if (!list) return;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  list.textContent = "";

  if (projects.length === 0) {
    list.appendChild(el("li", "empty", "No projects yet. Check back soon."));
    return;
  }

  projects.forEach(function (project) {
    var item = el("li", "project-item");
    var link = el("a", "card");
    link.href = project.page;

    link.appendChild(el("span", "card-title", project.title));
    link.appendChild(el("span", "card-line", project.line));

    var more = el("span", "card-more", "Open project ");
    var arrow = el("span", null, "\u2192");
    arrow.setAttribute("aria-hidden", "true");
    more.appendChild(arrow);
    link.appendChild(more);

    item.appendChild(link);
    list.appendChild(item);
  });
})();

// Offer "Add to Home screen" on touch phones, until it is hidden or installed.
(function () {
  var hint = document.getElementById("install-hint");
  if (!hint) return;
  var HIDE = "aio-install-hint-v1";
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  var touch = (navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window;
  var hidden = false;
  try { hidden = localStorage.getItem(HIDE) === "1"; } catch (e) {}
  if (standalone || hidden || !touch) return;
  hint.hidden = false;
  var btn = document.getElementById("install-btn");
  var hide = document.getElementById("install-hide");
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    if (!btn) return;
    btn.hidden = false;
    btn.addEventListener("click", function () {
      if (e.prompt) e.prompt();
      hint.hidden = true;
    });
  });
  window.addEventListener("appinstalled", function () { hint.hidden = true; });
  if (hide) {
    hide.addEventListener("click", function () {
      hint.hidden = true;
      try { localStorage.setItem(HIDE, "1"); } catch (e) {}
    });
  }
})();
