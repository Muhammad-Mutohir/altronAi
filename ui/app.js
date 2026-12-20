// ULTRON front-end. Talks to Python through window.pywebview.api
const $ = (id) => document.getElementById(id);
const log = $("log"), input = $("input");
let api = null, state = null, current = null, currentRaw = "", recording = false, busy = false;
let files = [], listening = false;

// ---------------------------------------------------------------- helpers
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function md(raw) {
  // tiny, safe markdown: code blocks, inline code, bold, line breaks
  const parts = raw.split(/```/);
  return parts.map((p, i) => {
    if (i % 2 === 1) {
      const nl = p.indexOf("\n");
      const code = nl >= 0 ? p.slice(nl + 1) : p;
      return `<pre><code>${esc(code.replace(/\n$/, ""))}</code></pre>`;
    }
    return esc(p)
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
      .replace(/\n/g, "<br>");
  }).join("");
}
function scroll() { log.scrollTop = log.scrollHeight; }
function add(cls, who, html) {
  const d = document.createElement("div");
  d.className = "msg " + cls;
  d.innerHTML = (who ? `<div class="who">${who}</div>` : "") + `<div class="body">${html}</div>`;
  log.appendChild(d); scroll();
  return d;
}
function setState(text) { $("state").textContent = text; }
function refreshState() {
  const b = document.body;
  if (b.classList.contains("listening")) setState("LISTENING");
  else if (b.classList.contains("thinking")) setState("PROCESSING");
  else if (b.classList.contains("speaking")) setState("SPEAKING");
  else setState(busy ? "EXECUTING" : "ONLINE");
}
function setBusy(on) {
  busy = on; $("btnSend").disabled = on; refreshState();
}

// ---------------------------------------------------------------- called from Python
window.ultron = {
  setThinking(on) { document.body.classList.toggle("thinking", on); refreshState(); },
  setSpeaking(on) { document.body.classList.toggle("speaking", on); refreshState(); },
  beginReply() {
    if (current) current.querySelector(".body").classList.remove("cursor");
    current = add("ultron", "ULTRON", ""); currentRaw = "";
    current.querySelector(".body").classList.add("cursor");
  },
  delta(t) {
    if (!current) this.beginReply();
    currentRaw += t;
    current.querySelector(".body").innerHTML = md(currentRaw);
    scroll();
  },
  endReply() {
    document.body.classList.remove("controlling");
    if (current) current.querySelector(".body").classList.remove("cursor");
    current = null; setBusy(false);
  },
  toolLine(label, detail) {
    if (CONTROL_LABELS.includes(label)) {  // red frame while Ultron drives the mouse/keyboard
      document.body.classList.add("controlling");
      clearTimeout(ctlTimer); ctlTimer = setTimeout(() => document.body.classList.remove("controlling"), 4000);
    }
    if (current) { current.querySelector(".body").classList.remove("cursor"); current = null; }
    const d = document.createElement("div");
    d.className = "toolline";
    d.innerHTML = `<b>▸</b> ${esc(label)}${detail ? " · " + esc(detail) : ""}`;
    log.appendChild(d); scroll();
  },
  notice(t) { add("sys", "SYSTEM", esc(t)); },
  error(t) { add("err", "ERROR", esc(t)); },
  status(t) { $("status").textContent = t || ""; },
  earsReady() { $("status").textContent = ""; },
  listenOn() { setListenUI(true); },
  listenState(st) {
    const b = $("listenBtn");
    b.classList.toggle("hearing", st === "hearing" || st === "thinking");
    if (st === "thinking") ultron.status("…");
    else if ($("status").textContent === "…") ultron.status("");
  },
  wake() {
    document.body.classList.add("awake");
    ultron.status(state.settings.language === "ru" ? "Слушаю… скажи команду" : "Listening… say your command");
    setTimeout(() => { document.body.classList.remove("awake"); ultron.status(""); }, 9000);
  },
  heard(text) {
    document.body.classList.remove("awake"); ultron.status("");
    if (busy) { ultron.status("Ultron is busy — say it again in a moment."); return; }
    send(text);
  },
  reminder(text) { add("remind", "⏰ REMINDER", esc(text)); },
  phoneMsg(text, names) {
    add("user", "📱 YOU (PHONE)", esc(text) + (names && names.length ? "<br><small>📎 " + names.map(esc).join(", ") + "</small>" : ""));
    document.body.classList.add("thinking"); refreshState();
  },
  addFiles(paths) { for (const p of paths) if (!files.includes(p)) files.push(p); renderChips(); },
  askConfirm(id, tool, action) {
    if (current) { current.querySelector(".body").classList.remove("cursor"); current = null; }
    const d = document.createElement("div");
    d.className = "confirm";
    d.innerHTML = `<div class="head">⚠ APPROVAL NEEDED · ${esc(tool)}</div><pre>${esc(action)}</pre>
      <div class="btns"><button class="allow">✔ ALLOW</button><button class="deny">✖ DENY</button></div>`;
    const finish = (ok) => {
      d.classList.add("done");
      d.querySelector(".btns").innerHTML =
        `<span class="result" style="color:${ok ? "var(--ok)" : "#ff9b9b"}">${ok ? "ALLOWED" : "DENIED"}</span>`;
      api.answer_confirm(id, ok);
    };
    d.querySelector(".allow").onclick = () => finish(true);
    d.querySelector(".deny").onclick = () => finish(false);
    log.appendChild(d); scroll();
  },
};

