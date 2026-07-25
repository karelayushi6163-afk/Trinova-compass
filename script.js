// Trinova Compass — chat client
// Talks only to our own backend (/api/chat). No API keys ever touch this file.

const chatLog = document.getElementById("chatLog");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const starterRow = document.getElementById("starterRow");

/** @type {{role: "user"|"assistant", content: string}[]} */
const history = [];

// ---- helpers -------------------------------------------------------------

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// Minimal, safe markdown-ish rendering: paragraphs + bullet/numbered lists.
// Everything is escaped first, so this cannot inject HTML.
function renderContent(raw) {
  const escaped = escapeHtml(raw);
  const lines = escaped.split("\n");
  let html = "";
  let inList = false;
  let listTag = "ul";

  const closeList = () => {
    if (inList) { html += `</${listTag}>`; inList = false; }
  };

  for (const line of lines) {
    const bulletMatch = line.match(/^\s*[-*]\s+(.*)/);
    const numberMatch = line.match(/^\s*\d+[.)]\s+(.*)/);

    if (bulletMatch) {
      if (!inList || listTag !== "ul") { closeList(); html += "<ul>"; inList = true; listTag = "ul"; }
      html += `<li>${bulletMatch[1]}</li>`;
    } else if (numberMatch) {
      if (!inList || listTag !== "ol") { closeList(); html += "<ol>"; inList = true; listTag = "ol"; }
      html += `<li>${numberMatch[1]}</li>`;
    } else if (line.trim() === "") {
      closeList();
    } else {
      closeList();
      html += `<p>${line}</p>`;
    }
  }
  closeList();
  return html || "<p></p>";
}

function addMessage(role, content) {
  const wrap = document.createElement("div");
  wrap.className = `msg msg-${role}`;

  const label = document.createElement("div");
  label.className = "msg-label";
  label.textContent = role === "user" ? "YOU" : "COMPASS";

  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  bubble.innerHTML = renderContent(content);

  wrap.appendChild(label);
  wrap.appendChild(bubble);
  chatLog.appendChild(wrap);
  chatLog.scrollTop = chatLog.scrollHeight;
  return bubble;
}

function autoResize() {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 140) + "px";
}

// ---- core send/stream logic ----------------------------------------------

async function sendMessage(text) {
  if (!text.trim()) return;

  starterRow?.remove();

  history.push({ role: "user", content: text });
  addMessage("user", text);

  chatInput.value = "";
  autoResize();
  sendBtn.disabled = true;

  const assistantBubble = addMessage("assistant", "");
  assistantBubble.classList.add("cursor-blink");
  let assistantText = "";

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: history }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Server returned ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // Server sends "data: {...}\n\n" chunks (SSE-style)
      const parts = buffer.split("\n\n");
      buffer = parts.pop(); // last part may be incomplete

      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith("data:")) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;

        let payload;
        try {
          payload = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        if (payload.error) {
          throw new Error(payload.error);
        }
        if (payload.delta) {
          assistantText += payload.delta;
          assistantBubble.innerHTML = renderContent(assistantText);
          chatLog.scrollTop = chatLog.scrollHeight;
        }
        if (payload.done) {
          assistantBubble.classList.remove("cursor-blink");
        }
      }
    }

    history.push({ role: "assistant", content: assistantText });
  } catch (err) {
    assistantBubble.classList.remove("cursor-blink");
    const wrap = assistantBubble.closest(".msg");
    wrap.classList.add("error-msg");
    assistantBubble.innerHTML = `<p>Something went wrong reaching Compass: ${escapeHtml(err.message)}. Please try again.</p>`;
  } finally {
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

// ---- event wiring ----------------------------------------------------------

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage(chatInput.value);
});

chatInput.addEventListener("input", autoResize);

chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    chatForm.requestSubmit();
  }
});

starterRow?.addEventListener("click", (e) => {
  const btn = e.target.closest(".chip");
  if (!btn) return;
  sendMessage(btn.dataset.prompt);
});
