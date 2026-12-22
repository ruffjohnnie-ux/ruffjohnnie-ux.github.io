// Contact settings for the Contact page.

// Put Johnnie's Facebook profile link here, between the quotes.
// Example: window.FACEBOOK_URL = "https://www.facebook.com/your.profile";
// Leave it empty and the Facebook button stays greyed out.
window.FACEBOOK_URL = "";

// This part turns the Facebook button on when FACEBOOK_URL is set.
(function () {
  var btn = document.getElementById("facebook-btn");
  if (!btn) return;

  var url = (window.FACEBOOK_URL || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) return;

  btn.href = url;
  btn.target = "_blank";
  btn.rel = "noopener noreferrer";
  btn.classList.remove("is-disabled");
  btn.removeAttribute("aria-disabled");

  var value = document.getElementById("facebook-value");
  if (value) value.textContent = "Send a message on Facebook";

  var note = document.getElementById("facebook-note");
  if (note) note.hidden = true;
})();
