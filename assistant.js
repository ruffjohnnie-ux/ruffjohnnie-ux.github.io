// Chat logic for the Assistant page.
// It uses Google's free Gemini API with a key that Johnnie adds himself.
// The key and the chat stay in this browser only. Nothing is saved on the site.
(function () {
  var API_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
  var MODEL = "gemini-flash-latest";
  var KEY_STORE = "aio-assistant-key-v1";
  var CHAT_STORE = "aio-assistant-chat-v1";
  var MAX_MESSAGES = 16; // how many past messages go to the AI
  var SETUP_NOTE =
    "Your key stays on this device only. It is not saved on this site or in the repo. Google gives a free daily limit for this key.";
  var SYSTEM_PROMPT =
    "You are the helpful AI assistant on All In One, Johnnie Ruff's personal site. " +
    "Help with work tasks, writing, planning, ideas, and code. " +
    "Keep answers clear, friendly, and short. Use plain English. " +
    "Do not use markdown headings, bold, or tables. Use simple line breaks.";
  var WELCOME =
    "Hi Johnnie. I am your assistant on All In One. Ask me for help with work, ideas, writing, or code.";

  var setupPanel = document.getElementById("setup-panel");
  var chatPanel = document.getElementById("chat-panel");
  var keyForm = document.getElementById("key-form");
  var keyInput = document.getElementById("key-input");
  var keyMessage = document.getElementById("key-message");
  var keyRemove = document.getElementById("key-remove");
  var changeKey = document.getElementById("change-key");
  var log = document.getElementById("chat-log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var sendBtn = document.getElementById("send-btn");
  var clearBtn = document.getElementById("clear-chat");
  if (!setupPanel || !chatPanel || !keyForm || !keyInput || !log || !form || !input || !sendBtn) return;

  var messages = loadChat();
  var busy = false;

  // ---- Key (kept in this browser only) ----

  function getKey() {
    try {
      return (localStorage.getItem(KEY_STORE) || "").trim();
    } catch (e) {
      return "";
    }
  }

  function setKey(key) {
    try {
      localStorage.setItem(KEY_STORE, key);
    } catch (e) {}
  }

  function clearKey() {
    try {
      localStorage.removeItem(KEY_STORE);
    } catch (e) {}
  }

  // ---- Chat history (kept in this browser only) ----

  function loadChat() {
    try {
      var raw = localStorage.getItem(CHAT_STORE);
      var list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        return list.filter(function (m) {
          return (
            m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string"
          );
        });
      }
    } catch (e) {}
    return [];
  }

  function saveChat() {
    try {
      localStorage.setItem(CHAT_STORE, JSON.stringify(messages.slice(-40)));
    } catch (e) {}
  }

  // ---- Show and hide the two panels ----

  function showSetup(message) {
    chatPanel.hidden = true;
    setupPanel.hidden = false;
    if (keyMessage) keyMessage.textContent = message || SETUP_NOTE;
    if (keyRemove) keyRemove.hidden = !getKey();
  }

  function showChat() {
    setupPanel.hidden = true;
    chatPanel.hidden = false;
    render();
    autoGrow();
  }

  // ---- Chat drawing ----

  function bubble(role, text, extraClass) {
    var div = document.createElement("div");
    div.className =
      "msg " + (role === "user" ? "msg-user" : "msg-ai") + (extraClass ? " " + extraClass : "");
    div.textContent = text;
    return div;
  }

  function scrollDown() {
    log.scrollTop = log.scrollHeight;
  }

  function render() {
    log.textContent = "";
    if (messages.length === 0) {
      log.appendChild(bubble("assistant", WELCOME));
    } else {
      messages.forEach(function (m) {
        log.appendChild(bubble(m.role, m.content));
      });
    }
    scrollDown();
  }

  function autoGrow() {
    if (!input) return;
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }

  function setBusy(state) {
    busy = state;
    sendBtn.disabled = state;
    input.disabled = state;
  }

  // ---- Talking to the AI ----

  function request(list) {
    var key = getKey();
    if (!key) {
      var noKey = new Error("nokey");
      noKey.needKey = true;
      return Promise.reject(noKey);
    }

    var contents = list.slice(-MAX_MESSAGES).map(function (m) {
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      };
    });

    var url = API_BASE + MODEL + ":generateContent?key=" + encodeURIComponent(key);

    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 1200 },
      }),
    })
      .catch(function () {
        var e = new Error("network");
        e.userMessage =
          "I could not connect just now. Check your internet and try again. I put your message back in the box.";
        throw e;
      })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return null;
          })
          .then(function (data) {
            if (!res.ok || !data || data.error) {
              var e = new Error("api");
              var status = res.status;
              if (status === 400 || status === 401 || status === 403) {
                e.needKey = true;
                e.userMessage =
                  "That key did not work. Tap AI key to check it and save it again. I put your message back in the box.";
              } else if (status === 429) {
                e.userMessage =
                  "The free AI limit is reached for now. Please try again later. I put your message back in the box.";
              } else if (status >= 500) {
                e.userMessage =
                  "The AI service is busy right now. Please try again in a moment. I put your message back in the box.";
              } else {
                e.userMessage =
                  "I could not reach the AI just now. Please try again in a moment. I put your message back in the box.";
              }
              throw e;
            }

            var cand = data.candidates && data.candidates[0];
            var parts = (cand && cand.content && cand.content.parts) || [];
            var text = parts
              .map(function (p) {
                return p && typeof p.text === "string" ? p.text : "";
              })
              .join("")
              .trim();
            if (!text) {
              var empty = new Error("empty");
              empty.userMessage =
                "The AI did not give an answer. Try asking in a different way. I put your message back in the box.";
              throw empty;
            }
            return text;
          });
      });
  }

  function send(raw) {
    if (busy) return;
    var text = (raw || "").trim();
    if (!text) return;

    var msg = { role: "user", content: text.slice(0, 4000) };
    messages.push(msg);
    saveChat();
    render();
    input.value = "";
    autoGrow();
    setBusy(true);

    var pending = bubble("assistant", "Thinking...", "msg-pending");
    log.appendChild(pending);
    scrollDown();

    request(messages)
      .then(function (reply) {
        pending.remove();
        messages.push({ role: "assistant", content: reply });
        saveChat();
        render();
      })
      .catch(function (err) {
        pending.remove();
        // Give the message back so it can be sent again.
        var last = messages[messages.length - 1];
        if (last && last.role === "user" && last.content === msg.content) {
          messages.pop();
          saveChat();
          render();
          input.value = text;
          autoGrow();
        }
        if (err && err.needKey) {
          setBusy(false);
          showSetup(
            (err && err.userMessage) +
              " If you do not have a key yet, open Google AI Studio with step 1 above."
          );
          return;
        }
        log.appendChild(
          bubble(
            "assistant",
            (err && err.userMessage) ||
              "I could not reach the AI just now. Please try again in a moment.",
            "msg-error"
          )
        );
        scrollDown();
      })
      .then(function () {
        setBusy(false);
      });
  }

  // ---- Buttons ----

  keyForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var key = (keyInput.value || "").trim();
    if (!key) {
      if (keyMessage) keyMessage.textContent = "Paste your key first, then tap Save.";
      return;
    }
    setKey(key);
    keyInput.value = "";
    showChat();
  });

  if (keyRemove) {
    keyRemove.addEventListener("click", function () {
      clearKey();
      if (keyMessage) keyMessage.textContent = SETUP_NOTE;
      showSetup();
    });
  }

  if (changeKey) {
    changeKey.addEventListener("click", function () {
      if (busy) return;
      if (keyMessage) keyMessage.textContent = SETUP_NOTE;
      showSetup();
    });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    send(input.value);
  });

  input.addEventListener("input", autoGrow);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send(input.value);
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", function () {
      if (busy) return;
      messages = [];
      saveChat();
      input.value = "";
      autoGrow();
      render();
    });
  }

  // ---- Start ----

  if (getKey()) {
    showChat();
  } else {
    showSetup();
  }
})();
