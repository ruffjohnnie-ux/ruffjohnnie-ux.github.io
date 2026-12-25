// Shared site script: marks the current page in the menu and turns on offline use.
(function () {
  // Mark the menu link for the page you are on.
  var here = location.pathname.replace(/\/+$/, "");
  if (here === "") here = "/index.html";
  var links = document.querySelectorAll(".site-nav a");
  for (var i = 0; i < links.length; i++) {
    var link = links[i];
    if (link.hash) continue;
    var target = link.pathname.replace(/\/+$/, "");
    if (target === "/") target = "/index.html";
    if (target === here) {
      link.setAttribute("aria-current", "page");
    }
  }

  // Turn on the service worker so the site opens without internet.
  if (!("serviceWorker" in navigator)) return;
  var script = document.currentScript;
  if (!script || !script.src) return;
  var root = script.src.replace(/site\.js(\?.*)?$/, "");
  window.addEventListener("load", function () {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register(root + "sw.js", { scope: root }).catch(function () {});
    // A new offline copy is ready. Show a reload button so the page uses it.
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController) { hadController = true; return; }
      if (document.getElementById("update-bar")) return;
      var bar = document.createElement("div");
      bar.id = "update-bar";
      bar.className = "update-bar";
      bar.setAttribute("role", "status");
      var text = document.createElement("span");
      text.textContent = "A new version is ready.";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "clear-btn";
      btn.textContent = "Reload to update";
      btn.addEventListener("click", function () { location.reload(); });
      bar.appendChild(text);
      bar.appendChild(btn);
      document.body.appendChild(bar);
    });
  });
})();