// ---------------------------------------------------------------- sending
async function send(text) {
  text = (text ?? input.value).trim();
  if ((!text && !files.length) || busy) return;
  if (!state.has_key) {
    ultron.error({ gemini: "No Gemini key yet. Open SETTINGS and paste your free Gemini API key first.",
                   openrouter: "No OpenRouter key yet. Open SETTINGS and paste your free OpenRouter key first." }[state.settings.provider]
      || "No Anthropic key yet. Open SETTINGS and paste your Anthropic API key first.");
    openSettings(); return;
  }
  input.value = ""; autosize();
  const sent = files; files = []; renderChips();
  const list = sent.length ? `<div class="files">📎 ${sent.map((f) => esc(f.split(/[\\/]/).pop())).join(", ")}</div>` : "";
  add("user", "YOU", esc(text || "(files)") + list);
  setBusy(true);
  const ok = await api.send(text, sent);
  if (!ok) setBusy(false);
}
function renderChips() {
  const c = $("chips"); c.innerHTML = "";
  files.forEach((f, i) => {
    const d = document.createElement("div"); d.className = "chip";
    d.innerHTML = `📄 ${esc(f.split(/[\\/]/).pop())} <b title="remove">✕</b>`;
    d.querySelector("b").onclick = () => { files.splice(i, 1); renderChips(); };
    c.appendChild(d);
  });
}
$("btnAttach").onclick = async () => { const p = await api.pick_files(); if (p && p.length) ultron.addFiles(p); };
let dragDepth = 0;
document.addEventListener("dragenter", (e) => { e.preventDefault(); dragDepth++; $("dropzone").classList.remove("hidden"); });
document.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("dropzone").classList.add("hidden"); } });
document.addEventListener("dragover", (e) => e.preventDefault());
document.addEventListener("drop", (e) => { e.preventDefault(); dragDepth = 0; $("dropzone").classList.add("hidden"); });

function setListenUI(on) {
  listening = on;
  $("listenBtn").classList.toggle("on", on);
  $("listenLabel").textContent = on ? "ALWAYS LISTEN: ON" : "ALWAYS LISTEN: OFF";
}
$("listenBtn").onclick = async () => {
  const r = await api.set_listening(!listening);
  if (!r.ok) { ultron.error(r.error); setListenUI(false); return; }
  setListenUI(!listening);
};
function autosize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; }

input.addEventListener("input", autosize);
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
});
$("btnSend").onclick = () => send();
$("btnStop").onclick = async () => {
  await api.stop();
  if (current) current.querySelector(".body").classList.remove("cursor");
  current = null;
  document.querySelectorAll(".confirm:not(.done)").forEach((c) => {
    c.classList.add("done"); c.querySelector(".btns").innerHTML = '<span class="result">CANCELLED</span>';
  });
  document.body.classList.remove("thinking", "speaking");
  setBusy(false);
};
$("btnNew").onclick = async () => {
  await api.new_chat();
  log.innerHTML = ""; current = null; setBusy(false);
  add("sys", "SYSTEM", "Memory cleared. New conversation.");
};
$("btnProjects").onclick = () => api.open_projects_folder();

