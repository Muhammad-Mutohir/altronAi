// Ultron 3D chemistry lab. Grab jars from holographic shelves (mouse, or your hand through the phone
// camera), pour them into a 3D flask, heat it, spark it - and watch real textbook reactions happen in 3D
// (fizz, fire, colour, precipitate, foam, explosions). Loaded by index.html; three.js and hand data come
// from Ultron Link (127.0.0.1:8766).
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
    Ca: { f: "Ca", n: "Кальций", c: "#e9e4d8", st: "s" },
    Na2CO3: { f: "Na₂CO₃", n: "Сода кальцинир.", c: "#f4f4f4", st: "s", ph: 11 },
    FeCl3: { f: "FeCl₃", n: "Хлорид железа(III)", c: "#c97a1a", st: "s", ph: 3 },
    KSCN: { f: "KSCN", n: "Роданид калия", c: "#f2f2f2", st: "s" },
    NH3: { f: "NH₃", n: "Нашатырь (аммиак)", c: "#e9f3ff", st: "l", ph: 11 },
    I2: { f: "I₂", n: "Йод", c: "#5a2a5a", st: "s" },
    STARCH: { f: "Крахмал", n: "Крахмал", c: "#fffdf2", st: "s" },
    LUMINOL: { f: "Люминол", n: "Люминол", c: "#f0f0c8", st: "s", ph: 11 },
    C2H5OH: { f: "C₂H₅OH", n: "Спирт", c: "#f2f8ff", st: "l" },
    BaCl2: { f: "BaCl₂", n: "Хлорид бария", c: "#f4f4f4", st: "s" },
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
    CaOH2: { f: "Ca(OH)₂", n: "Известковая вода", c: "#f4f4f4", st: "l", ph: 12 }, FeSCN: { f: "Fe(SCN)₃", n: "Роданид железа", c: "#8b0000", st: "l" },
    FeOH3: { f: "Fe(OH)₃↓", n: "Гидроксид железа", c: "#8b4513", st: "s" }, IodStarch: { f: "I₂·крахмал", n: "Йод-крахмал", c: "#1a1050", st: "l" },
    BaSO4: { f: "BaSO₄↓", n: "Сульфат бария", c: "#ffffff", st: "s" }, CuNH3: { f: "[Cu(NH₃)₄]²⁺", n: "Аммиакат меди", c: "#1a2bff", st: "l" },
    NH4Cl: { f: "NH₄Cl", n: "Хлорид аммония", c: "#ffffff", st: "s" }, AgI: { f: "AgI↓", n: "Йодид серебра", c: "#f3e27a", st: "s" },
    MgAc: { f: "(CH₃COO)₂Mg", n: "Ацетат магния", c: "#eef", st: "l" }, KCl: { f: "KCl", n: "Хлорид калия", c: "#eef", st: "l" },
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
  R.push(
    { r: ["Ca", "H2O"], p: ["CaOH2", "H2"], eq: "Ca + 2H₂O → Ca(OH)₂ + H₂↑", fx: ["bubbles", 3, "#ffffff"], t: "Кальций тонет и бурно выделяет водород. Получается известковая вода.", tags: ["газ", "экзо"] },
    { r: ["Ca", "HCl"], p: ["CaCl2", "H2"], eq: "Ca + 2HCl → CaCl₂ + H₂↑", fx: ["bubbles", 4, "#ffffff"], t: "Кальций в кислоте реагирует очень бурно.", tags: ["газ", "кислота"] },
    { r: ["Na2CO3", "HCl"], p: ["NaCl", "CO2", "H2Op"], eq: "Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂↑", fx: ["bubbles", 4, "#ffffff"], t: "Карбонат + кислота = шипение углекислого газа.", tags: ["газ", "кислота"] },
    { r: ["Na2CO3", "CH3COOH"], p: ["NaAc", "CO2", "H2Op"], eq: "Na₂CO₃ + 2CH₃COOH → 2CH₃COONa + H₂O + CO₂↑", fx: ["foam", 2, "#ffffff"], t: "Кальцинированная сода с уксусом даёт пену.", tags: ["газ", "пена"] },
    { r: ["FeCl3", "KSCN"], p: ["FeSCN", "KCl"], eq: "FeCl₃ + 3KSCN → Fe(SCN)₃ + 3KCl", fx: ["color", 3, "#8b0000"], liquid: "#8b0000", t: "«Кровь из воды»: раствор мгновенно становится кроваво-красным. Так находят железо в растворе.", tags: ["цвет"] },
    { r: ["FeCl3", "NaOH"], p: ["FeOH3", "NaCl"], eq: "FeCl₃ + 3NaOH → Fe(OH)₃↓ + 3NaCl", fx: ["precip", 3, "#8b4513"], t: "Бурый осадок гидроксида железа — это почти ржавчина.", tags: ["осадок", "цвет"] },
    { r: ["I2", "STARCH"], p: ["IodStarch"], eq: "I₂ + крахмал → синий комплекс", fx: ["color", 3, "#1a1050"], liquid: "#1a1050", t: "Йод окрашивает крахмал в тёмно-синий. Так проверяют, есть ли крахмал в еде.", tags: ["цвет"] },
    { r: ["LUMINOL", "H2O2"], p: ["H2Op"], eq: "люминол + H₂O₂ → свет (хемилюминесценция)", fx: ["glow", 4, "#3a7bff"], liquid: "#2a5bff", t: "Холодный синий свет без огня. Так криминалисты ищут следы крови.", tags: ["свет"] },
    { r: ["C2H5OH", "O2"], need: "spark", p: ["CO2", "H2Op"], eq: "C₂H₅OH + 3O₂ → 2CO₂ + 3H₂O", fx: ["fire", 3, "#4f7dff"], t: "Пары спирта с кислородом вспыхивают голубым пламенем.", tags: ["огонь", "экзо"] },
    { r: ["C2H5OH"], need: "fire", p: ["CO2", "H2Op"], eq: "C₂H₅OH + 3O₂ (воздух) → 2CO₂ + 3H₂O", fx: ["fire", 2, "#4f7dff"], t: "Спирт горит почти невидимым голубым пламенем.", tags: ["огонь"] },
    { r: ["BaCl2", "H2SO4"], p: ["BaSO4", "HClp"], eq: "BaCl₂ + H₂SO₄ → BaSO₄↓ + 2HCl", fx: ["precip", 4, "#ffffff"], t: "Молочно-белый осадок. Сульфат бария пьют перед рентгеном желудка.", tags: ["осадок"] },
    { r: ["BaCl2", "CuSO4"], p: ["BaSO4", "CuCl2x"], eq: "BaCl₂ + CuSO₄ → BaSO₄↓ + CuCl₂", fx: ["precip", 3, "#ffffff"], t: "Белый осадок в голубом растворе.", tags: ["осадок"] },
    { r: ["CuSO4", "NH3"], p: ["CuNH3"], eq: "CuSO₄ + 4NH₃ → [Cu(NH₃)₄]SO₄", fx: ["color", 3, "#1a2bff"], liquid: "#1a2bff", t: "Голубой раствор становится насыщенно-синим, как чернила.", tags: ["цвет"] },
    { r: ["NH3", "HCl"], p: ["NH4Cl"], eq: "NH₃ + HCl → NH₄Cl", fx: ["smoke", 4, "#ffffff"], t: "«Дым без огня»: два газа встречаются и превращаются в белый дым из крошечных кристаллов.", tags: ["дым"] },
    { r: ["AgNO3", "KI"], p: ["AgI", "KNO3"], eq: "AgNO₃ + KI → AgI↓ + KNO₃", fx: ["precip", 3, "#f3e27a"], t: "Светло-жёлтый осадок йодида серебра.", tags: ["осадок", "цвет"] },
    { r: ["Mg", "CH3COOH"], p: ["MgAc", "H2"], eq: "Mg + 2CH₃COOH → (CH₃COO)₂Mg + H₂↑", fx: ["bubbles", 2, "#ffffff"], t: "Даже слабая уксусная кислота растворяет магний с пузырьками водорода.", tags: ["газ"] },
  );
  S.CuCl2x = { f: "CuCl₂", n: "Хлорид меди", c: "#2aa0d0", st: "l" };

  // 20 quests, kept between visits
  const QUESTS = [
    ["Первая реакция", "Смешай что угодно, лишь бы реагировало", (r) => true],
    ["Водород!", "Получи газ H₂", (r) => r.p.includes("H2")],
    ["Голубой осадок", "CuSO₄ + NaOH", (r) => r.p.includes("CuOH2")],
    ["Золотой дождь", "Pb(NO₃)₂ + KI", (r) => r.p.includes("PbI2")],
    ["Вулкан", "Сода + уксус", (r) => r.r.includes("NaHCO3")],
    ["Зубная паста слона", "H₂O₂ + KI", (r) => r.eq.includes("(KI)")],
    ["Бабах!", "Устрой любой взрыв", (r) => r.fx[0] === "explode"],
    ["Разбей колбу", "Очень сильный взрыв (Cs + H₂O)", (r) => r.fx[0] === "explode" && r.fx[1] >= 4],
    ["Термит", "Al + Fe₂O₃ + 🔥", (r) => r.eq.includes("Fe₂O₃")],
    ["Кровь из воды", "FeCl₃ + KSCN", (r) => r.p.includes("FeSCN")],
    ["Синий йод", "I₂ + крахмал", (r) => r.p.includes("IodStarch")],
    ["Холодный свет", "Люминол + H₂O₂", (r) => r.r.includes("LUMINOL")],
    ["Синее пламя", "Подожги спирт", (r) => r.r.includes("C2H5OH")],
    ["Дым без огня", "NH₃ + HCl", (r) => r.p.includes("NH4Cl")],
    ["Нейтрализация", "Кислота + щёлочь", (r) => (r.tags || []).includes("нейтрализация")],
    ["Медь из раствора", "Fe + CuSO₄", (r) => r.p.includes("CuM")],
    ["Белый осадок", "BaCl₂ + H₂SO₄ или AgNO₃ + NaCl", (r) => r.p.includes("BaSO4") || r.p.includes("AgCl")],
    ["Цепная реакция", "2 реакции в одной колбе подряд", (r, st) => st.chain >= 2],
    ["Подрывник", "5 взрывов всего", (r, st) => st.booms >= 5],
    ["Великий химик", "15 разных реакций", (r, st) => st.seen.length >= 15],
  ];
  const QS = Object.assign({ done: [], booms: 0, seen: [] }, JSON.parse(localStorage.getItem("ultronLabQuests") || "{}"));
  QS.chain = 0;
  function questCheck(rule) {
    QS.chain++; if (rule.fx[0] === "explode") QS.booms++; if (!QS.seen.includes(rule.eq)) QS.seen.push(rule.eq);
    QUESTS.forEach(([title, , ok], i) => { if (!QS.done.includes(i) && ok(rule, QS)) { QS.done.push(i); setTimeout(() => questToast(title), 600); } });
    localStorage.setItem("ultronLabQuests", JSON.stringify({ done: QS.done, booms: QS.booms, seen: QS.seen })); renderQuests();
  }
  function questToast(title) { const el = document.getElementById("labToast"); el.innerHTML = `🏆 ЗАДАНИЕ ВЫПОЛНЕНО: <b>${title}</b> (${QS.done.length}/${QUESTS.length})`; el.classList.add("on");
    clearTimeout(questToast.t); questToast.t = setTimeout(() => el.classList.remove("on"), 3200); if (window.ultronSfx) window.ultronSfx("win"); }
  function renderQuests() {
    const el = document.getElementById("labQuests"); if (!el) return;
    if (!el.dataset.bound) { el.dataset.bound = 1; if (innerHeight < 860) el.classList.add("min"); el.addEventListener("click", (e) => { if (e.target.tagName === "H3") el.classList.toggle("min"); }); }
    el.innerHTML = `<h3>ЗАДАНИЯ ${QS.done.length}/${QUESTS.length}</h3>` + QUESTS.map(([t, h], i) => `<div class="q ${QS.done.includes(i) ? "ok" : ""}"><b>${QS.done.includes(i) ? "✔" : "○"} ${t}</b><span>${h}</span></div>`).join("");
  }
  const DISSOLVE = { CuSO4: "#1f7fff", KMnO4: "#8b1a8f", NaCl: null, KI: null, AgNO3: null, PbNO3: null, NaHCO3: null, FeCl3: "#c97a1a", I2: "#7a4a1a" };

  // =====================================================================================
  // 3D lab (three.js). Everything you touch is a 3D object: jars on holographic shelves,
  // an Erlenmeyer flask on a tripod over a burner, floating holo buttons.
  // =====================================================================================
  const $ = (id) => document.getElementById(id);
  const ACTIONS = [["heat", "🔥 НАГРЕВ"], ["spark", "⚡ ИСКРА"], ["empty", "🧪 ВЫЛИТЬ"], ["ask", "✨ СПРОСИТЬ ULTRON"]];
  let T = null, renderer, scene, camera, raycaster, raf = 0, open = false, last = 0;
  const cam = { yaw: 0, pitch: 0.3, dist: 11, target: null, shake: 0 };
  let FL, glass, rim, liquid, liquidMat, solids, gasGlow, flame, flaskLight, zapLine, handG, plane;
  let addSys, normSys, liquidCol, liquidTgt, levelShown = 0;
  const jars = [], panels = [], shards = [], rings = [];

  // ---------------------------------------------------------------- chemistry state
  let contents = [], level = 0, heat = false, shattered = false, temp = 22, info = null, history = [];
  let bubbleT = 0, bubbleRate = 0, foamT = 0, glowT = 0, glowColor = "#ff6a00", zapT = 0, flashA = 0;

  function phOf() {
    let acid = 0, base = 0;
    for (const id of contents) { const ph = S[id].ph; if (ph != null && ph < 7) acid = Math.max(acid, 7 - ph); if (ph != null && ph > 7) base = Math.max(base, ph - 7); }
    return contents.length ? Math.round((7 - acid + base) * 10) / 10 : null;
  }
  function add(id) {
    if (shattered) { toast("Колба разбита! Нажми «НОВАЯ КОЛБА»."); return; }
    if (contents.length >= 6) { toast("Колба полная. Нажми «ВЫЛИТЬ»."); return; }
    if (!contents.includes(id)) contents.push(id);
    if (S[id].st === "l") level = Math.min(1, level + 0.22);
    if (S[id].st === "s" && level > 0 && DISSOLVE[id]) setLiquid(DISSOLVE[id]);
    if (!liquidTgt && S[id].st === "l") setLiquid(contents.includes("CuSO4") ? "#1f7fff" : contents.includes("KMnO4") ? "#8b1a8f" : S[id].c);
    if (contents.includes("PHEN") && (phOf() || 7) > 8.2) setLiquid("#ff4fb8");
    syncContents();
    react(null);
  }
  function react(trigger) {
    for (const rule of R) {
      if (!rule.r.every((id) => contents.includes(id))) continue;
      const need = rule.need;
      const ok = !need || (need === "heat" && heat) || (need === "spark" && trigger === "spark") || (need === "fire" && (heat || trigger === "spark"));
      if (!ok) continue;
      contents = contents.filter((id) => !rule.r.includes(id)).concat(rule.p.filter((p) => !contents.includes(p)));
      if (rule.p.some((p) => S[p].st === "l")) level = Math.max(level, 0.3);
      info = rule; history.unshift(rule.eq); history = history.slice(0, 7);
      effect(rule); syncContents(); renderInfo(); questCheck(rule);
      setTimeout(() => react(null), 900);   // products can react further (Na + H2O makes H2; add O2 + spark...)
      return true;
    }
    if (trigger === "spark") toast(contents.length ? "Искра… эти вещества от неё не реагируют." : "Искра в пустой колбе.");
    else if (contents.length >= 2 && !info) toast("Пока ничего. Попробуй 🔥 нагрев или ⚡ искру.");
    return false;
  }
  function setLiquid(hex) { liquidTgt = new T.Color(hex); if (!liquidCol) liquidCol = liquidTgt.clone(); }
  function empty() {
    contents = []; level = 0; liquidCol = liquidTgt = null; heat = false; info = null; shattered = false; glowT = 0; QS.chain = 0;
    glass.visible = rim.visible = true; addSys.list.length = 0; normSys.list.length = 0;
    shards.splice(0).forEach((s) => scene.remove(s.m)); syncContents(); renderInfo(); drawPanels();
  }
  function toast(t) { const el = $("labToast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 2600); }

  // ---------------------------------------------------------------- effects (3D particles)
  const mouth = () => FL.clone().add(new T.Vector3(0, 2.65, 0));
  const liqTop = () => FL.y + 0.08 + levelShown * 1.55;
  function effect(rule) {
    const [type, power, color] = rule.fx, m = mouth(), c = new T.Color(color);
    temp = Math.max(temp, 22 + power * (type === "thermite" ? 500 : 40));
    if (rule.liquid) setLiquid(rule.liquid);
    if (window.ultronSfx) window.ultronSfx(type === "explode" || type === "thermite" ? "boom" : type === "fire" || type === "flash" ? "fire" : "fizz");
    if (type === "smoke") { spray(normSys, m, 140 * power, new T.Color(0xf4f4f4), "smoke"); spray(normSys, FL.clone().add(new T.Vector3(0, 1.2, 0)), 60 * power, new T.Color(0xffffff), "smoke"); }
    else if (type === "explode") {
      cam.shake = 0.08 + power * 0.07; flashA = 0.3 + power * 0.13; $("labFlash").style.background = color;
      spray(addSys, m, 120 + power * 80, c, "fire"); spray(normSys, m, 40 + power * 20, new T.Color(0x888888), "smoke");
      ring(m, c, power); glowT = 1.2; glowColor = color;
      if (power >= 4) shatter(); else setLiquid("#eef6ff");
    } else if (type === "fire") { spray(addSys, m, 200 * power, c, "flame"); glowT = 2; glowColor = color; flashA = 0.12; }
    else if (type === "thermite") { spray(addSys, m, 700, new T.Color(0xffb347), "spark"); spray(addSys, m, 300, new T.Color(0xff7a1f), "flame");
      cam.shake = 0.25; flashA = 0.55; $("labFlash").style.background = "#ffd9a0"; glowT = 5; glowColor = "#ff6a00"; setLiquid("#ff8a3d"); }
    else if (type === "flash") { flashA = 1; $("labFlash").style.background = "#fff"; spray(addSys, m, 250, new T.Color(0xffffff), "flame"); glowT = 3; glowColor = "#ffffff"; }
    else if (type === "glow") { glowT = 5; glowColor = color; spray(addSys, m, 60, c, "spark"); }
    else if (type === "bubbles") { bubbleT = 4 + power; bubbleRate = power * 14; }
    else if (type === "foam") { foamT = 3 + power; foamColor = c; level = Math.min(1, level + 0.3); }
    else if (type === "precip") { precip(c, 160 * power); if (liquidCol) setLiquid("#" + liquidCol.clone().lerp(c, 0.35).getHexString()); }
    else if (type === "color") { setLiquid(color); }
    else if (type === "neutral") { setLiquid(contents.includes("PHEN") ? "#f4f4ff" : color); bubbleT = 1.5; bubbleRate = 8; }
  }
  let foamColor = null;
  function spray(sys, o, n, c, kind) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), sp = Math.random();
      const p = { x: o.x, y: o.y, z: o.z, c, life: 1, kind, size: 0.3 };
      if (kind === "fire") { const v = 2 + sp * 7; p.vx = Math.cos(a) * s * v; p.vy = Math.abs(u) * v + 1; p.vz = Math.sin(a) * s * v; p.size = 0.5 + Math.random() * 0.9; p.decay = 1.3; }
      else if (kind === "flame") { p.x += (Math.random() - 0.5) * 0.5; p.z += (Math.random() - 0.5) * 0.5; p.vx = (Math.random() - 0.5) * 1.2; p.vy = 1.5 + Math.random() * 3.5; p.vz = (Math.random() - 0.5) * 1.2; p.size = 0.4 + Math.random() * 0.7; p.decay = 1 + Math.random(); }
      else if (kind === "spark") { const v = 3 + sp * 8; p.vx = Math.cos(a) * s * v; p.vy = 2 + Math.abs(u) * v; p.vz = Math.sin(a) * s * v; p.g = 14; p.size = 0.08 + Math.random() * 0.1; p.decay = 0.6 + Math.random() * 0.6; }
      else if (kind === "smoke") { p.vx = (Math.random() - 0.5) * 1.6; p.vy = 0.6 + Math.random() * 1.6; p.vz = (Math.random() - 0.5) * 1.6; p.size = 1 + Math.random() * 1.6; p.decay = 0.4; p.grow = 1.2; }
      else if (kind === "stream") { p.vx = (o.tx - o.x) * 2.2 + (Math.random() - 0.5) * 0.2; p.vy = 0; p.vz = (Math.random() - 0.5) * 0.2; p.g = 9; p.size = 0.12; p.decay = 1.3; p.die = FL.y + 2.4; }
      sys.list.push(p);
    }
  }
  function precip(c, n) {
    for (let i = 0; i < n; i++) {
      const y = liqTop() - Math.random() * 0.3, r = Math.random() * (rAt(y - FL.y) - 0.2), a = Math.random() * 7;
      normSys.list.push({ x: FL.x + Math.cos(a) * r, y, z: FL.z + Math.sin(a) * r, vx: 0, vy: -(0.3 + Math.random() * 0.6), vz: 0, c, life: 1, decay: 0.02,
        kind: "precip", size: 0.07 + Math.random() * 0.06, floor: FL.y + 0.1 + Math.random() * 0.08 });
    }
  }
  function ring(o, c, power) {
    const m = new T.Mesh(new T.TorusGeometry(0.6, 0.06, 8, 48), new T.MeshBasicMaterial({ color: c, transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    m.position.copy(o); m.rotation.x = Math.PI / 2; scene.add(m); rings.push({ m, life: 1, speed: 6 + power * 3 });
  }
  function shatter() {
    shattered = true; level = 0; contents = []; liquidCol = liquidTgt = null; glass.visible = rim.visible = false;
    const mat = new T.MeshStandardMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.55, metalness: 0.2, roughness: 0.1, side: T.DoubleSide });
    for (let i = 0; i < 46; i++) {
      const y = Math.random() * 2.5, a = Math.random() * Math.PI * 2, r = rAt(y);
      const m = new T.Mesh(new T.TetrahedronGeometry(0.06 + Math.random() * 0.16), mat);
      m.position.set(FL.x + Math.cos(a) * r, FL.y + y, FL.z + Math.sin(a) * r); scene.add(m);
      shards.push({ m, v: new T.Vector3(Math.cos(a) * (2 + Math.random() * 5), 2 + Math.random() * 5, Math.sin(a) * (2 + Math.random() * 5)), spin: Math.random() * 10 });
    }
    drawPanels();
  }

  function makeSys(n, additive) {
    const geo = new T.BufferGeometry();
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n);
    geo.setAttribute("position", new T.BufferAttribute(pos, 3)); geo.setAttribute("pcolor", new T.BufferAttribute(col, 3));
    geo.setAttribute("psize", new T.BufferAttribute(size, 1)); geo.setAttribute("palpha", new T.BufferAttribute(alpha, 1));
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: "attribute vec3 pcolor; attribute float psize; attribute float palpha; varying vec3 vC; varying float vA;" +
        "void main(){ vC = pcolor; vA = palpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = psize * (520.0 / -mv.z); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;" +
        (additive ? "float a = pow(smoothstep(0.5, 0.0, d), 1.6) * vA; gl_FragColor = vec4(vC * (1.0 + 1.5 * (0.5 - d)), a); }"
                  : "float a = smoothstep(0.5, 0.25, d) * vA; gl_FragColor = vec4(vC, a); }"),
    });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    return { n, geo, pos, col, size, alpha, list: [] };
  }
  function updateSys(sys, dt) {
    const top = liqTop();
    if (sys.list.length > sys.n) sys.list.splice(0, sys.list.length - sys.n);
    let k = 0;
    for (const p of sys.list) {
      p.life -= (p.decay || 1) * dt;
      if (p.g) p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.kind === "bubble" && p.y > top) p.life = 0;
      if (p.kind === "precip" && p.y < p.floor) { p.y = p.floor; p.vy = 0; }
      if (p.kind === "stream" && p.y < p.die) p.life = 0;
      if (p.kind === "foam" && p.y < 0.05) { p.y = 0.05; p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; }
      if (p.grow) p.size += p.grow * dt;
      if (p.kind === "flame" || p.kind === "fire") { p.vx *= 0.97; p.vz *= 0.97; }
    }
    sys.list = sys.list.filter((p) => p.life > 0);
    for (const p of sys.list) {
      sys.pos[k * 3] = p.x; sys.pos[k * 3 + 1] = p.y; sys.pos[k * 3 + 2] = p.z;
      const hotness = p.kind === "fire" || p.kind === "flame" ? Math.max(0, p.life) : 1;
      sys.col[k * 3] = p.c.r; sys.col[k * 3 + 1] = p.c.g * (0.6 + 0.4 * hotness); sys.col[k * 3 + 2] = p.c.b * (0.5 + 0.5 * hotness);
      const fade = p.kind === "smoke" ? 0.22 : p.kind === "bubble" ? 0.75 : p.kind === "precip" || p.kind === "foam" ? 0.95 : 1;
      sys.size[k] = p.kind === "flame" || p.kind === "fire" ? p.size * (0.4 + p.life) : p.size;
      sys.alpha[k] = Math.max(0, Math.min(1, p.life)) * fade;
      k++;
    }
    sys.geo.setDrawRange(0, k);
    for (const name of ["position", "pcolor", "psize", "palpha"]) sys.geo.attributes[name].needsUpdate = true;
  }

  // ---------------------------------------------------------------- building the scene
  function rAt(y) { return y < 0.06 ? 1.05 : y < 1.75 ? 1.1 - 0.74 * Math.pow((y - 0.06) / 1.69, 1.15) : y < 2.55 ? 0.36 : 0.44; }
  function lathe(pts, seg = 48) { return new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg); }
  function glow(hex, i = 1) { return new T.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: i, roughness: 0.4 }); }
  function canvasTex(w, h, paint) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function labelTex(s, hot) {
    return canvasTex(256, 104, (g, w, h) => {
      g.fillStyle = hot ? "rgba(70,10,10,.92)" : "rgba(10,12,17,.86)"; g.strokeStyle = hot ? "#ff3b3b" : s.c; g.lineWidth = hot ? 5 : 3;
      g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 16); g.fill(); g.stroke();
      g.fillStyle = "#fff"; g.font = "700 40px Bahnschrift, Segoe UI"; g.textAlign = "center"; g.fillText(s.f, w / 2, 50);
      g.fillStyle = "#a9b2be"; g.font = "22px Segoe UI"; g.fillText(s.n.length > 18 ? s.n.slice(0, 17) + "…" : s.n, w / 2, 84);
    });
  }
  function buildRoom() {
    const floor = new T.Mesh(new T.CircleGeometry(30, 64), new T.MeshStandardMaterial({ color: 0x07080c, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -1.6; scene.add(floor);
    const grid = new T.PolarGridHelper(16, 24, 12, 64, 0x5a1010, 0x220808); grid.position.y = -1.59; scene.add(grid);
    const table = new T.Mesh(new T.BoxGeometry(11, 0.3, 5.4), new T.MeshStandardMaterial({ color: 0x14171e, metalness: 0.7, roughness: 0.35 }));
    table.position.set(0, -0.15, 1.2); scene.add(table);
    const edge = new T.Mesh(new T.BoxGeometry(11, 0.015, 0.015), glow(0xff2a2a, 0.9)); edge.position.set(0, 0.005, 3.9); scene.add(edge);
    for (const x of [-5.2, 5.2]) { const leg = new T.Mesh(new T.BoxGeometry(0.3, 1.4, 4.8), new T.MeshStandardMaterial({ color: 0x0d0f14 })); leg.position.set(x, -0.9, 1.2); scene.add(leg); }
  }
  function buildShelves() {
    const ids = SHELF, perRow = 10;
    for (let k = 0; k < Math.ceil(ids.length / perRow); k++) {
      const R = 5.2 + k * 0.95, y = 0.15 + k * 0.9, a0 = -1.0, a1 = 1.0;
      const pts = []; for (let i = 0; i <= 40; i++) { const a = a0 - 0.08 + (a1 - a0 + 0.16) * i / 40; pts.push(new T.Vector3(FL.x + Math.sin(a) * R, y - 0.02, FL.z - Math.cos(a) * R)); }
      const shelf = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.8 }));
      scene.add(shelf);
      const board = new T.Mesh(new T.CylinderGeometry(R + 0.35, R + 0.35, 0.06, 64, 1, true, Math.PI - a1 - 0.1, (a1 - a0) + 0.2),
        new T.MeshStandardMaterial({ color: 0x1a1d24, transparent: true, opacity: 0.85, side: T.DoubleSide, metalness: 0.6, roughness: 0.4 }));
      board.position.set(FL.x, y - 0.05, FL.z); scene.add(board);
      for (let i = 0; i < perRow; i++) {
        const id = ids[k * perRow + i]; if (!id) continue;
        const a = a0 + (a1 - a0) * i / (perRow - 1);
        const home = new T.Vector3(FL.x + Math.sin(a) * R, y, FL.z - Math.cos(a) * R);
        jars.push(makeJar(id, home));
      }
    }
  }
  function makeJar(id, home) {
    const s = S[id], g = new T.Group();
    const glassM = new T.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.1, depthWrite: false, side: T.DoubleSide });
    g.add(new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.62, 24, 1, true), glassM).translateY(0.31));
    let inner;
    if (s.st === "l") inner = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.36, 24), new T.MeshStandardMaterial({ color: s.c, emissive: s.c, emissiveIntensity: 0.25, transparent: true, opacity: 0.85 })).translateY(0.2);
    else if (s.st === "s") { inner = new T.Mesh(new T.CylinderGeometry(0.19, 0.2, 0.16, 24), new T.MeshStandardMaterial({ color: s.c, roughness: 0.9, metalness: id.length <= 2 ? 0.7 : 0 })).translateY(0.1); }
    else inner = new T.Mesh(new T.SphereGeometry(0.14, 20, 14), new T.MeshStandardMaterial({ color: s.c, emissive: s.c, emissiveIntensity: 1.4, transparent: true, opacity: 0.7 })).translateY(0.32);
    g.add(inner);
    g.add(new T.Mesh(new T.CylinderGeometry(0.235, 0.235, 0.08, 24), new T.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.8, roughness: 0.3 })).translateY(0.66));
    const halo = new T.Mesh(new T.TorusGeometry(0.34, 0.025, 8, 40), glow(0xff3b3b, 2.5)); halo.rotation.x = Math.PI / 2; halo.position.y = 0.02; halo.visible = false; g.add(halo);
    const label = new T.Sprite(new T.SpriteMaterial({ map: labelTex(s, false), transparent: true, depthWrite: false }));
    label.scale.set(0.95, 0.39, 1); label.position.y = 1.02; g.add(label);
    g.position.copy(home); g.lookAt(FL.x, home.y, FL.z + 6);
    scene.add(g);
    return { id, g, home, halo, label, state: "home", t: 0, hot: false, rotZ: 0 };
  }
  function buildFlask() {
    FL = new T.Vector3(0, 0.95, 1.3);
    // tripod + burner
    const metal = new T.MeshStandardMaterial({ color: 0x3a404a, metalness: 0.9, roughness: 0.3 });
    const ringM = new T.Mesh(new T.TorusGeometry(0.9, 0.04, 8, 48), metal); ringM.rotation.x = Math.PI / 2; ringM.position.set(FL.x, FL.y - 0.02, FL.z); scene.add(ringM);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; const leg = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.0), metal);
      leg.position.set(FL.x + Math.cos(a) * 0.9, FL.y / 2, FL.z + Math.sin(a) * 0.9); scene.add(leg); }
    const burner = new T.Mesh(new T.CylinderGeometry(0.16, 0.3, 0.45, 24), metal); burner.position.set(FL.x, 0.22, FL.z); scene.add(burner);
    flame = new T.Group();
    for (const [r, h, c, o] of [[0.13, 0.55, 0x4f7dff, 0.55], [0.07, 0.35, 0xbfe0ff, 0.8]]) {
      const f = new T.Mesh(new T.ConeGeometry(r, h, 20, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false }));
      f.position.y = h / 2; flame.add(f);
    }
    flame.position.set(FL.x, 0.45, FL.z); flame.visible = false; scene.add(flame);
    // the flask
    const prof = [[0, 0], [1.0, 0], [1.08, 0.05]]; for (let y = 0.1; y <= 1.75; y += 0.08) prof.push([rAt(y), y]);
    prof.push([0.36, 1.8], [0.36, 2.55], [0.45, 2.62], [0.42, 2.66]);
    glass = new T.Mesh(lathe(prof, 64), new T.MeshPhysicalMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0,
      clearcoat: 1, side: T.DoubleSide, depthWrite: false, emissive: 0x000000 }));
    glass.position.copy(FL); glass.renderOrder = 2; scene.add(glass);
    rim = new T.Mesh(new T.TorusGeometry(0.44, 0.03, 8, 48), glow(0xcfe9ff, 0.8)); rim.rotation.x = Math.PI / 2; rim.position.set(FL.x, FL.y + 2.64, FL.z); scene.add(rim);
    liquidMat = new T.MeshStandardMaterial({ color: 0x7cc6ff, emissive: 0x000000, transparent: true, opacity: 0.86, roughness: 0.15, metalness: 0.05 });
    liquid = new T.Mesh(new T.BufferGeometry(), liquidMat); liquid.position.copy(FL); liquid.renderOrder = 1; liquid.visible = false; scene.add(liquid);
    solids = new T.Group(); solids.position.copy(FL); scene.add(solids);
    gasGlow = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,.9)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }),
      transparent: true, blending: T.AdditiveBlending, depthWrite: false }));
    gasGlow.scale.set(1.6, 1.6, 1); gasGlow.visible = false; scene.add(gasGlow);
    flaskLight = new T.PointLight(0xff6a00, 0, 9); flaskLight.position.set(FL.x, FL.y + 1.2, FL.z); scene.add(flaskLight);
  }
  function setLevelGeometry(L) {
    if (L <= 0.01) { liquid.visible = false; return; }
    liquid.visible = true;
    const h = 0.08 + L * 1.55, pts = [[0, 0.03], [1.0, 0.03]];
    for (let y = 0.08; y < h; y += 0.07) pts.push([rAt(y) - 0.05, y]);
    pts.push([rAt(h) - 0.05, h], [0, h]);
    liquid.geometry.dispose(); liquid.geometry = lathe(pts, 48);
  }
  function syncContents() {
    while (solids.children.length) solids.remove(solids.children[0]);
    contents.filter((id) => S[id].st === "s").forEach((id, i) => {
      const a = i * 2.2, m = new T.Mesh(new T.SphereGeometry(0.26, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new T.MeshStandardMaterial({ color: S[id].c, roughness: 0.9, metalness: id.length <= 2 ? 0.6 : 0, emissive: id === "FeM" ? 0xff5a00 : 0, emissiveIntensity: 1.5 }));
      m.scale.set(1, 0.45, 1); m.position.set(Math.cos(a) * 0.45 * (i ? 1 : 0), 0.03, Math.sin(a) * 0.45 * (i ? 1 : 0)); solids.add(m);
    });
    const gas = contents.filter((id) => S[id].st === "g").pop();
    gasGlow.visible = !!gas && !shattered; if (gas) gasGlow.material.color.set(S[gas].c);
    updateReadout();
  }
  function drawPanels() {
    for (const p of panels) {
      const label = p.id === "heat" && heat ? "🔥 НАГРЕВ: ВКЛ" : p.id === "empty" && shattered ? "🧪 НОВАЯ КОЛБА" : p.label;
      const on = (p.id === "heat" && heat), key = label + p.hot + on;
      if (p.key === key) continue; p.key = key;
      p.m.material.map = canvasTex(512, 128, (g, w, h) => {
        g.fillStyle = p.hot ? "rgba(255,42,42,.35)" : on ? "rgba(255,150,30,.3)" : "rgba(14,17,24,.85)";
        g.strokeStyle = p.hot ? "#ff3b3b" : on ? "#ffb02e" : "rgba(255,80,80,.55)"; g.lineWidth = 6;
        g.beginPath(); g.moveTo(24, 6); g.lineTo(w - 6, 6); g.lineTo(w - 6, h - 24); g.lineTo(w - 24, h - 6); g.lineTo(6, h - 6); g.lineTo(6, 24); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = on ? "#ffcf7a" : "#fff"; g.font = "700 46px Bahnschrift, Segoe UI"; g.textAlign = "center"; g.fillText(label, w / 2, 82);
      });
      p.m.material.needsUpdate = true;
    }
  }
  function buildPanels() {
    ACTIONS.forEach(([id, label], i) => {
      const m = new T.Mesh(new T.PlaneGeometry(1.95, 0.48), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }));
      m.position.set((i - 1.5) * 2.1, 0.42, 3.35); m.rotation.x = -0.35; scene.add(m);   // a row on the front of the table
      panels.push({ id, label, m, hot: false, key: "" });
    });
    drawPanels();
  }

  // ---------------------------------------------------------------- pointer: mouse or hand
  const ptr = { x: -1e4, y: -1e4, src: "mouse", hover: null, held: null, down: false, sx: 0, sy: 0, orbit: false };
  let W = 1, H = 1;
  const ndc = (x, y) => new T.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1);
  function project(v) { const p = v.clone().project(camera); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; }
  function pick(x, y) {
    raycaster.setFromCamera(ndc(x, y), camera);
    const hitPanel = raycaster.intersectObjects(panels.map((p) => p.m))[0];
    if (hitPanel) return "btn:" + panels.find((p) => p.m === hitPanel.object).id;
    if (ptr.held) { const [fx, fy] = project(mouth()); if (Math.hypot(x - fx, y - fy) < Math.max(110, H * 0.12)) return "flask";
      const [bx, by] = project(FL.clone().add(new T.Vector3(0, 1, 0))); return Math.hypot(x - bx, y - by) < H * 0.15 ? "flask" : null; }
    let best = null, bd = Math.max(46, H * 0.045);
    for (const j of jars) { if (j.state !== "home") continue; const [jx, jy] = project(j.g.position.clone().add(new T.Vector3(0, 0.45, 0)));
      const d = Math.hypot(x - jx, y - jy); if (d < bd) { bd = d; best = j.id; } }
    return best;
  }
  function toPlane(x, y, depthShift = 0) {
    raycaster.setFromCamera(ndc(x, y), camera);
    const n = camera.getWorldDirection(new T.Vector3()).negate();
    plane.setFromNormalAndCoplanarPoint(n, FL.clone().add(new T.Vector3(0, 1.6, 0)).addScaledVector(n, depthShift));
    return raycaster.ray.intersectPlane(plane, new T.Vector3()) || FL.clone();
  }
  function press(x, y) {
    ptr.down = true; ptr.sx = x; ptr.sy = y; const h = pick(x, y);
    const j = jars.find((q) => q.id === h);
    if (j) { ptr.held = j; j.state = "held"; }
    else if (!h && ptr.src === "mouse") ptr.orbit = true;
  }
  function release(x, y) {
    const moved = Math.hypot(x - ptr.sx, y - ptr.sy) > 10;
    if (ptr.held) {
      const j = ptr.held, overFlask = pick(x, y) === "flask";   // ask while still holding the jar
      ptr.held = null;
      if (overFlask || (!moved && ptr.src === "mouse")) pour(j); else j.state = "fly";
    } else { const h = pick(x, y); if (h && h.startsWith("btn:") && pick(ptr.sx, ptr.sy) === h) button(h.slice(4)); }
    ptr.down = false; ptr.orbit = false;
  }
  function pour(j) {
    if (shattered) { toast("Колба разбита! Нажми «НОВАЯ КОЛБА»."); j.state = "fly"; return; }
    j.state = "pour"; j.t = 0; j.poured = false;
  }
  function button(id) {
    if (id === "heat") { heat = !heat; if (heat) setTimeout(() => react(null), 700); }
    else if (id === "spark") { zapT = 0.35; spray(addSys, mouth(), 40, new T.Color(0xcfe9ff), "spark"); react("spark"); }
    else if (id === "empty") empty();
    else if (id === "ask") {
      const q = info && info.eq ? `Объясни простыми словами химическую реакцию ${info.eq}: что происходит и почему.`
        : `В моей виртуальной колбе: ${contents.map((c) => S[c].f).join(", ") || "пусто"}. Что интересного можно с этим сделать?`;
      window.ultronLab.hide(); if (window.ultronAsk) window.ultronAsk(q);
    }
    drawPanels();
  }
  function bindMouse(c) {
    let lx = 0;
    c.addEventListener("pointermove", (e) => { if (ptr.orbit) { cam.yaw -= (e.clientX - lx) * 0.005; cam.pitch = Math.max(0.05, Math.min(1.1, cam.pitch + e.movementY * 0.004)); }
      lx = e.clientX; ptr.src = "mouse"; ptr.x = e.clientX; ptr.y = e.clientY; });
    c.addEventListener("pointerdown", (e) => { lx = e.clientX; ptr.src = "mouse"; ptr.x = e.clientX; ptr.y = e.clientY; c.setPointerCapture(e.pointerId); press(e.clientX, e.clientY); });
    c.addEventListener("pointerup", (e) => release(e.clientX, e.clientY));
    c.addEventListener("wheel", (e) => { cam.dist = Math.max(6, Math.min(18, cam.dist + e.deltaY * 0.01)); });
  }

  // ---------------------------------------------------------------- hands (from the phone camera)
  let hands = [], lastHand = 0, ws;
  const HS = [0, 1].map(() => ({ sm: null, pin: false, n: 0, frozen: 0, px: 0, py: 0 }));
  const mapX = (v) => Math.max(0, Math.min(1, (v - 0.14) / 0.72)) * W;
  const mapY = (v) => Math.max(0, Math.min(1, (v - 0.14) / 0.72)) * H;
  function onHands(list) {
    hands = list; const now = performance.now();
    if (!list.length) { HS.forEach((h) => { h.sm = null; h.n = 0; }); if (HS[0].pin) { HS[0].pin = false; release(ptr.x, ptr.y); } return; }
    lastHand = now;
    list.slice(0, 2).forEach((hand, i) => {
      const lm = hand.lm, h = HS[i];
      // smooth every joint: steady when the hand is still, quick when it moves
      if (!h.sm) h.sm = lm.map((p) => p.slice());
      const move = Math.hypot(lm[9][0] - h.sm[9][0], lm[9][1] - h.sm[9][1]);
      const a = Math.min(0.9, 0.25 + move * 9);
      h.sm.forEach((p, k) => { p[0] += (lm[k][0] - p[0]) * a; p[1] += (lm[k][1] - p[1]) * a; p[2] += (lm[k][2] - p[2]) * a; });
      const size = Math.hypot(lm[0][0] - lm[9][0], lm[0][1] - lm[9][1]) || 1e-3;
      const pin = Math.hypot(lm[4][0] - lm[8][0], lm[4][1] - lm[8][1], (lm[4][2] - lm[8][2]) * 0.5) / size;
      const isPin = h.pin ? pin < 0.5 : pin < 0.32;
      h.n = isPin !== h.pin ? h.n + 1 : 0;
      const x = mapX((h.sm[4][0] + h.sm[8][0]) / 2), y = mapY((h.sm[4][1] + h.sm[8][1]) / 2);
      if (i === 0) {
        ptr.src = "hand";
        if (now > h.frozen) { ptr.x = x; ptr.y = y; }
        if (h.n >= 2) {                                  // 2 frames in a row: a real pinch, not a flicker
          h.pin = isPin; h.n = 0;
          if (isPin) { h.frozen = now + 140; press(ptr.x, ptr.y); } else release(ptr.x, ptr.y);
        }
      } else {
        if (h.n >= 2) { h.pin = isPin; h.n = 0; }
        if (h.pin) cam.yaw -= (x - h.px) * 0.006;       // second hand pinched = turn the view
      }
      h.px = x; h.py = y;
    });
    if (list.length < 2) { HS[1].sm = null; HS[1].pin = false; }
  }
  const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  function buildHands() {
    handG = [0, 1].map(() => {
      const g = new T.Group(), joints = [];
      for (let i = 0; i < 21; i++) { const m = new T.Mesh(new T.SphereGeometry(i === 4 || i === 8 ? 0.07 : 0.045, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff }));
        g.add(m); joints.push(m); }
      const lines = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(new Float32Array(BONES.length * 6), 3)),
        new T.LineBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.9 }));
      lines.frustumCulled = false; g.add(lines);
      const cursor = new T.Mesh(new T.TorusGeometry(0.16, 0.025, 8, 32), new T.MeshBasicMaterial({ color: 0xff3b3b }));
      g.add(cursor); g.visible = false; scene.add(g);
      return { g, joints, lines, cursor };
    });
  }
  function updateHands() {
    const live = performance.now() - lastHand < 500;
    handG.forEach((v, i) => {
      const h = HS[i]; v.g.visible = live && !!h.sm;
      if (!v.g.visible) return;
      const P = h.sm.map((p) => toPlane(mapX(p[0]), mapY(p[1]), 1.2 + -p[2] * 4));
      P.forEach((p, k) => v.joints[k].position.copy(p));
      const pos = v.lines.geometry.attributes.position;
      BONES.forEach(([a, b], k) => { pos.setXYZ(k * 2, P[a].x, P[a].y, P[a].z); pos.setXYZ(k * 2 + 1, P[b].x, P[b].y, P[b].z); });
      pos.needsUpdate = true;
      v.cursor.position.copy(P[4].clone().add(P[8]).multiplyScalar(0.5)); v.cursor.lookAt(camera.position);
      v.cursor.scale.setScalar(h.pin ? 0.6 : 1); v.cursor.material.color.set(h.pin ? 0xffffff : 0xff3b3b);
    });
    $("labHand").textContent = !live ? "✋ рука не видна" : HS[0].pin ? (ptr.held ? "● ДЕРЖУ " + S[ptr.held.id].f : "● ЩИПОК") : "○ РУКА ВИДНА";
    $("labHand").classList.toggle("on", live);
  }
  function connect() {
    if (ws && ws.readyState <= 1) return;
    try { ws = new WebSocket(`ws://${LINK}/ui`); } catch (e) { return; }
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "hands" && open && (m.mode === "scene" || !m.hands.length)) onHands(m.hands); };
    ws.onclose = () => { if (open) setTimeout(connect, 1500); };
  }

  // ---------------------------------------------------------------- frame loop
  function frame(t) {
    if (!open) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    const time = t / 1000;
    ptr.hover = pick(ptr.x, ptr.y);
    for (const j of jars) { const hot = ptr.hover === j.id && !ptr.held;
      if (hot !== j.hot) { j.hot = hot; j.halo.visible = hot; j.label.material.map = labelTex(S[j.id], hot); } }
    let panelsDirty = false;
    for (const p of panels) { const hot = ptr.hover === "btn:" + p.id; if (hot !== p.hot) { p.hot = hot; panelsDirty = true; } }
    if (panelsDirty) drawPanels();
    glass.material.emissive.set(ptr.held && ptr.hover === "flask" ? 0x661010 : 0x000000);
    for (const j of jars) {
      const s = j.hot ? 1.15 : 1; j.g.scale.lerp(new T.Vector3(s, s, s), 0.2);
      if (j.state === "held") { const target = toPlane(ptr.x, ptr.y, 0.8).add(new T.Vector3(0, -0.35, 0)); j.g.position.lerp(target, 0.35); j.g.rotation.z = Math.sin(time * 3) * 0.05; }
      else if (j.state === "fly") { j.g.position.lerp(j.home, 0.12); j.g.rotation.z *= 0.85; if (j.g.position.distanceTo(j.home) < 0.02) { j.g.position.copy(j.home); j.g.rotation.z = 0; j.state = "home"; } }
      else if (j.state === "pour") {
        j.t += dt; const over = FL.clone().add(new T.Vector3(0.75, 3.05, 0));
        if (j.t < 0.45) { j.g.position.lerp(over, 0.2); j.g.rotation.z += (1.9 - j.g.rotation.z) * 0.15; }
        else if (j.t < 1.25) {
          j.g.rotation.z += (2.1 - j.g.rotation.z) * 0.2;
          const m = j.g.localToWorld(new T.Vector3(0, 0.66, 0)); m.tx = FL.x;
          const col = new T.Color(S[j.id].c);
          if (S[j.id].st === "g") { if (Math.random() < 0.5) spray(addSys, m, 2, col, "flame"); }
          else spray(S[j.id].st === "l" ? addSys : normSys, m, 4, col, "stream");
          if (!j.poured && j.t > 0.8) { j.poured = true; add(j.id); }
        } else { j.state = "fly"; }
      }
    }
    if (bubbleT > 0 && levelShown > 0.02) { bubbleT -= dt;
      for (let i = 0; i < bubbleRate * dt * 6; i++) { const a = Math.random() * 7, r = Math.random() * 0.8;
        normSys.list.push({ x: FL.x + Math.cos(a) * r, y: FL.y + 0.1, z: FL.z + Math.sin(a) * r, vx: 0, vy: 0.8 + Math.random() * 1.4, vz: 0,
          c: new T.Color(0xffffff), life: 1, decay: 0.2, kind: "bubble", size: 0.06 + Math.random() * 0.08 }); } }
    if (heat && levelShown > 0.02 && Math.random() < 0.5) { const a = Math.random() * 7, r = Math.random() * 0.7;
      normSys.list.push({ x: FL.x + Math.cos(a) * r, y: FL.y + 0.1, z: FL.z + Math.sin(a) * r, vx: 0, vy: 0.6 + Math.random(), vz: 0, c: new T.Color(0xffffff), life: 1, decay: 0.3, kind: "bubble", size: 0.05 }); }
    if (foamT > 0) { foamT -= dt; const m = mouth();
      for (let i = 0; i < 10; i++) normSys.list.push({ x: m.x + (Math.random() - 0.5) * 0.5, y: m.y, z: m.z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 2.4, g: 4, c: foamColor || new T.Color(0xffffff),
        life: 1, decay: 0.2, kind: "foam", size: 0.25 + Math.random() * 0.3 }); }
    temp += ((heat ? 95 : 22) - temp) * Math.min(1, dt * (heat ? 0.25 : 0.12));
    if (liquidTgt) { liquidCol.lerp(liquidTgt, Math.min(1, dt * 1.6)); liquidMat.color.copy(liquidCol); liquidMat.emissive.copy(liquidCol).multiplyScalar(0.22 + (glowT > 0 ? 0.4 : 0)); }
    if (Math.abs(levelShown - level) > 0.005) { levelShown += (level - levelShown) * Math.min(1, dt * 3); setLevelGeometry(levelShown); }
    else if (level === 0 && liquid.visible) { levelShown = 0; setLevelGeometry(0); }
    gasGlow.position.set(FL.x, liqTop() + 0.6 + Math.sin(time * 1.5) * 0.08, FL.z); gasGlow.material.opacity = 0.35 + Math.sin(time * 3) * 0.1;
    flame.visible = heat; if (heat) flame.scale.set(1, 0.85 + Math.sin(time * 30) * 0.12 + Math.random() * 0.08, 1);
    glowT = Math.max(0, glowT - dt);
    if (glowT > 0) { flaskLight.color.set(glowColor); flaskLight.intensity = 25 * Math.min(1, glowT) * (0.8 + Math.random() * 0.4); }
    else { flaskLight.color.set(0x4f7dff); flaskLight.intensity = heat ? 4 : 0; }
    zapT = Math.max(0, zapT - dt); zapLine.visible = zapT > 0;
    if (zapT > 0) { const pos = zapLine.geometry.attributes.position, a = mouth().add(new T.Vector3(-0.6, 0.4, 0));
      for (let i = 0; i < 10; i++) pos.setXYZ(i, a.x + i * 0.12, a.y - i * 0.05 + (Math.random() - 0.5) * 0.25, a.z + (Math.random() - 0.5) * 0.2); pos.needsUpdate = true; }
    for (const r of rings.slice()) { r.life -= dt * 1.4; r.m.scale.multiplyScalar(1 + r.speed * dt); r.m.material.opacity = Math.max(0, r.life);
      if (r.life <= 0) { scene.remove(r.m); rings.splice(rings.indexOf(r), 1); } }
    for (const s of shards) { if (s.m.position.y > -1.55) { s.v.y -= 12 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += s.spin * dt; s.m.rotation.y += s.spin * dt; }
      else { s.m.position.y = -1.55; s.v.set(0, 0, 0); } }
    updateSys(addSys, dt); updateSys(normSys, dt);
    flashA *= Math.pow(0.01, dt); $("labFlash").style.opacity = Math.min(1, flashA);
    cam.shake *= Math.pow(0.03, dt);
    const c = cam.target, cp = Math.cos(cam.pitch);
    camera.position.set(c.x + Math.sin(cam.yaw) * cp * cam.dist, c.y + Math.sin(cam.pitch) * cam.dist, c.z + Math.cos(cam.yaw) * cp * cam.dist);
    if (cam.shake > 0.005) camera.position.add(new T.Vector3((Math.random() - 0.5) * cam.shake, (Math.random() - 0.5) * cam.shake, 0));
    camera.lookAt(c);
    updateHands();
    if ((frame.n = (frame.n || 0) + 1) % 12 === 0) updateReadout();
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- HTML overlays
  function updateReadout() {
    const ph = phOf();
    $("labRead").innerHTML = `T <b>${Math.round(temp)}°C</b> · pH <b>${ph == null ? "—" : ph}</b> · ${contents.length}/6` +
      (contents.length ? " · " + contents.map((id) => `<span style="color:${S[id].c}">${S[id].f}</span>`).join(" ") : "");
  }
  function renderInfo() {
    const el = $("labInfo");
    if (!info) el.innerHTML = `<h3>РЕАКЦИЯ</h3><p class="dim">Перенеси вещества в колбу. Некоторым реакциям нужен 🔥 нагрев или ⚡ искра.<br><br>Попробуй: <b>Na + H₂O</b>, <b>сода + уксус</b>, <b>H₂O₂ + KI</b>, <b>Pb(NO₃)₂ + KI</b>, <b>Al + Fe₂O₃ + 🔥</b>, <b>Cs + H₂O</b>.</p>`;
    else el.innerHTML = `<h3>РЕАКЦИЯ</h3>${info.eq ? `<div class="eq">${info.eq}</div>` : ""}<p>${info.t}</p><div class="tags">${(info.tags || []).map((t) => `<span>${t}</span>`).join("")}</div>`;
    if (history.length) el.innerHTML += `<h3>ЖУРНАЛ</h3>` + history.map((h) => `<div class="hist">${h}</div>`).join("");
    el.innerHTML += `<p class="warn">Виртуальная лаборатория для учёбы. Не повторяй опыты с настоящими веществами без учителя и защиты.</p>`;
  }
  function resize() {
    if (!renderer) return;
    W = innerWidth; H = innerHeight; renderer.setSize(W, H); camera.aspect = W / H;
    // keep ~74 degrees visible side to side, so the whole lab fits in wide AND tall windows
    camera.fov = Math.min(80, 2 * Math.atan(Math.tan((74 * Math.PI / 180) / 2) / camera.aspect) * 180 / Math.PI);
    camera.updateProjectionMatrix();
  }
  async function init() {
    if (T) return true;
    try { T = await import(`http://${LINK}/web/three.module.js`); }
    catch (e) { $("labMsg").textContent = "3D-движок ещё не готов: нажми 📱 LINK один раз (скачаются файлы) и открой лабораторию снова."; return false; }
    $("labMsg").textContent = "";
    renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = T.ACESFilmicToneMapping;
    $("labStage").appendChild(renderer.domElement);
    scene = new T.Scene(); scene.background = new T.Color(0x05060a); scene.fog = new T.Fog(0x05060a, 14, 30);
    camera = new T.PerspectiveCamera(48, 1, 0.1, 100); raycaster = new T.Raycaster(); plane = new T.Plane();
    cam.target = new T.Vector3(0, 1.2, 0.6);
    scene.add(new T.HemisphereLight(0x9aaabb, 0x120606, 0.9));
    const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(4, 9, 7); scene.add(key);
    const red = new T.PointLight(0xff2a2a, 40, 25); red.position.set(-6, 5, -2); scene.add(red);
    const blue = new T.PointLight(0x4fa8ff, 18, 25); blue.position.set(6, 3, 5); scene.add(blue);
    buildFlask(); buildRoom(); buildShelves(); buildPanels(); buildHands();
    addSys = makeSys(7000, true); normSys = makeSys(5000, false);
    zapLine = new T.Line(new T.BufferGeometry().setAttribute("position", new T.BufferAttribute(new Float32Array(30), 3)),
      new T.LineBasicMaterial({ color: 0xcfe9ff })); zapLine.visible = false; zapLine.frustumCulled = false; scene.add(zapLine);
    resize(); addEventListener("resize", resize); bindMouse(renderer.domElement);
    renderInfo(); updateReadout(); renderQuests();
    return true;
  }

  window.ultronLab = {
    async show() {
      $("lab").classList.remove("hidden");
      if (!(await init())) return;
      open = true; resize(); connect(); cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
    },
    hide() { open = false; $("lab").classList.add("hidden"); cancelAnimationFrame(raf); if (ptr.held) { ptr.held.state = "fly"; ptr.held = null; } },
    add, button, contents: () => contents.slice(), info: () => info, feedHands: (h) => onHands(h),
    screenOf: (id) => { const j = jars.find((q) => q.id === id); return j ? project(j.g.position.clone().add(new T.Vector3(0, 0.45, 0))).slice(0, 2) : null; },
    flaskScreen: () => project(mouth()).slice(0, 2), size: () => [W, H], ptr: () => ({ x: ptr.x, y: ptr.y, hover: ptr.hover, held: ptr.held && ptr.held.id, pin: HS[0].pin }),
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) window.ultronLab.hide(); });
  $("labClose").onclick = () => window.ultronLab.hide();
})();
