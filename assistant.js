// Chat logic for the Assistant page.
// It calls a free, keyless AI service (Pollinations) straight from the browser.
// No API key is stored on this site. Chat history stays in this browser only.
(function () {
  var API_URL = "https://text.pollinations.ai/openai";
  var MODEL = "openai-fast";
  var STORAGE_KEY = "aio-assistant-chat-v1";
  var MAX_MESSAGES = 16; // how many past messages go to the AI
  var SYSTEM_PROMPT =
    "You are the helpful AI assistant on All In One, Johnnie Ruff's personal site. " +
    "Help with work tasks, writing, planning, ideas, and code. " +
    "Keep answers clear, friendly, and short. Use plain English. " +
    "Do not use markdown headings, bold, or tables. Use simple line breaks.";
  var WELCOME =
    "Hi Johnnie. I am your assistant on All In One. Ask me for help with work, ideas, writing, or code.";

  var log = document.getElementById("chat-log");
  var form = document.getElementById("chat-form");
  var input = document.getElementById("chat-input");
  var sendBtn = document.getElementById("send-btn");
  var clearBtn = document.getElementById("clear-chat");
  if (!log || !form || !input || !sendBtn) return;

  var messages = load();
  var busy = false;

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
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

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch (e) {}
  }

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
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 140) + "px";
  }

  function setBusy(state) {
    busy = state;
    sendBtn.disabled = state;
    input.disabled = state;
  }

  function retryText(data) {
    var msg = (data && data.error && data.error.message) || "";
    var m = msg.match(/retry after\s+(\d+)\s*s/i);
    return m ? parseInt(m[1], 10) : 45;
  }

  function friendlyError(status, data) {
    var msg = (data && data.error && data.error.message) || "";
    if (status === 402 || status === 429 || /limit/i.test(msg)) {
      return (
        "The free AI needs a short rest. Please try again in about " +
        retryText(data) +
        " seconds. I put your message back in the box."
      );
    }
    return "I could not reach the AI just now. Please try again in a moment. I put your message back in the box.";
  }

  function request(list) {
    var outgoing = [{ role: "system", content: SYSTEM_PROMPT }].concat(
      list.slice(-MAX_MESSAGES).map(function (m) {
        return { role: m.role, content: m.content };
      })
    );

    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, messages: outgoing }),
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
              e.userMessage = friendlyError(res.status, data);
              throw e;
            }
            var choice = data.choices && data.choices[0];
            var content = choice && choice.message && choice.message.content;
            return (content || "").trim();
          });
      });
  }

  function send(raw) {
    if (busy) return;
    var text = (raw || "").trim();
    if (!text) return;

    var msg = { role: "user", content: text.slice(0, 4000) };
    messages.push(msg);
    save();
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
        if (!reply) throw new Error("empty");
        messages.push({ role: "assistant", content: reply });
        save();
        render();
      })
      .catch(function (err) {
        pending.remove();
        // Give the message back so it can be sent again.
        var last = messages[messages.length - 1];
        if (last && last.role === "user" && last.content === msg.content) {
          messages.pop();
          save();
          render();
          input.value = text;
          autoGrow();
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
      save();
      input.value = "";
      autoGrow();
      render();
    });
  }

  render();
  autoGrow();
})();
