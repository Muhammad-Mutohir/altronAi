// Ultron chemistry lab: a virtual flask. Pick substances (mouse or hand via the phone camera),
// mix them, heat them, spark them - and watch real textbook reactions happen (fizz, fire, colour,
// precipitate, foam, explosions). Loaded by index.html; hands come from Ultron Link (127.0.0.1:8766).
(function () {
  const LINK = "127.0.0.1:8766";
  // st: s = solid, l = liquid / solution, g = gas.  c = colour of the tile and of the substance
  const S = {
    H2O: { f: "H₂O", n: "Вода", c: "#7cc6ff", st: "l" },
    HCl: { f: "HCl", n: "Соляная кислота", c: "#d8f3a2", st: "l", ph: 1 },
    H2SO4: { f: "H₂SO₄", n: "Серная кислота (разб.)", c: "#f3eba2", st: "l", ph: 1 },
    CH3COOH: { f: "CH₃COOH", n: "Уксус", c: "#f6e7c8", st: "l", ph: 3 },
    NaOH: { f: "NaOH", n: "Щёлочь натрия", c: "#e6f0ff", st: "l", ph: 13 },
    H2O2: { f: "H₂O₂", n: "Перекись водорода", c: "#e9fbff", st: "l" },
    PHEN: { f: "Ф-ф", n: "Фенолфталеин", c: "#ffd1f0", st: "l" },
    Na: { f: "Na", n: "Натрий", c: "#e3e3e3", st: "s" },
    K: { f: "K", n: "Калий", c: "#d9c9ff", st: "s" },
    Li: { f: "Li", n: "Литий", c: "#cfd6dc", st: "s" },
    Cs: { f: "Cs", n: "Цезий", c: "#ffe08a", st: "s" },
    Mg: { f: "Mg", n: "Магний", c: "#f0f0f0", st: "s" },
    Fe: { f: "Fe", n: "Железо", c: "#9aa3ab", st: "s" },
    Cu: { f: "Cu", n: "Медь", c: "#e0884f", st: "s" },
    Zn: { f: "Zn", n: "Цинк", c: "#b8c4cc", st: "s" },
    Al: { f: "Al", n: "Алюминий", c: "#d6dde3", st: "s" },
    S: { f: "S", n: "Сера", c: "#ffe24a", st: "s" },
    C: { f: "C", n: "Уголь", c: "#4a4a4a", st: "s" },
    NaCl: { f: "NaCl", n: "Поваренная соль", c: "#ffffff", st: "s" },
    NaHCO3: { f: "NaHCO₃", n: "Пищевая сода", c: "#f4f8ff", st: "s", ph: 8 },
    CaCO3: { f: "CaCO₃", n: "Мел", c: "#f2efe6", st: "s" },
    CuSO4: { f: "CuSO₄", n: "Медный купорос", c: "#2f8fff", st: "s" },
    AgNO3: { f: "AgNO₃", n: "Нитрат серебра", c: "#e8e8f0", st: "s" },
    KI: { f: "KI", n: "Йодид калия", c: "#fffbe0", st: "s" },
    PbNO3: { f: "Pb(NO₃)₂", n: "Нитрат свинца", c: "#f2f2f2", st: "s" },
    KMnO4: { f: "KMnO₄", n: "Марганцовка", c: "#a3229a", st: "s" },
    Fe2O3: { f: "Fe₂O₃", n: "Ржавчина", c: "#a4462a", st: "s" },
    O2: { f: "O₂", n: "Кислород", c: "#a8e6ff", st: "g" },
    H2: { f: "H₂", n: "Водород", c: "#cfe9ff", st: "g" },
    Cl2: { f: "Cl₂", n: "Хлор", c: "#c9f06a", st: "g" },
  };
  const SHELF = Object.keys(S);
  // Product-only substances (not on the shelf) so chains work: Na + H2O makes H2, then add O2 + spark...
  Object.assign(S, {
    NaOHp: S.NaOH, KOH: { f: "KOH", n: "Щёлочь калия", c: "#efe8ff", st: "l", ph: 13 },
    LiOH: { f: "LiOH", n: "Гидроксид лития", c: "#eef", st: "l", ph: 12 },
    CsOH: { f: "CsOH", n: "Гидроксид цезия", c: "#fff4cc", st: "l", ph: 14 },
    ZnCl2: { f: "ZnCl₂", n: "Хлорид цинка", c: "#eef6ff", st: "l" }, MgCl2: { f: "MgCl₂", n: "Хлорид магния", c: "#eef6ff", st: "l" },
    FeCl2: { f: "FeCl₂", n: "Хлорид железа", c: "#b9f5c0", st: "l" }, FeSO4: { f: "FeSO₄", n: "Сульфат железа", c: "#a9eec0", st: "l" },
    ZnSO4: { f: "ZnSO₄", n: "Сульфат цинка", c: "#eef6ff", st: "l" }, CO2: { f: "CO₂", n: "Углекислый газ", c: "#ddd", st: "g" },
    CaCl2: { f: "CaCl₂", n: "Хлорид кальция", c: "#eef", st: "l" }, NaAc: { f: "CH₃COONa", n: "Ацетат натрия", c: "#eef", st: "l" },
    AgCl: { f: "AgCl↓", n: "Хлорид серебра", c: "#fff", st: "s" }, NaNO3: { f: "NaNO₃", n: "Нитрат натрия", c: "#eef", st: "l" },
    CuOH2: { f: "Cu(OH)₂↓", n: "Гидроксид меди", c: "#3aa0ff", st: "s" }, Na2SO4: { f: "Na₂SO₄", n: "Сульфат натрия", c: "#eef", st: "l" },
    PbI2: { f: "PbI₂↓", n: "Йодид свинца", c: "#ffd21f", st: "s" }, KNO3: { f: "KNO₃", n: "Нитрат калия", c: "#eef", st: "l" },
    MgO: { f: "MgO", n: "Оксид магния", c: "#fff", st: "s" }, FeS: { f: "FeS", n: "Сульфид железа", c: "#555", st: "s" },
    Al2O3: { f: "Al₂O₃", n: "Оксид алюминия", c: "#eee", st: "s" }, FeM: { f: "Fe (расплав)", n: "Железо", c: "#ff8a3d", st: "s" },
    SO2: { f: "SO₂", n: "Сернистый газ", c: "#ddd", st: "g" }, CuO: { f: "CuO", n: "Оксид меди", c: "#222", st: "s" },
    CuM: { f: "Cu", n: "Медь", c: "#e0884f", st: "s" }, HClp: S.HCl, H2Op: S.H2O,
  });
  const G = "#7CFF9B";
  // need: null | "heat" | "spark" | "fire" (heat or spark)
  const R = [
    { r: ["Cs", "H2O"], p: ["CsOH", "H2"], eq: "2Cs + 2H₂O → 2CsOH + H₂↑", fx: ["explode", 5, "#ffd27a"], t: "Цезий — самый активный металл. С водой реагирует мгновенно и со взрывом: выделяется водород и огромное тепло.", tags: ["взрыв", "газ", "экзо"] },
    { r: ["K", "H2O"], p: ["KOH", "H2"], eq: "2K + 2H₂O → 2KOH + H₂↑", fx: ["explode", 3, "#c58bff"], t: "Калий плавится от тепла реакции, водород вспыхивает фиолетовым пламенем.", tags: ["взрыв", "газ", "экзо"] },
    { r: ["Na", "H2O"], p: ["NaOHp", "H2"], eq: "2Na + 2H₂O → 2NaOH + H₂↑", fx: ["explode", 2, "#ffbf47"], t: "Натрий бегает по воде, шипит и может вспыхнуть жёлтым пламенем. Получается щёлочь.", tags: ["газ", "экзо", "огонь"] },
    { r: ["Li", "H2O"], p: ["LiOH", "H2"], eq: "2Li + 2H₂O → 2LiOH + H₂↑", fx: ["bubbles", 2, "#ffffff"], t: "Литий реагирует спокойнее натрия: шипит и выделяет водород.", tags: ["газ"] },
    { r: ["H2", "O2"], need: "fire", p: ["H2Op"], eq: "2H₂ + O₂ → 2H₂O", fx: ["explode", 4, "#9fd8ff"], t: "«Гремучий газ»: смесь водорода с кислородом от искры взрывается. Продукт — обычная вода.", tags: ["взрыв", "экзо"] },
    { r: ["H2", "Cl2"], need: "fire", p: ["HClp"], eq: "H₂ + Cl₂ → 2HCl", fx: ["explode", 3, "#d6ff7a"], t: "Хлор с водородом взрываются от искры или яркого света.", tags: ["взрыв", "экзо"] },
    { r: ["Na", "Cl2"], p: ["NaCl"], eq: "2Na + Cl₂ → 2NaCl", fx: ["fire", 3, "#ffd23f"], t: "Натрий горит в хлоре ярко-жёлтым пламенем, а получается… поваренная соль.", tags: ["огонь", "экзо"] },
    { r: ["Al", "Fe2O3"], need: "heat", p: ["Al2O3", "FeM"], eq: "2Al + Fe₂O₃ → Al₂O₃ + 2Fe", fx: ["thermite", 5, "#ffb347"], t: "Термит: реакция идёт при ~2500 °C, железо получается расплавленным. Летят искры.", tags: ["огонь", "экзо", "искры"] },
    { r: ["Mg", "O2"], need: "fire", p: ["MgO"], eq: "2Mg + O₂ → 2MgO", fx: ["flash", 4, "#ffffff"], t: "Магний горит ослепительно белым светом — раньше так работали фотовспышки.", tags: ["огонь", "свет"] },
    { r: ["Fe", "S"], need: "heat", p: ["FeS"], eq: "Fe + S → FeS", fx: ["glow", 3, "#ff7a2d"], t: "Смесь железа и серы при нагреве раскаляется сама — реакция выделяет тепло.", tags: ["экзо", "свечение"] },
    { r: ["S", "O2"], need: "fire", p: ["SO2"], eq: "S + O₂ → SO₂", fx: ["fire", 2, "#5a8bff"], t: "Сера горит синим пламенем, пахнет сернистым газом.", tags: ["огонь"] },
    { r: ["C", "O2"], need: "fire", p: ["CO2"], eq: "C + O₂ → CO₂", fx: ["glow", 2, "#ff5a1f"], t: "Уголь тлеет оранжевым — это горение углерода.", tags: ["огонь"] },
    { r: ["Cu", "O2"], need: "heat", p: ["CuO"], eq: "2Cu + O₂ → 2CuO", fx: ["color", 1, "#222222"], t: "Медь при нагреве в кислороде чернеет — покрывается оксидом.", tags: ["окисление"] },
    { r: ["Mg", "HCl"], p: ["MgCl2", "H2"], eq: "Mg + 2HCl → MgCl₂ + H₂↑", fx: ["bubbles", 4, "#ffffff"], t: "Магний бурно растворяется в кислоте, пузырьки — это водород.", tags: ["газ", "экзо"] },
    { r: ["Zn", "HCl"], p: ["ZnCl2", "H2"], eq: "Zn + 2HCl → ZnCl₂ + H₂↑", fx: ["bubbles", 3, "#ffffff"], t: "Цинк вытесняет водород из кислоты.", tags: ["газ"] },
    { r: ["Fe", "HCl"], p: ["FeCl2", "H2"], eq: "Fe + 2HCl → FeCl₂ + H₂↑", fx: ["bubbles", 2, "#b9f5c0"], t: "Железо медленно растворяется, раствор становится светло-зелёным.", tags: ["газ", "цвет"] },
    { r: ["Zn", "H2SO4"], p: ["ZnSO4", "H2"], eq: "Zn + H₂SO₄ → ZnSO₄ + H₂↑", fx: ["bubbles", 3, "#ffffff"], t: "Классический способ получить водород в школе.", tags: ["газ"] },
    { r: ["NaHCO3", "CH3COOH"], p: ["NaAc", "H2Op", "CO2"], eq: "NaHCO₃ + CH₃COOH → CH₃COONa + H₂O + CO₂↑", fx: ["foam", 4, "#fff6e0"], t: "Сода + уксус: много пены из углекислого газа. Так делают «вулкан».", tags: ["газ", "пена"] },
    { r: ["CaCO3", "HCl"], p: ["CaCl2", "H2Op", "CO2"], eq: "CaCO₃ + 2HCl → CaCl₂ + H₂O + CO₂↑", fx: ["bubbles", 3, "#ffffff"], t: "Мел шипит в кислоте — выделяется углекислый газ.", tags: ["газ"] },
    { r: ["H2O2", "KI"], p: ["H2Op", "O2"], eq: "2H₂O₂ —(KI)→ 2H₂O + O₂↑", fx: ["foam", 5, "#fff3c4"], t: "«Зубная паста для слона»: йодид калия ускоряет разложение перекиси, кислород выдувает гору пены.", tags: ["газ", "пена", "катализ"] },
    { r: ["H2O2", "KMnO4"], p: ["H2Op", "O2"], eq: "KMnO₄ + H₂O₂ → … + O₂↑", fx: ["bubbles", 4, "#ffffff"], liquid: "#c9b8a0", t: "Марганцовка разлагает перекись: фиолетовый цвет исчезает, бурно идёт кислород.", tags: ["газ", "цвет"] },
    { r: ["Fe", "CuSO4"], p: ["FeSO4", "CuM"], eq: "Fe + CuSO₄ → FeSO₄ + Cu", fx: ["color", 2, "#7fe0a5"], t: "Железо вытесняет медь: раствор из синего становится зеленоватым, на железе оседает медь.", tags: ["цвет", "замещение"] },
    { r: ["Zn", "CuSO4"], p: ["ZnSO4", "CuM"], eq: "Zn + CuSO₄ → ZnSO₄ + Cu", fx: ["color", 2, "#dfeaf2"], t: "Цинк вытесняет медь, синий цвет пропадает.", tags: ["цвет", "замещение"] },
    { r: ["AgNO3", "NaCl"], p: ["AgCl", "NaNO3"], eq: "AgNO₃ + NaCl → AgCl↓ + NaNO₃", fx: ["precip", 3, "#ffffff"], t: "Выпадает белый творожистый осадок хлорида серебра — так находят хлорид-ионы.", tags: ["осадок"] },
    { r: ["AgNO3", "HCl"], p: ["AgCl", "NaNO3"], eq: "AgNO₃ + HCl → AgCl↓ + HNO₃", fx: ["precip", 3, "#ffffff"], t: "Белый осадок хлорида серебра.", tags: ["осадок"] },
    { r: ["CuSO4", "NaOH"], p: ["CuOH2", "Na2SO4"], eq: "CuSO₄ + 2NaOH → Cu(OH)₂↓ + Na₂SO₄", fx: ["precip", 3, "#3aa0ff"], t: "Голубой студенистый осадок гидроксида меди.", tags: ["осадок", "цвет"] },
    { r: ["PbNO3", "KI"], p: ["PbI2", "KNO3"], eq: "Pb(NO₃)₂ + 2KI → PbI₂↓ + 2KNO₃", fx: ["precip", 4, "#ffd21f"], t: "«Золотой дождь»: ярко-жёлтые кристаллы йодида свинца.", tags: ["осадок", "цвет"] },
    { r: ["HCl", "NaOH"], p: ["NaCl", "H2Op"], eq: "HCl + NaOH → NaCl + H₂O", fx: ["neutral", 2, "#dff6ff"], t: "Нейтрализация: кислота + щёлочь = соль + вода. Раствор нагревается.", tags: ["нейтрализация", "экзо"] },
    { r: ["H2SO4", "NaOH"], p: ["Na2SO4", "H2Op"], eq: "H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O", fx: ["neutral", 2, "#dff6ff"], t: "Нейтрализация серной кислоты щёлочью.", tags: ["нейтрализация", "экзо"] },
  ];
  const DISSOLVE = { CuSO4: "#1f7fff", KMnO4: "#8b1a8f", NaCl: null, KI: null, AgNO3: null, PbNO3: null, NaHCO3: null };

  let cv, g, W = 0, H = 0, open = false, raf = 0, last = 0;
  let contents = [], liquid = null, liquidTarget = null, level = 0, heat = false, shattered = false;
  let info = null, history = [], particles = [], shake = 0, flash = 0, flashColor = "#fff", temp = 22, zap = 0, glowT = 0, glowColor = "#f60";
  let layout = { tiles: [], buttons: [], beaker: null, shelf: null };
  const ptr = { x: -99, y: -99, down: false, held: null, sx: 0, sy: 0, src: "mouse", hover: null };
  let hands = [], lastHand = 0, handPinched = false, ws;

  // ---------------------------------------------------------------- chemistry
  function phOf() {
    let acid = 0, base = 0;
    for (const id of contents) { const ph = S[id].ph; if (ph != null && ph < 7) acid = Math.max(acid, 7 - ph); if (ph != null && ph > 7) base = Math.max(base, ph - 7); }
    return contents.length ? Math.round((7 - acid + base) * 10) / 10 : null;
  }
  function add(id) {
    if (shattered) { say("Колба разбита! Нажми «НОВАЯ КОЛБА»."); return; }
    if (contents.length >= 6) { say("Колба полная. Нажми «ВЫЛИТЬ»."); return; }
    if (!contents.includes(id)) contents.push(id);
    burst(beakerTop(), 14, S[id].c, "drop");
    if (S[id].st === "l") level = Math.min(1, level + 0.22);
    if (S[id].st === "s" && level > 0 && DISSOLVE[id] !== undefined && DISSOLVE[id]) liquidTarget = DISSOLVE[id];
    updateLiquid();
    react(null);
  }
  function updateLiquid() {
    const l = contents.filter((id) => S[id].st === "l");
    if (!l.length && level === 0) return;
    if (contents.includes("PHEN") && (phOf() || 7) > 8.2) { liquidTarget = "#ff4fb8"; return; }
    if (!liquidTarget || !liquid) {
      const c = l.length ? S[l[l.length - 1]].c : "#7cc6ff";
      liquidTarget = contents.includes("CuSO4") ? "#1f7fff" : contents.includes("KMnO4") ? "#8b1a8f" : c;
    }
  }
  function react(trigger) {
    for (const rule of R) {
      if (!rule.r.every((id) => contents.includes(id))) continue;
      const need = rule.need;
      const ok = !need || (need === "heat" && heat) || (need === "spark" && trigger === "spark") ||
                 (need === "fire" && (heat || trigger === "spark"));
      if (!ok) continue;
      contents = contents.filter((id) => !rule.r.includes(id)).concat(rule.p.filter((p) => !contents.includes(p)));
      if (rule.p.some((p) => S[p].st === "l")) level = Math.max(level, 0.3);
      info = rule; history.unshift(rule.eq); history = history.slice(0, 6);
      effect(rule);
      setTimeout(() => react(null), 900);   // products may react further (e.g. H2 + O2 with heat)
      return true;
    }
    if (trigger === "spark") say(contents.length ? "Искра… но эти вещества от неё не реагируют." : "Искра в пустой колбе.");
    else if (contents.length >= 2 && !info) say("Пока ничего не происходит. Попробуй нагреть 🔥 или дать искру ⚡.");
    return false;
  }
  function effect(rule) {
    const [type, power, color] = rule.fx;
    const top = beakerTop(), b = layout.beaker;
    temp = Math.max(temp, 22 + power * (type === "thermite" ? 500 : 40));
    if (rule.liquid) liquidTarget = rule.liquid;
    if (type === "explode") {
      shake = 8 + power * 7; flash = 0.35 + power * 0.12; flashColor = color;
      burst(top, 60 + power * 40, color, "fire"); burst(top, 30 + power * 15, "#bbbbbb", "smoke");
      burst(top, power * 18, "#cfe9ff", "shard"); ring(top, color, power);
      if (power >= 4) { shattered = true; level = 0; contents = []; liquid = null; liquidTarget = null; }
      else liquidTarget = "#eef6ff";
    } else if (type === "fire") { burst(top, 120 * power, color, "flame"); flash = 0.15; flashColor = color; }
    else if (type === "thermite") { burst(top, 400, "#ffb347", "spark"); burst(top, 200, "#ff7a1f", "flame"); shake = 18; flash = 0.6; flashColor = "#ffd9a0"; glowT = 4; glowColor = "#ff6a00"; }
    else if (type === "flash") { flash = 1; flashColor = "#ffffff"; burst(top, 160, "#ffffff", "flame"); glowT = 2.5; glowColor = "#ffffff"; }
    else if (type === "glow") { glowT = 4; glowColor = color; burst(top, 40, color, "spark"); }
    else if (type === "bubbles") { bubbleT = 4 + power; bubbleRate = power * 6; }
    else if (type === "foam") { foamT = 3 + power; level = Math.min(1, level + 0.3); }
    else if (type === "precip") { precip(color, 90 * power); liquidTarget = mix(liquid || "#7cc6ff", color, 0.35); }
    else if (type === "color") { liquidTarget = color; burst({ x: b.x + b.w / 2, y: b.y + b.h * 0.6 }, 40, color, "swirl"); }
    else if (type === "neutral") { liquidTarget = contents.includes("PHEN") ? "#f4f4ff" : color; bubbleT = 1.5; bubbleRate = 4; }
    if (!["explode", "flash"].includes(type) && contents.includes("PHEN") && (phOf() || 7) <= 8.2) liquidTarget = liquidTarget || "#eef";
  }
  let bubbleT = 0, bubbleRate = 0, foamT = 0;
  function say(t) { info = { eq: "", t, tags: [] }; }
  function empty() { contents = []; level = 0; liquid = liquidTarget = null; heat = false; temp = 22; info = null; shattered = false; particles = []; }

  // ---------------------------------------------------------------- particles
  function burst(p, n, color, kind) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = Math.random();
      const P = { x: p.x + (Math.random() - 0.5) * 30, y: p.y, life: 1, color, kind, r: 2 + Math.random() * 4 };
      if (kind === "fire") { P.vx = Math.cos(a) * sp * 520; P.vy = Math.sin(a) * sp * 520 - 120; P.r = 4 + Math.random() * 10; P.decay = 1.4; }
      else if (kind === "flame") { P.vx = (Math.random() - 0.5) * 120; P.vy = -120 - Math.random() * 260; P.r = 5 + Math.random() * 12; P.decay = 1.2 + Math.random(); }
      else if (kind === "spark") { P.vx = Math.cos(a) * (150 + sp * 500); P.vy = -Math.abs(Math.sin(a)) * (200 + sp * 500); P.g = 900; P.r = 1.5 + Math.random() * 2; P.decay = 0.7 + Math.random() * 0.6; }
      else if (kind === "smoke") { P.vx = (Math.random() - 0.5) * 140; P.vy = -40 - Math.random() * 120; P.r = 14 + Math.random() * 26; P.decay = 0.45; }
      else if (kind === "shard") { P.vx = Math.cos(a) * (200 + sp * 600); P.vy = -Math.abs(Math.sin(a)) * 500; P.g = 1200; P.rot = Math.random() * 6; P.vr = (Math.random() - 0.5) * 20; P.r = 4 + Math.random() * 8; P.decay = 0.5; }
      else if (kind === "drop") { P.vx = (Math.random() - 0.5) * 160; P.vy = -Math.random() * 200; P.g = 900; P.decay = 1.6; }
      else if (kind === "swirl") { P.vx = Math.cos(a) * 60; P.vy = Math.sin(a) * 60; P.decay = 0.6; P.r = 6 + Math.random() * 8; }
      particles.push(P);
    }
  }
  function ring(p, color, power) { particles.push({ x: p.x, y: p.y, kind: "ring", color, life: 1, r: 10, vr: 500 + power * 260, decay: 1.3, vx: 0, vy: 0 }); }
  function precip(color, n) {
    const b = layout.beaker;
    for (let i = 0; i < n; i++) particles.push({ x: b.x + b.w * (0.15 + Math.random() * 0.7), y: liquidY() + Math.random() * 20, vx: (Math.random() - 0.5) * 10,
      vy: 20 + Math.random() * 50, kind: "precip", color, r: 1.5 + Math.random() * 2.5, life: 1, decay: 0.05, floor: b.y + b.h - 8 - Math.random() * 10 });
  }
  function step(dt) {
    const b = layout.beaker;
    if (bubbleT > 0 && level > 0) { bubbleT -= dt;
      for (let i = 0; i < bubbleRate * dt * 10; i++) particles.push({ x: b.x + b.w * (0.15 + Math.random() * 0.7), y: b.y + b.h - 10, vx: (Math.random() - 0.5) * 20,
        vy: -60 - Math.random() * 120, kind: "bubble", color: "#fff", r: 2 + Math.random() * 4, life: 1, decay: 0.3, top: liquidY() }); }
    if (foamT > 0) { foamT -= dt;
      for (let i = 0; i < 8; i++) particles.push({ x: b.x + b.w * (0.2 + Math.random() * 0.6), y: b.y + 6, vx: (Math.random() - 0.5) * 240, vy: -80 - Math.random() * 220,
        g: 300, kind: "foam", color: info && info.fx ? info.fx[2] : "#fff", r: 8 + Math.random() * 14, life: 1, decay: 0.35 }); }
    if (heat && level > 0 && Math.random() < 0.3) particles.push({ x: b.x + b.w * (0.2 + Math.random() * 0.6), y: b.y + b.h - 10, vx: 0, vy: -40 - Math.random() * 60,
      kind: "bubble", color: "#fff", r: 1.5 + Math.random() * 2, life: 1, decay: 0.4, top: liquidY() });
    for (const p of particles) {
      p.life -= (p.decay || 1) * dt;
      if (p.kind === "ring") { p.r += p.vr * dt; continue; }
      if (p.g) p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.rot != null) p.rot += p.vr * dt;
      if (p.kind === "bubble" && p.y < p.top) p.life = 0;
      if (p.kind === "precip" && p.y > p.floor) { p.y = p.floor; p.vy = 0; p.vx = 0; }
      if (p.kind === "flame" || p.kind === "smoke") p.vx *= 0.98;
    }
    particles = particles.filter((p) => p.life > 0);
    if (particles.length > 4000) particles.splice(0, particles.length - 4000);
    shake *= Math.pow(0.02, dt); flash *= Math.pow(0.01, dt); zap = Math.max(0, zap - dt);
    glowT = Math.max(0, glowT - dt);
    temp += ((heat ? 95 : 22) - temp) * Math.min(1, dt * (heat ? 0.25 : 0.12));
    if (liquidTarget) liquid = liquid ? mix(liquid, liquidTarget, Math.min(1, dt * 1.5)) : liquidTarget;
  }

  // ---------------------------------------------------------------- drawing
  function mix(a, b, t) {
    const pa = hex(a), pb = hex(b);
    return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
  }
  function hex(c) { c = c.replace("#", ""); if (c.length === 3) c = c.split("").map((x) => x + x).join(""); return [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16)); }
  const beakerTop = () => ({ x: layout.beaker.x + layout.beaker.w / 2, y: layout.beaker.y + 10 });
  const liquidY = () => layout.beaker.y + layout.beaker.h * (1 - Math.max(0.08, level) * 0.82);

  function doLayout() {
    const shelfW = Math.min(390, Math.max(270, W * 0.3)), cols = 3, pad = 12, top = 70;
    const tw = (shelfW - pad * (cols + 1)) / cols, th = Math.min(64, (H - top - 20) / Math.ceil(SHELF.length / cols) - pad);
    layout.shelf = { x: 0, y: top, w: shelfW, h: H - top };
    layout.tiles = SHELF.map((id, i) => ({ id, x: pad + (i % cols) * (tw + pad), y: top + Math.floor(i / cols) * (th + pad), w: tw, h: th }));
    const infoW = Math.min(380, W * 0.28);
    const cx = shelfW + (W - shelfW - infoW) / 2, bw = Math.min(300, (W - shelfW - infoW) * 0.55), bh = Math.min(360, H * 0.46);
    layout.beaker = { x: cx - bw / 2, y: H * 0.36, w: bw, h: bh };
    layout.info = { x: W - infoW - 16, y: top, w: infoW, h: H - top - 20 };
    const labels = [["heat", heat ? "🔥 НАГРЕВ: ВКЛ" : "🔥 НАГРЕВ"], ["spark", "⚡ ИСКРА"], ["empty", shattered ? "🧪 НОВАЯ КОЛБА" : "🧪 ВЫЛИТЬ"],
                    ["ask", "✨ СПРОСИТЬ ULTRON"], ["close", "✕ ЗАКРЫТЬ"]];
    let x = shelfW + 16;
    g.font = "600 12px Bahnschrift, Segoe UI";
    layout.buttons = labels.map(([id, label]) => { const w = g.measureText(label).width + 28, b = { id, label, x, y: 16, w, h: 36 }; x += w + 8; return b; });
  }
  function draw() {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    const dpr = cv.width / W;
    g.scale(dpr, dpr);
    if (shake > 0.5) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    // background grid
    g.fillStyle = "#05060a"; g.fillRect(-50, -50, W + 100, H + 100);
    g.strokeStyle = "rgba(255,42,42,.06)"; g.lineWidth = 1;
    for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // title
    g.fillStyle = "#ff3b3b"; g.font = "700 15px Bahnschrift, Segoe UI"; g.fillText("⚗  ULTRON · ХИМ-ЛАБОРАТОРИЯ", 16, 40);
    drawShelf(); drawButtons(); drawBench(); drawParticles(); drawInfo(); drawHeld(); drawHand(); drawPointer();
    g.restore();
    if (flash > 0.01) { g.save(); g.globalAlpha = Math.min(1, flash); g.fillStyle = flashColor; g.fillRect(0, 0, cv.width, cv.height); g.restore(); }
  }
  function panel(x, y, w, h, hot) {
    g.fillStyle = hot ? "rgba(255,42,42,.16)" : "rgba(16,19,26,.85)"; g.strokeStyle = hot ? "#ff3b3b" : "rgba(255,255,255,.08)";
    g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h - 8); g.lineTo(x + w - 8, y + h); g.lineTo(x, y + h); g.lineTo(x, y + 8); g.closePath(); g.fill(); g.stroke();
  }
  function drawShelf() {
    for (const t of layout.tiles) {
      const s = S[t.id], hot = ptr.hover === t.id, used = contents.includes(t.id);
      panel(t.x, t.y, t.w, t.h, hot);
      g.save(); g.shadowColor = s.c; g.shadowBlur = hot ? 18 : 8;
      g.fillStyle = s.c; g.beginPath(); g.arc(t.x + 16, t.y + t.h / 2, 7, 0, 7); g.fill(); g.restore();
      g.fillStyle = "#fff"; g.font = "700 15px Bahnschrift, Segoe UI"; g.fillText(s.f, t.x + 30, t.y + t.h / 2 - 2);
      g.fillStyle = "#8a93a0"; g.font = "11px Segoe UI"; g.fillText(fit(s.n, t.w - 34), t.x + 30, t.y + t.h / 2 + 14);
      if (used) { g.fillStyle = "#34d399"; g.fillText("●", t.x + t.w - 14, t.y + 14); }
    }
  }
  function fit(t, w) { while (g.measureText(t).width > w && t.length > 3) t = t.slice(0, -2) + "…"; return t; }
  function drawButtons() {
    for (const b of layout.buttons) {
      const hot = ptr.hover === "btn:" + b.id, on = b.id === "heat" && heat;
      panel(b.x, b.y, b.w, b.h, hot || on);
      g.fillStyle = on ? "#ffb02e" : "#e4e8ee"; g.font = "600 12px Bahnschrift, Segoe UI"; g.fillText(b.label, b.x + 14, b.y + 23);
    }
  }
  function drawBench() {
    const b = layout.beaker, ly = liquidY(), t = performance.now() / 1000;
    // bench
    g.fillStyle = "rgba(255,42,42,.08)"; g.fillRect(layout.shelf.w + 10, b.y + b.h + 70, layout.info.x - layout.shelf.w - 20, 3);
    // burner
    const bx = b.x + b.w / 2;
    g.fillStyle = "#1a1d24"; g.fillRect(bx - 34, b.y + b.h + 34, 68, 36); g.fillStyle = "#2a2f38"; g.fillRect(bx - 10, b.y + b.h + 6, 20, 30);
    if (heat) {
      g.save(); g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) {
        const fh = 28 + Math.sin(t * 20 + i) * 6;
        const gr = g.createRadialGradient(bx, b.y + b.h + 2, 2, bx, b.y + b.h - fh / 2, fh);
        gr.addColorStop(0, "rgba(120,170,255,.9)"); gr.addColorStop(0.5, "rgba(80,120,255,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.beginPath(); g.ellipse(bx, b.y + b.h - fh / 3, 12, fh, 0, 0, 7); g.fill();
      }
      g.restore();
    }
    // glow behind
    if (glowT > 0) { g.save(); g.globalCompositeOperation = "lighter"; const gr = g.createRadialGradient(bx, b.y + b.h * 0.7, 10, bx, b.y + b.h * 0.7, b.w);
      gr.addColorStop(0, glowColor); gr.addColorStop(1, "rgba(0,0,0,0)"); g.globalAlpha = Math.min(1, glowT / 2) * (0.6 + Math.sin(t * 12) * 0.2); g.fillStyle = gr;
      g.fillRect(b.x - b.w, b.y - b.h, b.w * 3, b.h * 3); g.restore(); }
    // liquid
    const hot = ptr.held && ptr.hover === "beaker";
    if (!shattered && level > 0 && liquid) {
      g.save(); clipBeaker(b);
      const gr = g.createLinearGradient(0, ly, 0, b.y + b.h); gr.addColorStop(0, liquid + "cc"); gr.addColorStop(1, liquid + "ff");
      g.fillStyle = gr; g.beginPath(); g.moveTo(b.x - 10, b.y + b.h + 10);
      for (let x = b.x - 10; x <= b.x + b.w + 10; x += 8) g.lineTo(x, ly + Math.sin(x / 18 + t * 3) * (2 + (heat ? 2 : 0) + (bubbleT > 0 ? 3 : 0)));
      g.lineTo(b.x + b.w + 10, b.y + b.h + 10); g.closePath(); g.fill(); g.restore();
    }
    // solids sitting at the bottom
    const solids = contents.filter((id) => S[id].st === "s");
    solids.forEach((id, i) => { g.fillStyle = S[id].c; g.beginPath(); g.ellipse(b.x + b.w * (0.3 + i * 0.12), b.y + b.h - 12, 14, 6, 0, 0, 7); g.fill(); });
    // gas haze
    const gases = contents.filter((id) => S[id].st === "g");
    gases.forEach((id, i) => { g.save(); g.globalCompositeOperation = "lighter"; const cy = ly - 40 - i * 26 + Math.sin(t * 1.5 + i) * 6;
      const gr = g.createRadialGradient(b.x + b.w / 2, cy, 4, b.x + b.w / 2, cy, b.w * 0.42); gr.addColorStop(0, S[id].c + "40"); gr.addColorStop(1, S[id].c + "00");
      g.fillStyle = gr; g.fillRect(b.x, cy - b.w * 0.42, b.w, b.w * 0.84); g.restore(); });
    // glass
    g.save(); g.lineWidth = 3; g.strokeStyle = shattered ? "rgba(255,120,120,.5)" : hot ? "#ff3b3b" : "rgba(200,225,255,.55)";
    g.shadowColor = hot ? "#ff3b3b" : "rgba(160,210,255,.5)"; g.shadowBlur = hot ? 20 : 10;
    beakerPath(b); g.stroke(); g.restore();
    if (shattered) { g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) { g.beginPath(); let x = b.x + b.w * (0.1 + i * 0.13), y = b.y + 20; g.moveTo(x, y);
        for (let k = 0; k < 5; k++) { x += (Math.sin(i * 7 + k * 3) * 18); y += b.h / 6; g.lineTo(x, y); } g.stroke(); } }
    // measurement marks
    g.strokeStyle = "rgba(200,225,255,.25)"; g.lineWidth = 1;
    for (let i = 1; i < 5; i++) { const y = b.y + b.h * (i / 5); g.beginPath(); g.moveTo(b.x + 6, y); g.lineTo(b.x + 22, y); g.stroke(); }
    // readouts under the flask
    const ph = phOf();
    g.font = "600 12px Cascadia Mono, Consolas"; g.fillStyle = "#9aa6b4";
    g.fillText(`T ${Math.round(temp)}°C`, b.x, b.y + b.h + 96);
    g.fillText(`pH ${ph == null ? "—" : ph}`, b.x + b.w / 2 - 20, b.y + b.h + 96);
    g.fillText(`${contents.length}/6`, b.x + b.w - 30, b.y + b.h + 96);
    // what is inside
    let x = b.x - 40; g.font = "600 12px Bahnschrift, Segoe UI";
    for (const id of contents) { const w = g.measureText(S[id].f).width + 18; panel(x, b.y - 46, w, 24, false); g.fillStyle = S[id].c; g.fillText(S[id].f, x + 9, b.y - 29); x += w + 6; }
    if (zap > 0) { g.save(); g.strokeStyle = "#cfe9ff"; g.shadowColor = "#7fc8ff"; g.shadowBlur = 20; g.lineWidth = 2.5; g.beginPath();
      let zx = b.x + b.w / 2 - 40, zy = b.y - 10; g.moveTo(zx, zy); for (let i = 0; i < 6; i++) { zx += 14; zy += (Math.random() - 0.5) * 40 + 8; g.lineTo(zx, zy); } g.stroke(); g.restore(); }
    if (!contents.length && !shattered) { g.fillStyle = "#6b7380"; g.font = "13px Segoe UI"; g.textAlign = "center";
      g.fillText("Перетащи вещество в колбу", b.x + b.w / 2, b.y + b.h / 2); g.textAlign = "left"; }
  }
  function beakerPath(b) {
    g.beginPath(); g.moveTo(b.x - 6, b.y); g.lineTo(b.x, b.y + 8); g.lineTo(b.x, b.y + b.h - 14); g.quadraticCurveTo(b.x, b.y + b.h, b.x + 14, b.y + b.h);
    g.lineTo(b.x + b.w - 14, b.y + b.h); g.quadraticCurveTo(b.x + b.w, b.y + b.h, b.x + b.w, b.y + b.h - 14); g.lineTo(b.x + b.w, b.y + 8); g.lineTo(b.x + b.w + 6, b.y);
  }
  function clipBeaker(b) { g.beginPath(); g.rect(b.x + 2, b.y, b.w - 4, b.h - 2); g.clip(); }
  function drawParticles() {
    g.save();
    for (const p of particles) {
      const a = Math.max(0, Math.min(1, p.life));
      if (p.kind === "ring") { g.globalAlpha = a; g.strokeStyle = p.color; g.lineWidth = 6 * a; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.stroke(); continue; }
      if (p.kind === "smoke") { g.globalCompositeOperation = "source-over"; g.globalAlpha = a * 0.25; g.fillStyle = "#777"; g.beginPath(); g.arc(p.x, p.y, p.r * (2 - a), 0, 7); g.fill(); continue; }
      if (p.kind === "shard") { g.globalCompositeOperation = "source-over"; g.globalAlpha = a; g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        g.fillStyle = "rgba(200,230,255,.7)"; g.beginPath(); g.moveTo(0, -p.r); g.lineTo(p.r * 0.6, p.r); g.lineTo(-p.r * 0.5, p.r * 0.3); g.closePath(); g.fill(); g.restore(); continue; }
      if (p.kind === "bubble") { g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.7; g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.stroke(); continue; }
      if (p.kind === "foam") { g.globalCompositeOperation = "source-over"; g.globalAlpha = a; g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); continue; }
      if (p.kind === "precip") { g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.95; g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); continue; }
      g.globalCompositeOperation = "lighter"; g.globalAlpha = a;
      const r = p.kind === "flame" || p.kind === "fire" ? p.r * (0.5 + a) : p.r;
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, "#fff"); gr.addColorStop(0.3, p.color); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
    }
    g.restore();
  }
  function wrap(text, x, y, w, lh) {
    const words = text.split(" "); let line = "";
    for (const word of words) { if (g.measureText(line + word).width > w && line) { g.fillText(line, x, y); y += lh; line = ""; } line += word + " "; }
    g.fillText(line, x, y); return y + lh;
  }
  function drawInfo() {
    const r = layout.info; panel(r.x, r.y, r.w, r.h, false);
    let y = r.y + 30; const x = r.x + 18, w = r.w - 36;
    g.fillStyle = "#ff3b3b"; g.font = "700 12px Bahnschrift, Segoe UI"; g.fillText("РЕАКЦИЯ", x, y); y += 26;
    if (!info) { g.fillStyle = "#6b7380"; g.font = "13px Segoe UI";
      y = wrap("Добавь 2 вещества в колбу. Некоторым реакциям нужен нагрев 🔥 или искра ⚡. Попробуй: Na + H₂O, сода + уксус, H₂O₂ + KI, AgNO₃ + NaCl, Al + Fe₂O₃ + нагрев.", x, y, w, 19); }
    else {
      if (info.eq) { g.fillStyle = "#fff"; g.font = "700 16px Cascadia Mono, Consolas"; y = wrap(info.eq, x, y, w, 22) + 6; }
      g.fillStyle = "#cfd5dd"; g.font = "13px Segoe UI"; y = wrap(info.t, x, y, w, 19) + 6;
      let tx = x; g.font = "600 11px Bahnschrift, Segoe UI";
      for (const tag of info.tags || []) { const tw = g.measureText(tag).width + 16; panel(tx, y - 14, tw, 22, false); g.fillStyle = "#ffb02e"; g.fillText(tag, tx + 8, y + 1); tx += tw + 6; }
      y += 26;
    }
    if (history.length) { g.fillStyle = "#ff3b3b"; g.font = "700 12px Bahnschrift, Segoe UI"; g.fillText("ЖУРНАЛ", x, y + 10); y += 30;
      g.font = "12px Cascadia Mono, Consolas"; g.fillStyle = "#8a93a0"; for (const h of history) { y = wrap(h, x, y, w, 17) + 3; if (y > r.y + r.h - 40) break; } }
    g.fillStyle = "#4b5260"; g.font = "11px Segoe UI";
    wrap("Виртуальная лаборатория для учёбы. Не повторяй опыты с настоящими веществами без учителя и защиты.", x, r.y + r.h - 34, w, 15);
  }
  function drawHeld() {
    if (!ptr.held) return;
    const s = S[ptr.held]; g.save(); g.globalAlpha = 0.9; g.shadowColor = s.c; g.shadowBlur = 24;
    g.fillStyle = s.c; g.beginPath(); g.arc(ptr.x, ptr.y, 20, 0, 7); g.fill(); g.restore();
    g.fillStyle = "#05060a"; g.font = "700 12px Bahnschrift, Segoe UI"; g.textAlign = "center"; g.fillText(s.f, ptr.x, ptr.y + 4); g.textAlign = "left";
  }
  const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  function drawHand() {
    if (!hands.length || performance.now() - lastHand > 600) return;
    const lm = hands[0].lm, P = (p) => [mapX(p[0]), mapY(p[1])];
    g.save(); g.globalAlpha = 0.35; g.strokeStyle = "#ff3b3b"; g.lineWidth = 2; g.beginPath();
    for (const [a, b] of BONES) { const A = P(lm[a]), B = P(lm[b]); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); } g.stroke(); g.restore();
  }
  function drawPointer() {
    if (ptr.src !== "hand" || performance.now() - lastHand > 600) return;
    g.save(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.shadowColor = "#ff3b3b"; g.shadowBlur = 14;
    g.beginPath(); g.arc(ptr.x, ptr.y, handPinched ? 9 : 16, 0, 7); handPinched ? (g.fillStyle = "#ff3b3b", g.fill()) : g.stroke(); g.restore();
  }

  // ---------------------------------------------------------------- input (mouse + hand)
  const inside = (r, x, y) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  function hit(x, y) {
    for (const t of layout.tiles) if (inside(t, x, y)) return t.id;
    for (const b of layout.buttons) if (inside(b, x, y)) return "btn:" + b.id;
    const b = layout.beaker; if (inside({ x: b.x - 40, y: b.y - 60, w: b.w + 80, h: b.h + 80 }, x, y)) return "beaker";
    return null;
  }
  function press(x, y) { ptr.down = true; ptr.sx = x; ptr.sy = y; const h = hit(x, y); if (h && !h.startsWith("btn:") && h !== "beaker") ptr.held = h; }
  function release(x, y) {
    const h = hit(x, y), moved = Math.hypot(x - ptr.sx, y - ptr.sy) > 8;
    if (ptr.held) { if (h === "beaker" || (!moved && h === ptr.held)) add(ptr.held); }
    else if (h && h.startsWith("btn:") && hit(ptr.sx, ptr.sy) === h) button(h.slice(4));
    ptr.down = false; ptr.held = null;
  }
  function button(id) {
    if (id === "heat") { heat = !heat; if (heat) setTimeout(() => react(null), 600); }
    else if (id === "spark") { zap = 0.35; burst(beakerTop(), 25, "#cfe9ff", "spark"); react("spark"); }
    else if (id === "empty") empty();
    else if (id === "close") window.ultronLab.hide();
    else if (id === "ask") {
      const q = info && info.eq ? `Объясни простыми словами химическую реакцию ${info.eq}: что происходит и почему.`
        : `В моей виртуальной колбе: ${contents.map((c) => S[c].f).join(", ") || "пусто"}. Что можно с этим сделать?`;
      window.ultronLab.hide();
      if (window.ultronAsk) window.ultronAsk(q);
    }
  }
  const mapX = (v) => Math.max(0, Math.min(1, (v - 0.12) / 0.76)) * W;
  const mapY = (v) => Math.max(0, Math.min(1, (v - 0.12) / 0.76)) * H;
  const smooth = { x: null, y: null, frozen: 0 };
  function onHands(list) {
    hands = list; if (!list.length) { if (handPinched) { handPinched = false; release(ptr.x, ptr.y); } return; }
    lastHand = performance.now(); ptr.src = "hand";
    const lm = list[0].lm, size = Math.hypot(lm[0][0] - lm[9][0], lm[0][1] - lm[9][1]) || 1e-3;
    const pin = Math.hypot(lm[4][0] - lm[8][0], lm[4][1] - lm[8][1]) / size;
    const tx = mapX((lm[4][0] + lm[8][0]) / 2), ty = mapY((lm[4][1] + lm[8][1]) / 2);
    if (smooth.x == null) { smooth.x = tx; smooth.y = ty; }
    const sp = Math.hypot(tx - smooth.x, ty - smooth.y), a = Math.min(0.85, 0.18 + sp / 260);   // adaptive: steady when still, quick when moving
    if (performance.now() > smooth.frozen) { smooth.x += (tx - smooth.x) * a; smooth.y += (ty - smooth.y) * a; }
    ptr.x = smooth.x; ptr.y = smooth.y; ptr.hover = hit(ptr.x, ptr.y);
    const now = pin < (handPinched ? 0.48 : 0.3);
    if (now && !handPinched) { handPinched = true; smooth.frozen = performance.now() + 160; press(ptr.x, ptr.y); }
    else if (!now && handPinched) { handPinched = false; release(ptr.x, ptr.y); }
  }
  function connect() {
    if (ws && ws.readyState <= 1) return;
    try { ws = new WebSocket(`ws://${LINK}/ui`); } catch (e) { return; }
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "hands" && open && (m.mode === "scene" || !m.hands.length)) onHands(m.hands); };
    ws.onclose = () => { if (open) setTimeout(connect, 1500); };
  }
  function frame(t) {
    if (!open) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    doLayout(); step(dt); draw();
    raf = requestAnimationFrame(frame);
  }
  function resize() {
    if (!cv) return;
    W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
  }
  function init() {
    if (cv) return;
    cv = document.getElementById("labCanvas"); g = cv.getContext("2d");
    resize(); addEventListener("resize", resize);
    cv.addEventListener("pointermove", (e) => { ptr.src = "mouse"; ptr.x = e.clientX; ptr.y = e.clientY; ptr.hover = hit(ptr.x, ptr.y); });
    cv.addEventListener("pointerdown", (e) => { ptr.src = "mouse"; press(e.clientX, e.clientY); });
    cv.addEventListener("pointerup", (e) => release(e.clientX, e.clientY));
  }

  window.ultronLab = {
    show() { document.getElementById("lab").classList.remove("hidden"); init(); doLayout(); open = true; connect(); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); },
    hide() { open = false; document.getElementById("lab").classList.add("hidden"); cancelAnimationFrame(raf); ptr.held = null; },
    add, button, contents: () => contents.slice(), info: () => info, layout: () => ({ ...layout, W, H }), feedHands: (h) => onHands(h),
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) window.ultronLab.hide(); });
})();
