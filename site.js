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
    navigator.serviceWorker.register(root + "sw.js", { scope: root }).catch(function () {});
  });
})();