// ---------------------------------------------------------------- Ultron Link (phone) + hologram
const CONTROL_LABELS = ["Clicking", "Typing", "Key", "Scrolling", "Dragging", "Holding key", "Mouse", "Game combo"];
let ctlTimer = 0, linkTimer = 0;
async function fillLink() {
  const i = await api.link_info();
  if (!i) return;
  $("linkQr").src = i.qr; $("linkUrl").textContent = i.url;
  $("linkPhones").textContent = i.phones ? `● ${i.phones} PHONE LINKED` : "NO PHONE YET";
  $("linkPhones").classList.toggle("on", i.phones > 0);
  $("linkAssets").textContent = i.error ? "⚠ " + i.error
    : { ready: "HAND TRACKING READY", downloading: "DOWNLOADING HAND TRACKING…", unknown: "PREPARING…", failed: "DOWNLOAD FAILED" }[i.assets] || "";
}
$("btnLink").onclick = async () => { $("link").classList.remove("hidden"); await fillLink(); clearInterval(linkTimer); linkTimer = setInterval(fillLink, 2000); };
$("linkClose").onclick = () => { $("link").classList.add("hidden"); clearInterval(linkTimer); };
$("linkNew").onclick = async () => { await api.link_new_code(); fillLink(); };
$("linkHolo").onclick = () => { $("linkClose").onclick(); ultronHolo.show(); };
$("btnHolo").onclick = async () => { await api.link_info(); ultronHolo.show(); };
$("btnLab").onclick = async () => { if (api && api.link_info) api.link_info(); ultronLab.show(); };
window.ultronAsk = (q) => { input.value = q; send(); };
$("holoClose").onclick = () => ultronHolo.hide();
$("holoAdd").onclick = () => ultronHolo.add();
$("holoReset").onclick = () => ultronHolo.reset();
ultron.linkPhones = (n) => { if (!$("link").classList.contains("hidden")) fillLink(); };

// ---------------------------------------------------------------- microphone (push to talk)
async function micDown() {
  if (recording || busy) return;
  const r = await api.mic_start();
  if (!r.ok) { ultron.error(r.error); return; }
  recording = true;
  $("mic").classList.add("rec"); $("micLabel").textContent = "LISTENING... RELEASE TO SEND";
  document.body.classList.add("listening"); refreshState();
}
async function micUp() {
  if (!recording) return;
  recording = false;
  $("mic").classList.remove("rec"); $("mic").disabled = true;
  $("micLabel").textContent = "TRANSCRIBING...";
  document.body.classList.remove("listening"); refreshState();
  const r = await api.mic_stop();
  $("mic").disabled = false; $("micLabel").textContent = "HOLD TO SPEAK";
  if (!r.ok) { ultron.error(r.error); return; }
  if (!r.text) { ultron.status("I heard nothing. Hold the button while you speak."); setTimeout(() => ultron.status(""), 3000); return; }
  send(r.text);
}
const mic = $("mic");
mic.addEventListener("mousedown", micDown);
mic.addEventListener("mouseup", micUp);
mic.addEventListener("mouseleave", micUp);
document.addEventListener("keydown", (e) => { if (e.key === "F2" && !e.repeat) { e.preventDefault(); micDown(); } });
document.addEventListener("keyup", (e) => { if (e.key === "F2") { e.preventDefault(); micUp(); } });

