// Ultron extras: themes, sound effects, hand gestures, the J.A.R.V.I.S.-style system panel,
// focus timer, morning briefing, quiz and the HUB menu that opens everything.
// Loaded by index.html after app.js. Talks to Python through window.pywebview.api
// (sysinfo, briefing, say, quick); Python opens panels through window.ultron.openPanel etc.
(function () {
  const $ = (id) => document.getElementById(id);
  const api = () => (window.pywebview && window.pywebview.api) || null;
  const store = (k, v) => (v === undefined ? JSON.parse(localStorage.getItem(k) || "null") : localStorage.setItem(k, JSON.stringify(v)));

  // =============================================================== sound effects (synthesised, no files)
  let actx = null, sfxOn = store("ultronSfxOn") !== false;
  function tone(freq, dur, type = "sine", vol = 0.15, slide = 0, delay = 0) {
    const t0 = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur); o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol = 0.3, lp = 800, delay = 0) {
    const t0 = actx.currentTime + delay, n = actx.sampleRate * dur | 0, b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); s.buffer = b; f.type = "lowpass"; f.frequency.value = lp; g.gain.value = vol;
    s.connect(f).connect(g).connect(actx.destination); s.start(t0);
  }
  const SFX = {
    click: () => tone(1800, 0.04, "square", 0.04),
    open: () => { tone(420, 0.12, "sawtooth", 0.05, 500); tone(900, 0.1, "sine", 0.05, 300, 0.06); },
    close: () => tone(700, 0.12, "sawtooth", 0.04, -450),
    whoosh: () => noise(0.35, 0.12, 2400),
    boom: () => { noise(1.2, 0.9, 400); tone(70, 0.9, "sine", 0.5, -40); },
    fire: () => noise(0.9, 0.25, 1500),
    fizz: () => noise(0.6, 0.08, 6000),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, "triangle", 0.12, 0, i * 0.09)),
    beep: () => tone(1200, 0.1, "sine", 0.1),
    alarm: () => [0, 0.25, 0.5].forEach((d) => tone(880, 0.18, "square", 0.08, 0, d)),
    gesture: () => { tone(660, 0.07, "sine", 0.08); tone(990, 0.09, "sine", 0.08, 0, 0.07); },
  };
  window.ultronSfx = (name) => { if (!sfxOn || !SFX[name]) return; try { actx = actx || new AudioContext(); SFX[name](); } catch (e) {} };
  document.addEventListener("click", (e) => { if (e.target.closest("button")) window.ultronSfx("click"); }, true);

  // =============================================================== themes
  const THEMES = {
    ultron: ["ULTRON · красный", [255, 42, 42], [255, 96, 64], [255, 176, 46]],
    jarvis: ["J.A.R.V.I.S. · голубой", [64, 170, 255], [110, 200, 255], [120, 255, 220]],
    gold: ["Золото", [255, 184, 40], [255, 214, 90], [255, 240, 160]],
    toxic: ["Токсичный зелёный", [60, 255, 110], [140, 255, 140], [220, 255, 90]],
    violet: ["Фиолетовый", [170, 90, 255], [210, 140, 255], [255, 120, 220]],
    cyan: ["Киберпанк", [0, 240, 255], [255, 0, 200], [255, 240, 0]],
    ice: ["Лёд", [190, 230, 255], [230, 245, 255], [140, 200, 255]],
    pink: ["Розовый неон", [255, 70, 170], [255, 130, 200], [255, 200, 120]],
  };
  function setTheme(id) {
    const t = THEMES[id] || THEMES.ultron, C = window.ultronColors; if (!C) return false;
    C.idle = t[1]; C.speak = t[1].map((v) => Math.min(255, v + 10)); C.think = t[2]; C.listen = t[3]; C.awake = t[1].map((v) => Math.min(255, v + 120));
    store("ultronTheme", id in THEMES ? id : "ultron"); document.querySelectorAll(".theme-tile").forEach((b) => b.classList.toggle("on", b.dataset.id === id)); return true;
  }

  // =============================================================== overlay helper
  function overlay(id, title, html) {
    let el = $(id);
    if (!el) {
      el = document.createElement("div"); el.id = id; el.className = "xo hidden";
      el.innerHTML = `<div class="xo-box"><div class="xo-head"><span>${title}</span><button class="xo-x">✕</button></div><div class="xo-body">${html}</div></div>`;
      document.body.appendChild(el); el.querySelector(".xo-x").onclick = () => closeOverlay(id);
      el.addEventListener("mousedown", (e) => { if (e.target === el) closeOverlay(id); });
    }
    return el;
  }
  function openOverlay(id) { document.querySelectorAll(".xo:not(.hidden)").forEach((o) => o.id !== id && closeOverlay(o.id)); $(id).classList.remove("hidden"); window.ultronSfx("open"); }
  function closeOverlay(id) { const el = $(id); if (el && !el.classList.contains("hidden")) { el.classList.add("hidden"); window.ultronSfx("close"); if (id === "xJarvis") jarvisStop(); } }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".xo:not(.hidden)").forEach((o) => closeOverlay(o.id)); });

  // =============================================================== HUB: one menu for everything
  const HUB = [
    ["worlds", "🌌", "3D-МИРЫ", "55 сцен: космос, молекулы, физика"], ["lab", "⚗", "ЛАБОРАТОРИЯ", "40 веществ, 45 реакций, 20 заданий"],
    ["jarvis", "📊", "ПАНЕЛЬ СИСТЕМЫ", "CPU, GPU, память, сеть, процессы"], ["focus", "⏱", "ФОКУС-ТАЙМЕР", "25/5 минут, звук и голос"],
    ["quiz", "❓", "ВИКТОРИНА", "40 вопросов о науке и космосе"], ["briefing", "☀", "БРИФИНГ", "время, погода, напоминания, ПК"],
    ["themes", "🎨", "ТЕМЫ", "8 цветовых схем Ultron"], ["gestures", "✋", "ЖЕСТЫ", "7 жестов-команд через телефон"],
    ["holo", "⬡", "ГОЛОГРАММА", "3D-фигуры в руках"], ["sound", "🔊", "ЗВУКИ", "вкл / выкл эффекты"],
  ];
  function hub() {
    overlay("xHub", "✦ ULTRON HUB", `<div class="hub">${HUB.map(([id, ic, t, d]) => `<button class="hub-tile" data-id="${id}"><i>${ic}</i><b>${t}</b><span>${d}</span></button>`).join("")}</div>`)
      .querySelectorAll(".hub-tile").forEach((b) => (b.onclick = () => { closeOverlay("xHub"); openPanel(b.dataset.id); }));
    openOverlay("xHub");
  }

  // =============================================================== J.A.R.V.I.S. system panel
  let jt = null; const hist = { cpu: [], ram: [], gpu: [] };
  function jarvis() {
    overlay("xJarvis", "📊 ПАНЕЛЬ СИСТЕМЫ · ULTRON", `
      <div class="jv-gauges">${["CPU", "RAM", "GPU", "VRAM", "ДИСК C"].map((n, i) => `<div class="jv-g"><canvas id="jvg${i}" width="140" height="140"></canvas><b>${n}</b><span id="jvt${i}">—</span></div>`).join("")}</div>
      <canvas id="jvChart" width="900" height="150"></canvas>
      <div class="jv-row"><div id="jvInfo" class="jv-info"></div><div class="jv-procs"><h4>ТОП ПРОЦЕССЫ (ПАМЯТЬ)</h4><div id="jvProcs"></div></div></div>`);
    openOverlay("xJarvis"); jarvisTick(); clearInterval(jt); jt = setInterval(jarvisTick, 1500);
  }
  function jarvisStop() { clearInterval(jt); jt = null; }
  function ring(i, pct, label) {
    const c = $("jvg" + i); if (!c) return; const g = c.getContext("2d"), col = getComputedStyle(document.documentElement).getPropertyValue("--a").trim() || "#ff2a2a";
    g.clearRect(0, 0, 140, 140); g.lineWidth = 10; g.strokeStyle = "rgba(255,255,255,.07)"; g.beginPath(); g.arc(70, 70, 56, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = pct > 90 ? "#ff3b3b" : col; g.shadowColor = g.strokeStyle; g.shadowBlur = 12; g.beginPath(); g.arc(70, 70, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pct / 100)); g.stroke(); g.shadowBlur = 0;
    for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1; g.beginPath(); g.moveTo(70 + Math.cos(a) * 42, 70 + Math.sin(a) * 42); g.lineTo(70 + Math.cos(a) * 45, 70 + Math.sin(a) * 45); g.stroke(); }
    g.fillStyle = "#fff"; g.font = "700 24px Bahnschrift, Segoe UI"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(pct == null ? "—" : Math.round(pct) + "%", 70, 70);
    $("jvt" + i).textContent = label || "";
  }
  function chart() {
    const c = $("jvChart"); if (!c) return; const g = c.getContext("2d"), W = c.width, Hh = c.height; g.clearRect(0, 0, W, Hh);
    g.strokeStyle = "rgba(255,255,255,.06)"; for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, y * Hh / 4); g.lineTo(W, y * Hh / 4); g.stroke(); }
    [["cpu", "#ff4b4b"], ["ram", "#4fa8ff"], ["gpu", "#2bdc5a"]].forEach(([k, col]) => { const a = hist[k]; if (!a.length) return; g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
      a.forEach((v, i) => { const x = W - (a.length - 1 - i) * (W / 59), y = Hh - v / 100 * (Hh - 6) - 3; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.fillStyle = col; g.fillText(k.toUpperCase(), W - 40, 14 + ["cpu", "ram", "gpu"].indexOf(k) * 14); });
  }
  async function jarvisTick() {
    const a = api(); if (!a || !a.sysinfo) { $("jvInfo").textContent = "Данные доступны в окне Ultron."; return; }
    const s = await a.sysinfo(); if (!s) return;
    ring(0, s.cpu, ""); ring(1, s.ram, ""); ring(2, s.gpu ? s.gpu.util : null, s.gpu ? s.gpu.temp + "°C" : "нет данных");
    ring(3, s.gpu ? s.gpu.mem_used / s.gpu.mem_total * 100 : null, s.gpu ? `${(s.gpu.mem_used / 1024).toFixed(1)} / ${(s.gpu.mem_total / 1024).toFixed(1)} ГБ` : ""); ring(4, s.disk, `свободно ${s.disk_free} ГБ`);
    for (const [k, v] of [["cpu", s.cpu], ["ram", s.ram], ["gpu", s.gpu ? s.gpu.util : 0]]) { hist[k].push(v); if (hist[k].length > 60) hist[k].shift(); }
    chart();
    $("jvInfo").innerHTML = [["Видеокарта", s.gpu ? s.gpu.name : "—"], ["Сеть ↓", s.net ? s.net.down + " КБ/с" : "—"], ["Сеть ↑", s.net ? s.net.up + " КБ/с" : "—"],
      ["Батарея", s.battery == null ? "питание от сети" : s.battery + "%"], ["Работает", s.uptime], ["Процессов", s.proc_count || "—"], ["Время", new Date().toLocaleTimeString()]]
      .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
    $("jvProcs").innerHTML = (s.procs || []).map((p) => `<div><span>${p.name}</span><b>${p.mb} МБ</b><i style="width:${Math.min(100, p.mb / ((s.procs[0] || p).mb || 1) * 100)}%"></i></div>`).join("");
  }

  // =============================================================== focus timer
  let fT = null, fLeft = 0, fTotal = 0, fPhase = "work";
  function focus(minutes) {
    overlay("xFocus", "⏱ ФОКУС-ТАЙМЕР", `<div class="fc"><canvas id="fcRing" width="300" height="300"></canvas><div id="fcTime" class="fc-time">25:00</div><div id="fcPhase" class="fc-phase">РАБОТА</div>
      <div class="fc-btns"><button data-m="25">25 мин</button><button data-m="45">45 мин</button><button data-m="5">5 мин</button><button data-m="1">1 мин</button><button id="fcGo" class="primary">▶ СТАРТ</button><button id="fcStop">■ СТОП</button></div>
      <p class="dim">Когда время выйдет, Ultron скажет об этом голосом и предложит перерыв.</p></div>`);
    document.querySelectorAll("#xFocus [data-m]").forEach((b) => (b.onclick = () => focusStart(+b.dataset.m)));
    $("fcGo").onclick = () => (fT ? focusPause() : focusStart(fLeft ? fLeft / 60 : 25, !!fLeft)); $("fcStop").onclick = () => { focusPause(); fLeft = 0; focusDraw(); };
    openOverlay("xFocus"); if (minutes) focusStart(minutes); else focusDraw();
  }
  function focusStart(min, resume) {
    if (!$("xFocus")) return focus(min); if (!resume) { fTotal = fLeft = Math.round(min * 60); fPhase = min <= 10 ? "break" : "work"; }
    clearInterval(fT); fT = setInterval(() => { fLeft--; focusDraw(); if (fLeft <= 0) focusDone(); }, 1000); $("fcGo").textContent = "❚❚ ПАУЗА"; focusDraw();
  }
  function focusPause() { clearInterval(fT); fT = null; if ($("fcGo")) $("fcGo").textContent = "▶ СТАРТ"; }
  function focusDone() {
    focusPause(); window.ultronSfx("alarm"); const work = fPhase === "work";
    const text = work ? "Время фокуса закончилось. Отличная работа. Сделай перерыв пять минут." : "Перерыв окончен. Возвращаемся к работе.";
    if (api() && api().say) api().say(text); if (window.ultron && ultron.notice) ultron.notice("⏱ " + text);
    if (work) focusStart(5); else fLeft = 0;
  }
  function focusDraw() {
    const c = $("fcRing"); if (!c) return; const g = c.getContext("2d"), col = getComputedStyle(document.documentElement).getPropertyValue("--a").trim();
    g.clearRect(0, 0, 300, 300); g.lineWidth = 14; g.strokeStyle = "rgba(255,255,255,.06)"; g.beginPath(); g.arc(150, 150, 130, 0, 7); g.stroke();
    g.strokeStyle = fPhase === "break" ? "#2bdc5a" : col; g.shadowColor = g.strokeStyle; g.shadowBlur = 18; g.beginPath(); g.arc(150, 150, 130, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (fTotal ? fLeft / fTotal : 0)); g.stroke(); g.shadowBlur = 0;
    const m = Math.max(0, fLeft); $("fcTime").textContent = `${String(m / 60 | 0).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; $("fcPhase").textContent = fPhase === "break" ? "ПЕРЕРЫВ" : "РАБОТА";
  }

  // =============================================================== briefing
  async function briefing(auto) {
    const a = api(); if (!a || !a.briefing) return false;
    const r = await a.briefing(); if (!r || !r.text) return false;
    store("ultronBriefDay", new Date().toDateString());
    if (window.ultron && ultron.notice) ultron.notice("☀ " + r.text.replace(/\n/g, " · "));
    if (a.say) a.say(r.text);
    return true;
  }
  window.addEventListener("pywebviewready", () => setTimeout(() => { if (store("ultronBriefDay") !== new Date().toDateString()) briefing(true); }, 4000));

  // =============================================================== quiz (40 questions)
  const QUIZ = [
    ["Какая планета самая большая в Солнечной системе?", ["Юпитер", "Сатурн", "Земля", "Нептун"]],
    ["Сколько планет в Солнечной системе?", ["8", "9", "7", "10"]],
    ["Какой газ мы выдыхаем больше, чем вдыхаем?", ["CO₂", "O₂", "N₂", "H₂"]],
    ["Химическая формула воды?", ["H₂O", "CO₂", "O₂", "H₂O₂"]],
    ["Скорость света примерно…", ["300 000 км/с", "30 000 км/с", "3 000 км/с", "1 000 000 км/с"]],
    ["Какой металл самый активный с водой (взрывается)?", ["Цезий", "Железо", "Медь", "Золото"]],
    ["Сколько хромосом у человека?", ["46", "23", "48", "64"]],
    ["Ближайшая к Солнцу планета?", ["Меркурий", "Венера", "Марс", "Земля"]],
    ["Что такое pH 7?", ["Нейтральная среда", "Кислота", "Щёлочь", "Яд"]],
    ["Кто открыл закон всемирного тяготения?", ["Ньютон", "Эйнштейн", "Галилей", "Тесла"]],
    ["Самый твёрдый природный материал?", ["Алмаз", "Гранит", "Сталь", "Кварц"]],
    ["Из чего состоит алмаз?", ["Углерод", "Кремний", "Кислород", "Железо"]],
    ["Сколько костей у взрослого человека?", ["206", "300", "150", "512"]],
    ["Какой орган качает кровь?", ["Сердце", "Печень", "Лёгкие", "Почки"]],
    ["Чему равно ускорение свободного падения на Земле?", ["9,8 м/с²", "1 м/с²", "100 м/с²", "3,14 м/с²"]],
    ["Какая планета «красная»?", ["Марс", "Венера", "Юпитер", "Уран"]],
    ["Какой газ нужен для горения?", ["Кислород", "Азот", "Гелий", "Аргон"]],
    ["Что показывает фенолфталеин в щёлочи?", ["Малиновый цвет", "Синий цвет", "Ничего", "Зелёный цвет"]],
    ["Единица силы тока?", ["Ампер", "Вольт", "Ом", "Ватт"]],
    ["Что больше: атом или молекула воды?", ["Молекула воды", "Атом водорода", "Одинаковые", "Нельзя сравнить"]],
    ["Сколько секунд в часе?", ["3600", "360", "6000", "1000"]],
    ["Какая самая длинная река в мире (по большинству данных)?", ["Нил", "Волга", "Дунай", "Темза"]],
    ["Столица Японии?", ["Токио", "Киото", "Осака", "Сеул"]],
    ["Как называется наша галактика?", ["Млечный Путь", "Андромеда", "Треугольник", "Сомбреро"]],
    ["Что такое ДНК?", ["Носитель наследственности", "Витамин", "Белок мышц", "Гормон"]],
    ["Чёрная дыра — это…", ["Область, откуда не вылетает даже свет", "Пустое место", "Тёмная планета", "Остывшее Солнце"]],
    ["Какой элемент обозначается Fe?", ["Железо", "Фтор", "Франций", "Фосфор"]],
    ["Какой элемент обозначается Na?", ["Натрий", "Азот", "Неон", "Никель"]],
    ["При какой температуре кипит вода (на уровне моря)?", ["100 °C", "90 °C", "120 °C", "50 °C"]],
    ["Что быстрее: звук или свет?", ["Свет", "Звук", "Одинаково", "Зависит от погоды"]],
    ["Какой язык программирования у Ultron?", ["Python", "Java", "C#", "Kotlin"]],
    ["Сколько байт в килобайте (в информатике, двоичный)?", ["1024", "1000", "512", "100"]],
    ["Кто первым полетел в космос?", ["Юрий Гагарин", "Нил Армстронг", "Илон Маск", "Валентина Терешкова"]],
    ["Спутник Земли?", ["Луна", "Фобос", "Европа", "Титан"]],
    ["Сколько сторон у шестиугольника?", ["6", "5", "8", "7"]],
    ["Что такое фотосинтез?", ["Растения делают сахар из света, воды и CO₂", "Дыхание животных", "Горение дерева", "Рост грибов"]],
    ["Какой газ даёт Na + H₂O?", ["Водород", "Кислород", "Хлор", "Азот"]],
    ["Какая фигура — тень 4D-куба?", ["Тессеракт", "Икосаэдр", "Сфера", "Пирамида"]],
    ["Какое животное самое большое на Земле?", ["Синий кит", "Слон", "Жираф", "Акула"]],
    ["Чему равно число π примерно?", ["3,14", "2,71", "1,61", "4,20"]],
  ];
  let qz = null;
  function quiz() {
    overlay("xQuiz", "❓ ВИКТОРИНА ULTRON", `<div class="qz"><div id="qzTop" class="qz-top"></div><h2 id="qzQ"></h2><div id="qzA" class="qz-a"></div><div id="qzMsg" class="qz-msg"></div></div>`);
    openOverlay("xQuiz"); const order = QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 10); qz = { order, i: 0, score: 0 }; quizShow();
  }
  function quizShow() {
    if (qz.i >= qz.order.length) {
      const best = Math.max(store("ultronQuizBest") || 0, qz.score); store("ultronQuizBest", best); window.ultronSfx(qz.score >= 7 ? "win" : "beep");
      $("qzQ").textContent = `Результат: ${qz.score} из ${qz.order.length}`; $("qzTop").textContent = `Рекорд: ${best}`;
      $("qzA").innerHTML = `<button class="primary" id="qzAgain">ЕЩЁ РАЗ</button>`; $("qzAgain").onclick = quiz; $("qzMsg").textContent = qz.score >= 8 ? "Гениально!" : qz.score >= 5 ? "Хорошо!" : "Попробуй ещё раз!";
      if (api() && api().say) api().say(`Результат: ${qz.score} из ${qz.order.length}.`); return;
    }
    const [q, ans] = QUIZ[qz.order[qz.i]], opts = ans.map((a, k) => [a, k === 0]).sort(() => Math.random() - 0.5);
    $("qzTop").textContent = `Вопрос ${qz.i + 1} / ${qz.order.length} · очки: ${qz.score}`; $("qzQ").textContent = q; $("qzMsg").textContent = "";
    $("qzA").innerHTML = opts.map(([a], k) => `<button data-k="${k}">${a}</button>`).join("");
    $("qzA").querySelectorAll("button").forEach((b) => (b.onclick = () => { const ok = opts[+b.dataset.k][1]; if (ok) qz.score++;
      $("qzA").querySelectorAll("button").forEach((x, k) => { x.disabled = true; if (opts[k][1]) x.classList.add("ok"); }); if (!ok) b.classList.add("bad");
      window.ultronSfx(ok ? "win" : "beep"); $("qzMsg").textContent = ok ? "Верно!" : `Неверно. Правильно: ${ans[0]}`; qz.i++; setTimeout(quizShow, 1400); }));
  }

  // =============================================================== themes / gestures help / sound panels
  function themes() {
    overlay("xThemes", "🎨 ТЕМЫ ОФОРМЛЕНИЯ", `<div class="themes">${Object.entries(THEMES).map(([id, [n, c1, c2, c3]]) =>
      `<button class="theme-tile" data-id="${id}"><i style="background:linear-gradient(135deg,rgb(${c1}),rgb(${c2}) 60%,rgb(${c3}))"></i>${n}</button>`).join("")}</div>`)
      .querySelectorAll(".theme-tile").forEach((b) => (b.onclick = () => setTheme(b.dataset.id)));
    openOverlay("xThemes"); setTheme(store("ultronTheme") || "ultron");
  }
  const GESTURES = [["👍", "Палец вверх", "Подтвердить (ALLOW) / «принято»", "thumbs"], ["✊", "Кулак", "Стоп: остановить Ultron", "fist"], ["✌️", "Победа", "Открыть 3D-миры / следующий мир", "victory"],
    ["☝️", "Указательный", "Музыка: пауза / играть", "point"], ["🤙", "Шака", "Следующий трек", "shaka"], ["🤘", "Рок", "Открыть лабораторию", "rock"], ["🖐", "Ладонь", "Закрыть все окна", "palm"]];
  function gesturesHelp() {
    overlay("xGest", "✋ ЖЕСТЫ-КОМАНДЫ", `<p class="dim">На телефоне: <b>📱 LINK → РУКИ → GESTURES</b>. Покажи жест в камеру и подержи полсекунды.</p>
      <div class="gest">${GESTURES.map(([e, n, d]) => `<div><i>${e}</i><b>${n}</b><span>${d}</span></div>`).join("")}</div><div id="gestLive" class="gest-live">Жду жест…</div>`);
    openOverlay("xGest");
  }
  // finger helpers on MediaPipe landmarks (x, y normalised; y grows downward)
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function pose(lm) {
    const size = D(lm[0], lm[9]) || 1e-3, ext = (tip, pip) => D(lm[tip], lm[0]) > D(lm[pip], lm[0]) * 1.12;
    const I = ext(8, 6), M = ext(12, 10), R = ext(16, 14), P = ext(20, 18), Th = D(lm[4], lm[5]) / size > 0.55 && D(lm[4], lm[17]) > D(lm[2], lm[17]) * 1.15;
    if (I && M && R && P && Th) return "palm";
    if (!I && !M && !R && !P && Th && lm[4][1] < lm[3][1] && lm[4][1] < lm[5][1] - size * 0.2) return "thumbs";
    if (!I && !M && !R && !P && !Th) return "fist";
    if (I && M && !R && !P) return "victory";
    if (I && !M && !R && P) return "rock";
    if (!I && !M && !R && P && Th) return "shaka";
    if (I && !M && !R && !P) return "point";
    return null;
  }
  let gHold = { p: null, n: 0 }, gCool = 0;
  function onGesture(hands) {
    if (!hands.length) { gHold = { p: null, n: 0 }; return; }
    const p = pose(hands[0].lm), live = $("gestLive"); if (live) live.textContent = p ? "Вижу: " + GESTURES.find((g) => g[3] === p)[0] : "Рука видна…";
    if (p !== gHold.p) { gHold = { p, n: 1 }; return; }
    if (!p || ++gHold.n !== 12 || performance.now() < gCool) return;   // ~0.4 s held
    gCool = performance.now() + 1500; window.ultronSfx("gesture"); runGesture(p);
  }
  function runGesture(p) {
    const g = GESTURES.find((x) => x[3] === p); if (window.ultron && ultron.notice) ultron.notice(`✋ Жест ${g[0]} — ${g[2]}`);
    const a = api();
    if (p === "thumbs") { const all = document.querySelectorAll(".confirm:not(.done) .allow"); if (all.length) all[all.length - 1].click(); }
    else if (p === "fist") { if (a && a.stop) a.stop(); }
    else if (p === "victory") { window.ultronWorlds && ultronWorlds.isOpen() ? ultronWorlds.next() : openPanel("worlds"); }
    else if (p === "point") { if (a && a.quick) a.quick("play_pause"); }
    else if (p === "shaka") { if (a && a.quick) a.quick("next"); }
    else if (p === "rock") openPanel("lab");
    else if (p === "palm") closeAll();
  }
  function closeAll() { document.querySelectorAll(".xo:not(.hidden)").forEach((o) => closeOverlay(o.id)); window.ultronWorlds && ultronWorlds.hide(); window.ultronLab && ultronLab.hide(); const h = $("holoClose"); if (h && !$("holo").classList.contains("hidden")) h.click(); }
  let gws;
  function gestureSocket() {
    if (gws && gws.readyState <= 1) return;
    try { gws = new WebSocket("ws://127.0.0.1:8766/ui"); } catch (e) { return; }
    gws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "hands" && m.mode === "gesture") onGesture(m.hands); };
    gws.onclose = () => setTimeout(gestureSocket, 3000);
  }
  setInterval(gestureSocket, 5000); gestureSocket();

  // =============================================================== one entry point for everything
  function openPanel(name, arg) {
    name = String(name || "").toLowerCase();
    if (name === "worlds" || name === "3d" || name === "world") { if (window.ultronWorlds) { if (api() && api().link_info) api().link_info(); ultronWorlds.show(arg); } }
    else if (name === "lab") { if (api() && api().link_info) api().link_info(); if (window.ultronLab) ultronLab.show(); }
    else if (name === "holo" || name === "hologram") { const b = $("btnHolo"); if (b) b.click(); }
    else if (name === "jarvis" || name === "system" || name === "panel") jarvis();
    else if (name === "focus" || name === "timer") focus(arg);
    else if (name === "quiz") quiz();
    else if (name === "briefing") briefing();
    else if (name === "themes" || name === "theme") themes();
    else if (name === "gestures") gesturesHelp();
    else if (name === "sound") { sfxOn = !sfxOn; store("ultronSfxOn", sfxOn); if (window.ultron && ultron.notice) ultron.notice(sfxOn ? "🔊 Звуки включены" : "🔇 Звуки выключены"); window.ultronSfx("win"); }
    else if (name === "hub" || name === "menu") hub();
    else if (name === "close") closeAll();
    else return false;
    return true;
  }
  window.ultronExtras = { openPanel, setTheme, focusStart: (m) => focus(m), hub, briefing, pose, onGesture, themes: () => Object.keys(THEMES), worlds: () => window.ultronWorlds && ultronWorlds.list() };
  if (window.ultron) Object.assign(window.ultron, {
    openPanel: (n, a) => openPanel(n, a), showWorld: (id) => openPanel("worlds", id), setTheme: (id) => setTheme(id), focusStart: (m) => focus(m),
  });
  const hb = $("btnHub"); if (hb) hb.onclick = hub;
  const wb = $("btnWorlds"); if (wb) wb.onclick = () => openPanel("worlds");
  setTimeout(() => setTheme(store("ultronTheme") || "ultron"), 300);
  document.addEventListener("keydown", (e) => { if (e.key === "F1") { e.preventDefault(); hub(); } });
})();
