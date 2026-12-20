// "Protection Protocol" demo screen. Python pushes the state with ultron.protectView({state, attempts, max}).
// The window is never trapped: Esc leaves full screen, and the window closes normally (X / Alt+F4).
(() => {
  const el = (id) => document.getElementById(id);
  const box = el("protect"), form = el("ppForm"), code = el("ppCode"), msg = el("ppMsg");
  const pyapi = () => (window.pywebview && window.pywebview.api) || null;
  let shown = "off";

  function render(v) {
    const on = v.state !== "off";
    document.body.classList.toggle("protected", on);
    box.classList.toggle("hidden", !on);
    box.classList.toggle("locked", v.state === "locked");
    if (!on) {
      if (shown !== "off") pyapi() && pyapi().protect_fullscreen(false);
      shown = "off"; msg.textContent = ""; code.value = "";
      return;
    }
    const locked = v.state === "locked";
    el("ppTitle").textContent = locked ? "СЕССИЯ АССИСТЕНТА ЗАБЛОКИРОВАНА" : "ПРОТОКОЛ ЗАЩИТЫ АКТИВЕН";
    el("ppSub").textContent = locked
      ? "Превышено число попыток. Требуется ручная проверка владельцем. Компьютер не выключен и работает как обычно."
      : "Введите одноразовый код подтверждения, отправленный владельцу на телефон.";
    form.classList.toggle("hidden", locked);
    const pips = el("ppPips");
    pips.innerHTML = "";
    for (let i = 0; i < v.max; i++) {
      const p = document.createElement("i");
      if (i < v.attempts || locked) p.className = "used";
      pips.appendChild(p);
    }
    el("ppCount").textContent = `ПОПЫТКИ: ${locked ? v.max : v.attempts} / ${v.max}`;
    if (shown === "off") {
      pyapi() && pyapi().protect_fullscreen(true);
      box.classList.remove("boot"); void box.offsetWidth; box.classList.add("boot");
    }
    shown = v.state;
    if (!locked) setTimeout(() => code.focus(), 50);
  }

  window.ultron = window.ultron || {};
  window.ultron.protectView = render;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const api = pyapi();
    if (!api || !code.value.trim()) return;
    const r = await api.protect_check(code.value);
    code.value = "";
    if (r.ok) return;                       // render() arrives from Python
    msg.textContent = r.state === "locked" ? "" : "Неверный код.";
    box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
  });
  code.addEventListener("input", () => { code.value = code.value.replace(/\D/g, "").slice(0, 6); msg.textContent = ""; });

  // Esc = leave full screen (the screen itself stays). F2 push-to-talk is ignored while protected.
  document.addEventListener("keydown", (e) => {
    if (!document.body.classList.contains("protected")) return;
    if (e.key === "Escape") { const api = pyapi(); api && api.protect_fullscreen(false); }
    if (e.key === "F2") { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  window.addEventListener("pywebviewready", async () => {
    try { render(await pyapi().protect_view()); } catch (e) { /* older backend */ }
  });
})();