// ---------------------------------------------------------------- settings
function fillSettings() {
  const s = state.settings;
  const v = $("voice"); v.innerHTML = "";
  for (const [id, name] of Object.entries(state.voices)) {
    const o = document.createElement("option"); o.value = id; o.textContent = name; v.appendChild(o);
  }
  v.value = s.voice;
  $("robot").value = s.robot; $("robotVal").textContent = Math.round(s.robot * 100) + "%";
  $("depth").value = s.depth ?? 22; $("depthVal").textContent = "-" + (s.depth ?? 22) + " Hz";
  $("speak").value = s.speak ? "1" : "0";
  $("voiceEngine").value = s.voice_engine || "offline";
  $("language").value = s.language ?? "en";
  $("effort").value = s.effort;
  $("confirmMode").value = s.confirm || "always";
  $("apiKey").value = ""; $("geminiKey").value = ""; $("openrouterKey").value = "";
  $("openrouterModel").value = s.openrouter_model || "";
  $("proxy").value = state.proxy || "";
  $("provider").value = s.provider || "gemini";
  const pill = (el, ok) => { el.textContent = ok ? "SAVED ✓" : "NOT SET"; el.className = "pill " + (ok ? "ok" : "no"); };
  pill($("keyState"), state.has_claude_key); pill($("gkeyState"), state.has_gemini_key);
  pill($("okeyState"), state.has_openrouter_key);
  $("proxyState").textContent = state.proxy ? "ON" : "OFF"; $("proxyState").className = "pill " + (state.proxy ? "ok" : "no");
  showProviderBox();
  fillPhone();
  $("settingsErr").textContent = "";
}
function fillPhone() {
  const p = state.phone || {}, el = $("phoneState");
  const txt = { off: "NOT SET", bad_token: "BAD TOKEN", waiting: "TOKEN OK ✓ — NOW SEND THE CODE", linked: "LINKED ✓", offline: "NO INTERNET" };
  el.textContent = txt[p.state] || "NOT SET";
  el.className = "pill " + (p.state === "linked" ? "ok" : "no");
  $("telegramToken").value = "";
  $("telegramToken").placeholder = state.has_telegram_token
    ? "✓ Token saved. Paste a new one only to change the bot."
    : "Paste your Telegram bot token here (like 123456789:AAH...)";
  const bot = $("botLink");
  bot.textContent = p.bot ? "@" + p.bot : "your new bot";
  bot.dataset.bot = p.bot || "";
  $("phoneCode").textContent = p.state === "linked" ? "—" : (p.code || "");
  $("phoneLinked").classList.toggle("hidden", p.state !== "linked");
  $("autostart").checked = !!state.autostart;
}
setInterval(async () => {  // keep the phone status fresh while settings are open
  if (!api || $("settings").classList.contains("hidden")) return;
  const s = await api.get_state(); state.phone = s.phone; fillPhone();
}, 3000);
function showProviderBox() {
  const p = $("provider").value;
  $("geminiBox").classList.toggle("hidden", p !== "gemini");
  $("openrouterBox").classList.toggle("hidden", p !== "openrouter");
  $("claudeBox").classList.toggle("hidden", p !== "claude");
}
function openSettings() {
  fillSettings(); $("settings").classList.remove("hidden");
  ({ gemini: $("geminiKey"), openrouter: $("openrouterKey") }[$("provider").value] || $("apiKey")).focus();
}
function collect() {
  return {
    api_key: $("apiKey").value, gemini_key: $("geminiKey").value, openrouter_key: $("openrouterKey").value,
    openrouter_model: $("openrouterModel").value.trim(), proxy: $("proxy").value.trim(), provider: $("provider").value, voice: $("voice").value, robot: parseFloat($("robot").value),
    depth: parseInt($("depth").value), speak: $("speak").value === "1", language: $("language").value, effort: $("effort").value, voice_engine: $("voiceEngine").value, confirm: $("confirmMode").value, telegram_token: $("telegramToken").value,
  };
}
$("robot").oninput = () => { $("robotVal").textContent = Math.round($("robot").value * 100) + "%"; };
$("depth").oninput = () => { $("depthVal").textContent = "-" + $("depth").value + " Hz"; };
$("btnSettings").onclick = openSettings;
$("btnCancel").onclick = () => $("settings").classList.add("hidden");
$("getKey").onclick = (e) => { e.preventDefault(); api.open_key_page("claude"); };
$("getOrKey").onclick = (e) => { e.preventDefault(); api.open_key_page("openrouter"); };
$("getGeminiKey").onclick = (e) => { e.preventDefault(); api.open_key_page("gemini"); };
$("provider").onchange = showProviderBox;
$("botLink").onclick = (e) => { e.preventDefault(); if (e.target.dataset.bot) api.open_bot(e.target.dataset.bot); };
$("getBot").onclick = (e) => { e.preventDefault(); api.open_key_page("telegram"); };
$("unlinkPhone").onclick = async (e) => { e.preventDefault(); state = await api.unlink_phone(); fillPhone(); };
$("autostart").onchange = async () => {
  const r = await api.set_autostart($("autostart").checked);
  if (!r.ok) $("settingsErr").textContent = r.error; else state = r.state;
};
$("btnSave").onclick = async () => {
  const r = await api.save_settings(collect());
  if (!r.ok) { $("settingsErr").textContent = r.error; return; }
  const hadKey = state.has_key;
  state = r.state;
  $("settings").classList.add("hidden");
  if (!hadKey && state.has_key) add("sys", "SYSTEM", "Key saved. Ultron is ready. Say hello.");
  updateBrainLabel();
};
$("btnUninstall").onclick = async () => {
  if (!confirm("Remove ULTRON completely from this PC?\n\nThe program, its packages, voices, settings, keys, memory and autostart will be deleted (and Python, if Ultron installed it).\n\nПолностью удалить ULTRON с компьютера?")) return;
  const r = await api.uninstall();
  if (!r.ok) $("settingsErr").textContent = r.error;
};
$("btnTestVoice").onclick = async () => {
  const r = await api.save_settings({ ...collect(), api_key: "", gemini_key: "", telegram_token: "" });
  if (r.ok) state = r.state;
  api.test_voice();
};

// ---------------------------------------------------------------- start
window.addEventListener("pywebviewready", async () => {
  api = window.pywebview.api;
  state = await api.get_state();
  updateBrainLabel();
  if (!state.has_key) {
    add("sys", "SYSTEM", "Click <b>⚙ SETTINGS</b> and paste your API key to wake Ultron up (Gemini key is free).");
    openSettings();
  }
  input.focus();
});

function updateBrainLabel() {
  $("brainLabel").textContent = "BRAIN: " + ({ claude: "CLAUDE", openrouter: "OPENROUTER (FREE)" }[state.settings.provider] || "GEMINI (FREE)");
}
