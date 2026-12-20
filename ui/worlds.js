// ULTRON WORLDS: a gallery of 55 interactive 3D scenes (space, science, math, physics, fun).
// Turn them with the mouse or with your hand through the phone camera (Ultron Link, mode 3D / LAB):
// pinch + move = rotate, two hands pinched = zoom, open hand swiped left/right = next/previous world.
// Loaded by index.html; three.js comes from Ultron Link (127.0.0.1:8766). Ultron opens a world by
// voice through window.ultronWorlds.show(id).
(function () {
  const LINK = "127.0.0.1:8766";
  const $ = (id) => document.getElementById(id);
  let T = null, renderer, scene, camera, root, cur = null, idx = 0, open = false, raf = 0, last = 0, ws;
  const view = { yaw: 0.5, pitch: 0.35, dist: 9, tYaw: 0.5, tPitch: 0.35, tDist: 9, auto: true };

  // ---------------------------------------------------------------- helpers for scenes
  const H = {
    mat: (c, e = 0.35, o = {}) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.35, metalness: 0.3, ...o }),
    basic: (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o }),
    glow: (c, op = 0.9) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false }),
    sphere(r, c, e, seg = 24) { return new T.Mesh(new T.SphereGeometry(r, seg, Math.max(8, seg * 0.66 | 0)), H.mat(c, e)); },
    box(w, h, d, c, e) { return new T.Mesh(new T.BoxGeometry(w, h, d), H.mat(c, e)); },
    cyl(a, b, r, c) {           // a rod between two points
      const d = b.clone().sub(a), m = new T.Mesh(new T.CylinderGeometry(r, r, d.length(), 10), H.mat(c, 0.2));
      m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m;
    },
    line(pts, c, op = 1) { return new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: c, transparent: op < 1, opacity: op })); },
    ring(r, c, op = 0.5) { const p = []; for (let i = 0; i <= 128; i++) { const a = i / 128 * Math.PI * 2; p.push(new T.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); } return H.line(p, c, op); },
    points(n, fill, size = 0.05, additive = true) {
      const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const [x, y, z, c] = fill(i); pos.set([x, y, z], i * 3); const cc = new T.Color(c); col.set([cc.r, cc.g, cc.b], i * 3); }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("color", new T.BufferAttribute(col, 3));
      const p = new T.Points(g, new T.PointsMaterial({ size, vertexColors: true, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending }));
      p.frustumCulled = false; return p;
    },
    param(f, nu, nv, c, o = {}) {   // parametric surface f(u, v) -> [x, y, z], u, v in 0..1
      const pos = [], idxs = [];
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv));
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idxs.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idxs); g.computeVertexNormals();
      return new T.Mesh(g, H.mat(c, 0.25, { side: T.DoubleSide, ...o }));
    },
    label(text, color = "#fff", scale = 1) {
      const c = document.createElement("canvas"); c.width = 256; c.height = 64; const g = c.getContext("2d");
      g.font = "700 30px Bahnschrift, Segoe UI"; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 128, 32);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.set(1.6 * scale, 0.4 * scale, 1); return s;
    },
    noise(x, y, z = 0) { return Math.sin(x * 1.7 + Math.sin(y * 1.3)) * 0.5 + Math.sin(y * 2.3 + z + Math.cos(x * 0.9)) * 0.35 + Math.sin((x + y) * 3.1 + z) * 0.15; },
    rnd: (a, b) => a + Math.random() * (b - a),
    hsl: (h, s = 0.8, l = 0.6) => new T.Color().setHSL(((h % 1) + 1) % 1, s, l),
    atoms(group, list, bonds, scale = 1) {   // list: [symbol, x, y, z]; bonds: [i, j]
      const COL = { H: 0xffffff, C: 0x555b66, O: 0xff3030, N: 0x3a6bff, Na: 0xaa66ff, Cl: 0x2bdc5a, S: 0xffd21f };
      const RAD = { H: 0.28, C: 0.42, O: 0.42, N: 0.42, Na: 0.55, Cl: 0.55, S: 0.5 };
      const P = list.map(([s, x, y, z]) => { const v = new T.Vector3(x, y, z).multiplyScalar(scale); const m = H.sphere(RAD[s] || 0.4, COL[s] || 0xcccccc, 0.25); m.position.copy(v); group.add(m); return v; });
      bonds.forEach(([a, b]) => group.add(H.cyl(P[a], P[b], 0.09, 0xbfc7d5)));
      list.forEach(([s], i) => { if (s !== "H") { const l = H.label(s, "#ffffff", 0.5); l.position.copy(P[i]).add(new T.Vector3(0, 0.7, 0)); group.add(l); } });
    },
  };

  // ---------------------------------------------------------------- the scenes
  // each: [id, category, title, description, build(group) -> update(t, dt) | undefined]
  const SCENES = [
    ["solar", "Космос", "Солнечная система", "8 планет на орбитах. Чем дальше планета, тем медленнее она летит (время ускорено).", (g) => {
      g.add(H.sphere(1, 0xffb020, 1.4, 40)); const pl = [];
      [["Меркурий", 1.7, 0.1, 0xb9b0a5, 4.15], ["Венера", 2.3, 0.18, 0xe8c17a, 1.62], ["Земля", 3, 0.2, 0x3a8bff, 1], ["Марс", 3.7, 0.14, 0xff5a30, 0.53],
       ["Юпитер", 5, 0.5, 0xd9a874, 0.084], ["Сатурн", 6.3, 0.42, 0xe8d39a, 0.034], ["Уран", 7.4, 0.3, 0x8be6ff, 0.012], ["Нептун", 8.3, 0.29, 0x3a5bff, 0.006]]
        .forEach(([n, r, s, c, sp], i) => { g.add(H.ring(r, 0x556677, 0.35)); const p = new T.Group(), m = H.sphere(s, c, 0.3); p.add(m);
          if (n === "Сатурн") { const ring = new T.Mesh(new T.RingGeometry(s * 1.4, s * 2.3, 48), H.glow(0xe8d39a, 0.5)); ring.material.side = T.DoubleSide; ring.rotation.x = 1.2; p.add(ring); }
          const l = H.label(n, "#cfd8e3", 0.6); l.position.y = s + 0.35; p.add(l); g.add(p); pl.push({ p, r, sp, a: i * 1.3 }); });
      g.add(H.points(1500, () => { const v = new T.Vector3().randomDirection().multiplyScalar(H.rnd(25, 40)); return [v.x, v.y, v.z, 0xffffff]; }, 0.12));
      return (t) => pl.forEach((o) => { const a = o.a + t * o.sp * 0.6; o.p.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); });
    }],
    ["earth", "Космос", "Земля и Луна", "Процедурная планета с океанами, сушей, льдом, облаками и атмосферой. Луна летит вокруг.", (g) => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 256; const x = c.getContext("2d"), img = x.createImageData(512, 256);
      for (let j = 0; j < 256; j++) for (let i = 0; i < 512; i++) { const lo = i / 512 * Math.PI * 2, la = (j / 256 - 0.5) * Math.PI;
        const n = H.noise(Math.cos(lo) * 2.2 + 5, Math.sin(lo) * 2.2 + la * 1.4, la * 2) + H.noise(lo * 3, la * 5) * 0.4, ice = Math.abs(la) > 1.25;
        const col = ice ? [235, 240, 250] : n > 0.25 ? (n > 0.7 ? [140, 120, 90] : [50, 140 - n * 40, 60]) : [20, 60 + n * 40, 150]; img.data.set([...col, 255], (j * 512 + i) * 4); }
      x.putImageData(img, 0, 0); const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
      const e = new T.Mesh(new T.SphereGeometry(2, 64, 40), new T.MeshStandardMaterial({ map: tex, roughness: 0.8 })); g.add(e);
      g.add(new T.Mesh(new T.SphereGeometry(2.12, 48, 32), H.glow(0x4fa8ff, 0.18)));
      const clouds = H.points(2500, () => { const v = new T.Vector3().randomDirection().multiplyScalar(2.05); return [v.x, v.y, v.z, 0xffffff]; }, 0.05, false); g.add(clouds);
      const moon = H.sphere(0.5, 0xbbbbbb, 0.1); g.add(moon); g.add(H.ring(5, 0x666677, 0.3));
      return (t) => { e.rotation.y = t * 0.2; clouds.rotation.y = t * 0.24; moon.position.set(Math.cos(t * 0.3) * 5, 0, Math.sin(t * 0.3) * 5); };
    }],
    ["blackhole", "Космос", "Чёрная дыра", "Горизонт событий, аккреционный диск из 8000 частиц и фотонное кольцо.", (g) => {
      g.add(new T.Mesh(new T.SphereGeometry(1, 48, 32), H.basic(0x000000)));
      const ring = new T.Mesh(new T.TorusGeometry(1.12, 0.04, 12, 100), H.glow(0xffd9a0)); ring.rotation.x = Math.PI / 2; g.add(ring);
      const halo = new T.Mesh(new T.TorusGeometry(1.15, 0.03, 12, 100), H.glow(0xffb060, 0.7)); g.add(halo);
      const disk = H.points(8000, () => { const r = 1.4 + Math.pow(Math.random(), 2) * 4, a = Math.random() * 7; return [Math.cos(a) * r, H.rnd(-0.06, 0.06) * r, Math.sin(a) * r, H.hsl(0.07 - r * 0.01, 1, 0.75 - r * 0.07)]; }, 0.06);
      g.add(disk); return (t) => { disk.rotation.y = -t * 0.5; halo.rotation.z = t * 0.1; };
    }],
    ["galaxy", "Космос", "Спиральная галактика", "20 000 звёзд в 4 рукавах; ядро светится, галактика медленно вращается.", (g) => {
      const gal = H.points(20000, (i) => { const arm = i % 4, r = Math.pow(Math.random(), 1.5) * 7, a = arm * Math.PI / 2 + r * 0.9 + H.rnd(-0.35, 0.35);
        return [Math.cos(a) * r + H.rnd(-0.3, 0.3), H.rnd(-0.2, 0.2) * (1 - r / 8), Math.sin(a) * r + H.rnd(-0.3, 0.3), H.hsl(r < 1.5 ? 0.1 : 0.6 - r * 0.02, 0.7, r < 1.5 ? 0.8 : 0.6)]; }, 0.05);
      g.add(gal); return (t) => { gal.rotation.y = t * 0.08; };
    }],
    ["warp", "Космос", "Гиперпрыжок", "Полёт сквозь звёзды на сверхсветовой скорости.", (g) => {
      const n = 3000, pts = H.points(n, () => [H.rnd(-15, 15), H.rnd(-15, 15), H.rnd(-60, 10), H.hsl(H.rnd(0.55, 0.65), 0.6, 0.85)], 0.12); g.add(pts);
      const pos = pts.geometry.attributes.position;
      return (t, dt) => { for (let i = 0; i < n; i++) { let z = pos.getZ(i) + dt * 40; if (z > 10) z -= 70; pos.setZ(i, z); } pos.needsUpdate = true; };
    }],
    ["saturn", "Космос", "Сатурн крупным планом", "Газовый гигант и кольца из 15 000 ледяных частиц.", (g) => {
      const s = H.sphere(2, 0xe8d39a, 0.25, 48); g.add(s);
      const rings = H.points(15000, () => { const r = H.rnd(2.8, 5), a = Math.random() * 7; return [Math.cos(a) * r, H.rnd(-0.02, 0.02), Math.sin(a) * r, H.hsl(0.12, 0.3, H.rnd(0.5, 0.85))]; }, 0.035, false);
      rings.rotation.x = 0.45; g.add(rings); return (t) => { rings.rotation.y = t * 0.1; s.rotation.y = t * 0.3; };
    }],
    ["comet", "Космос", "Комета", "Ледяное ядро и хвост, который всегда смотрит ОТ Солнца.", (g) => {
      g.add(H.sphere(0.6, 0xffb020, 1.5)); const core = H.sphere(0.15, 0xbfe9ff, 1); g.add(core); g.add(H.ring(5, 0x555577, 0.3));
      const n = 1500, tail = H.points(n, () => [0, 0, 0, 0x9fd8ff], 0.08); g.add(tail); const pos = tail.geometry.attributes.position, life = new Float32Array(n).map(() => Math.random());
      return (t, dt) => { const a = t * 0.4, cp = new T.Vector3(Math.cos(a) * 5, 0, Math.sin(a) * 5); core.position.copy(cp); const away = cp.clone().normalize();
        for (let i = 0; i < n; i++) { life[i] += dt * 0.7; if (life[i] > 1) life[i] = 0; const d = life[i] * 3.5;
          pos.setXYZ(i, cp.x + away.x * d + H.rnd(-0.08, 0.08) * d, H.rnd(-0.08, 0.08) * d, cp.z + away.z * d + H.rnd(-0.08, 0.08) * d); } pos.needsUpdate = true; };
    }],
    ["nebula", "Космос", "Туманность", "Облако газа и пыли, в котором рождаются звёзды.", (g) => {
      const neb = H.points(12000, () => { const v = new T.Vector3().randomDirection().multiplyScalar(Math.pow(Math.random(), 0.5) * 5); v.y *= 0.6;
        return [v.x, v.y, v.z, H.hsl(0.85 + H.noise(v.x, v.y, v.z) * 0.15, 0.8, 0.45)]; }, 0.18); g.add(neb);
      for (let i = 0; i < 12; i++) { const s = H.sphere(0.08, 0xffffff, 2, 8); s.position.randomDirection().multiplyScalar(H.rnd(0.5, 3)); g.add(s); }
      return (t) => { neb.rotation.y = t * 0.03; };
    }],
    ["moon", "Космос", "Фазы Луны", "Солнце светит сбоку, Луна обходит Землю — поэтому мы видим разные фазы.", (g) => {
      const sun = new T.DirectionalLight(0xffffff, 3); sun.position.set(10, 0, 0); g.add(sun); g.add(H.sphere(1.2, 0x3a8bff, 0.1, 40));
      const m = new T.Mesh(new T.SphereGeometry(0.45, 32, 24), new T.MeshStandardMaterial({ color: 0xdddddd, roughness: 1 })); g.add(m); g.add(H.ring(4, 0x666677, 0.4));
      const arrow = H.label("☀ Солнце →", "#ffd27a", 0.9); arrow.position.set(5, 2, 0); g.add(arrow);
      return (t) => { m.position.set(Math.cos(t * 0.4) * 4, 0, Math.sin(t * 0.4) * 4); };
    }],
    ["dna", "Наука", "ДНК", "Двойная спираль: 2 цепочки и пары оснований A–T (красный–синий) и G–C (зелёный–жёлтый).", (g) => {
      const pairs = [[0xff4b4b, 0x3a6bff], [0x2bdc5a, 0xffd21f]];
      for (let i = 0; i < 40; i++) { const y = (i - 20) * 0.3, a = i * 0.5, A = new T.Vector3(Math.cos(a) * 1.5, y, Math.sin(a) * 1.5), B = new T.Vector3(-A.x, y, -A.z);
        const s1 = H.sphere(0.18, 0xbfc7d5, 0.3, 12), s2 = s1.clone(); s1.position.copy(A); s2.position.copy(B); g.add(s1, s2);
        const [c1, c2] = pairs[i % 2], mid = A.clone().add(B).multiplyScalar(0.5); g.add(H.cyl(A, mid, 0.07, c1), H.cyl(mid, B, 0.07, c2)); }
      return (t) => { g.rotation.y = t * 0.3; };
    }],
    ["atom", "Наука", "Атом (модель Бора)", "Ядро из протонов (красные) и нейтронов (серые), электроны на оболочках. Атом натрия: 2 + 8 + 1.", (g) => {
      for (let i = 0; i < 23; i++) { const s = H.sphere(0.2, i < 11 ? 0xff4040 : 0x8899aa, 0.4, 12); s.position.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * 0.6); g.add(s); }
      const el = []; [2, 8, 1].forEach((n, k) => { const r = 1.6 + k * 1.1, ring = H.ring(r, 0x4fa8ff, 0.5); ring.rotation.x = k * 0.6; ring.rotation.z = k * 0.4; g.add(ring);
        for (let i = 0; i < n; i++) { const e = H.sphere(0.1, 0x6fd0ff, 1.5, 10); g.add(e); el.push({ e, r, a: i / n * Math.PI * 2, rx: k * 0.6, rz: k * 0.4, sp: 1.6 - k * 0.4 }); } });
      const l = H.label("Na · натрий", "#9fdcff"); l.position.y = 4.4; g.add(l);
      return (t) => el.forEach((o) => { const a = o.a + t * o.sp, v = new T.Vector3(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); v.applyEuler(new T.Euler(o.rx, 0, o.rz)); o.e.position.copy(v); });
    }],
    ["orbitals", "Наука", "Электронные облака", "Орбитали водорода: s (шар), p (гантель), d (четырёхлистник) — где электрон бывает чаще.", (g) => {
      const mk = (f, c, x) => g.add(H.points(5000, () => { let v, k = 0; do { v = new T.Vector3().randomDirection().multiplyScalar(Math.random() * 1.6); } while (Math.random() > f(v) && ++k < 200); return [v.x + x, v.y, v.z, c]; }, 0.035));
      mk((v) => Math.exp(-v.length() * 2), 0x6fd0ff, -4); mk((v) => Math.pow(v.y / (v.length() + 1e-3), 2) * Math.exp(-v.length()), 0xff6b6b, 0);
      mk((v) => Math.pow((v.x * v.z) / (v.lengthSq() + 1e-3), 2) * 4 * Math.exp(-v.length() * 0.5), 0x2bdc5a, 4);
      ["s", "p", "d"].forEach((t, i) => { const l = H.label(t + "-орбиталь", "#cfd8e3", 0.7); l.position.set(-4 + i * 4, 2.2, 0); g.add(l); });
    }],
    ["h2o", "Молекулы", "Вода H₂O", "Угол между связями 104,5°. Белые — водород, красный — кислород.", (g) => {
      const a = 104.5 / 2 * Math.PI / 180; H.atoms(g, [["O", 0, 0, 0], ["H", Math.sin(a) * 1.3, -Math.cos(a) * 1.3, 0], ["H", -Math.sin(a) * 1.3, -Math.cos(a) * 1.3, 0]], [[0, 1], [0, 2]], 1.4);
    }],
    ["co2", "Молекулы", "Углекислый газ CO₂", "Линейная молекула: O = C = O.", (g) => H.atoms(g, [["C", 0, 0, 0], ["O", 1.6, 0, 0], ["O", -1.6, 0, 0]], [[0, 1], [0, 2]], 1.3)],
    ["ch4", "Молекулы", "Метан CH₄", "Тетраэдр: углерод в центре, 4 водорода по углам (угол 109,5°).", (g) =>
      H.atoms(g, [["C", 0, 0, 0], ["H", 1, 1, 1], ["H", -1, -1, 1], ["H", -1, 1, -1], ["H", 1, -1, -1]], [[0, 1], [0, 2], [0, 3], [0, 4]], 1)],
    ["nh3", "Молекулы", "Аммиак NH₃", "Пирамида: азот наверху, 3 водорода внизу.", (g) =>
      H.atoms(g, [["N", 0, 0.4, 0], ["H", 1.2, -0.3, 0], ["H", -0.6, -0.3, 1.04], ["H", -0.6, -0.3, -1.04]], [[0, 1], [0, 2], [0, 3]], 1.2)],
    ["benzene", "Молекулы", "Бензол C₆H₆", "Плоское кольцо из 6 атомов углерода — основа органической химии.", (g) => {
      const L = [], B = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; L.push(["C", Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0]); L.push(["H", Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0]); B.push([i * 2, i * 2 + 1], [i * 2, ((i + 1) % 6) * 2]); }
      H.atoms(g, L, B, 1); g.add(new T.Mesh(new T.TorusGeometry(0.85, 0.05, 8, 48), H.glow(0x6fd0ff, 0.6)));
    }],
    ["ethanol", "Молекулы", "Спирт C₂H₅OH", "Два углерода и гидроксильная группа OH.", (g) => H.atoms(g, [["C", -0.75, 0, 0], ["C", 0.75, 0, 0], ["O", 1.4, 1.2, 0], ["H", 2.3, 1.2, 0],
      ["H", -1.2, 1, 0], ["H", -1.2, -0.5, 0.9], ["H", -1.2, -0.5, -0.9], ["H", 1.2, -0.5, 0.9], ["H", 1.2, -0.5, -0.9]], [[0, 1], [1, 2], [2, 3], [0, 4], [0, 5], [0, 6], [1, 7], [1, 8]], 1.1)],
    ["nacl", "Молекулы", "Кристалл соли NaCl", "Кубическая решётка: натрий (фиолетовый) и хлор (зелёный) чередуются.", (g) => {
      for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) { const na = ((x + y + z) % 2 + 2) % 2 === 0, s = H.sphere(na ? 0.25 : 0.38, na ? 0xaa66ff : 0x2bdc5a, 0.3, 14); s.position.set(x, y, z); g.add(s); }
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { g.add(H.line([new T.Vector3(-2, a, b), new T.Vector3(2, a, b)], 0x556070)); g.add(H.line([new T.Vector3(a, -2, b), new T.Vector3(a, 2, b)], 0x556070)); g.add(H.line([new T.Vector3(a, b, -2), new T.Vector3(a, b, 2)], 0x556070)); }
    }],
    ["diamond", "Молекулы", "Алмаз", "Каждый атом углерода связан с 4 соседями — поэтому алмаз самый твёрдый.", (g) => {
      const P = [], base = [[0, 0, 0], [0, 2, 2], [2, 0, 2], [2, 2, 0], [3, 3, 3], [3, 1, 1], [1, 3, 1], [1, 1, 3]];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) base.forEach(([x, y, z]) => P.push(new T.Vector3(x + i * 4 - 4, y + j * 4 - 4, z + k * 4 - 4).multiplyScalar(0.55)));
      P.forEach((p) => { const s = H.sphere(0.16, 0x9fdcff, 0.6, 12); s.position.copy(p); g.add(s); });
      for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) if (P[a].distanceTo(P[b]) < 1.0) g.add(H.cyl(P[a], P[b], 0.04, 0x6fb7ff));
    }],
    ["c60", "Молекулы", "Фуллерен C₆₀", "«Футбольный мяч» из 60 атомов углерода: 12 пятиугольников и 20 шестиугольников.", (g) => {
      const ico = new T.IcosahedronGeometry(2.4, 0), p = ico.attributes.position, V = [];
      for (let i = 0; i < p.count; i++) { const v = new T.Vector3().fromBufferAttribute(p, i); if (!V.some((w) => w.distanceTo(v) < 1e-3)) V.push(v); }
      const edge = Math.min(...V.slice(1).map((v) => v.distanceTo(V[0]))), P = [];
      for (let a = 0; a < V.length; a++) for (let b = a + 1; b < V.length; b++) if (V[a].distanceTo(V[b]) < edge * 1.01) P.push(V[a].clone().lerp(V[b], 1 / 3), V[a].clone().lerp(V[b], 2 / 3));
      P.forEach((v) => { const s = H.sphere(0.13, 0x9aa4b5, 0.3, 10); s.position.copy(v); g.add(s); });
      for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) if (P[a].distanceTo(P[b]) < edge / 3 * 1.2) g.add(H.cyl(P[a], P[b], 0.04, 0xff5050));
    }],
    ["lorenz", "Математика", "Аттрактор Лоренца", "Хаос: крошечное изменение начала меняет всё. Линия рисует «бабочку».", (g) => {
      const n = 8000, pos = new Float32Array(n * 3), geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      const line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xff5a5a })); line.frustumCulled = false; g.add(line); let x = 0.1, y = 0, z = 0, k = 0;
      return () => { for (let s = 0; s < 12 && k < n; s++, k++) { const d = 0.006; x += 10 * (y - x) * d; y += (x * (28 - z) - y) * d; z += (x * y - 8 / 3 * z) * d; pos.set([x * 0.15, (z - 25) * 0.15, y * 0.15], k * 3); }
        geo.setDrawRange(0, k); geo.attributes.position.needsUpdate = true; };
    }],
    ["mobius", "Математика", "Лента Мёбиуса", "Поверхность с одной стороной: шарик обойдёт её всю, не переползая через край.", (g) => {
      const f = (u, v) => { const a = u * Math.PI * 2, w = (v - 0.5) * 1.6; return [(2.5 + w * Math.cos(a / 2)) * Math.cos(a), w * Math.sin(a / 2), (2.5 + w * Math.cos(a / 2)) * Math.sin(a)]; };
      g.add(H.param(f, 120, 12, 0xff4b4b)); const ant = H.sphere(0.15, 0xffffff, 1.5, 10); g.add(ant);
      return (t) => { const [x, y, z] = f((t * 0.05) % 1, 0.5 + 0.12 * Math.sign(Math.sin(t * 0.05 * Math.PI))); ant.position.set(x, y, z); };
    }],
    ["klein", "Математика", "Бутылка Клейна", "Поверхность, у которой нет «внутри» и «снаружи».", (g) => {
      g.add(H.param((u, v) => { const a = u * Math.PI * 2, b = v * Math.PI * 2, r = 2.2, c = Math.cos(a / 2), s = Math.sin(a / 2), q = Math.sin(b) * c - Math.sin(2 * b) * s;
        return [(r + q) * Math.cos(a), Math.sin(b) * s + Math.sin(2 * b) * c, (r + q) * Math.sin(a)]; }, 140, 40, 0x6f7bff));
    }],
    ["tesseract", "Математика", "Тессеракт (4D-куб)", "Тень четырёхмерного куба в нашем 3D-мире. Он вращается в 4-м измерении.", (g) => {
      const V = []; for (let i = 0; i < 16; i++) V.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
      const E = []; for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) if ([0, 1, 2, 3].filter((k) => V[a][k] !== V[b][k]).length === 1) E.push([a, b]);
      const pos = new Float32Array(E.length * 6), geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      const ls = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xff4b4b })); ls.frustumCulled = false; g.add(ls);
      const dots = V.map(() => { const s = H.sphere(0.08, 0xffffff, 1, 8); g.add(s); return s; });
      return (t) => { const a = t * 0.6, P = V.map(([x, y, z, w]) => { const x2 = x * Math.cos(a) - w * Math.sin(a), w2 = x * Math.sin(a) + w * Math.cos(a), k = 2.4 / (3 - w2); return new T.Vector3(x2 * k, y * k, z * k); });
        E.forEach(([a1, b1], i) => pos.set([P[a1].x, P[a1].y, P[a1].z, P[b1].x, P[b1].y, P[b1].z], i * 6)); geo.attributes.position.needsUpdate = true; P.forEach((p, i) => dots[i].position.copy(p)); };
    }],
    ["knots", "Математика", "Торические узлы", "Три узла (2,3), (3,5), (2,7) — каждый из них одна замкнутая линия.", (g) => {
      [[2, 3, -4, 0xff4b4b], [3, 5, 0, 0x4fa8ff], [2, 7, 4, 0x2bdc5a]].forEach(([p, q, x, c]) => { const m = new T.Mesh(new T.TorusKnotGeometry(1.1, 0.28, 220, 16, p, q), H.mat(c, 0.35)); m.position.x = x; g.add(m); });
      return (t) => g.children.forEach((m, i) => { m.rotation.x = t * 0.4 + i; m.rotation.y = t * 0.3; });
    }],
    ["tree", "Математика", "Фрактальное дерево", "Каждая ветка — уменьшенная копия всего дерева (рекурсия, 7 уровней).", (g) => {
      const segs = []; (function br(p, d, len, lvl) { const e = p.clone().addScaledVector(d, len); segs.push([p, e, lvl]); if (lvl >= 6) return;
        for (let i = 0; i < 3; i++) { const nd = d.clone().applyAxisAngle(new T.Vector3(1, 0, 0), 0.55).applyAxisAngle(d, i * 2.094 + lvl).normalize(); br(e, nd.lerp(d, 0.25).normalize(), len * 0.7, lvl + 1); } })(new T.Vector3(0, -3, 0), new T.Vector3(0, 1, 0), 2, 0);
      segs.forEach(([a, b, l]) => g.add(l < 4 ? H.cyl(a, b, 0.14 * Math.pow(0.62, l), 0x8a5a33) : H.line([a, b], l === 6 ? 0x6fff8a : 0x9ad36b)));
    }],
    ["menger", "Математика", "Губка Менгера", "Фрактал: из куба вырезают центр каждой грани — и так снова и снова.", (g) => {
      const cubes = []; (function m(x, y, z, s, l) { if (l === 0) { cubes.push([x, y, z, s]); return; } const n = s / 3;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if ((i === 0) + (j === 0) + (k === 0) < 2) m(x + i * n, y + j * n, z + k * n, n, l - 1); })(0, 0, 0, 4.5, 3);
      const inst = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), H.mat(0xff3b3b, 0.3), cubes.length), d = new T.Object3D();
      cubes.forEach(([x, y, z, s], i) => { d.position.set(x, y, z); d.scale.setScalar(s * 0.98); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); g.add(inst);
    }],
    ["sierpinski", "Математика", "Пирамида Серпинского", "Пирамида из пирамид: 4 уровня, 256 маленьких тетраэдров.", (g) => {
      const C = [new T.Vector3(1, 1, 1), new T.Vector3(-1, -1, 1), new T.Vector3(-1, 1, -1), new T.Vector3(1, -1, -1)], out = [];
      (function s(c, sz, l) { if (!l) { out.push([c, sz]); return; } C.forEach((v) => s(c.clone().addScaledVector(v, sz / 2), sz / 2, l - 1)); })(new T.Vector3(), 2.4, 4);
      const geo = new T.BufferGeometry().setFromPoints([C[0], C[1], C[2], C[0], C[3], C[1], C[0], C[2], C[3], C[1], C[3], C[2]]); geo.computeVertexNormals();
      const inst = new T.InstancedMesh(geo, H.mat(0xffb02e, 0.4, { side: T.DoubleSide }), out.length), d = new T.Object3D();
      out.forEach(([c, sz], i) => { d.position.copy(c); d.scale.setScalar(sz); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); g.add(inst);
    }],
    ["wave", "Математика", "Волновая поверхность", "z = sin(r − t): круги расходятся как от камня в воде.", (g) => {
      const geo = new T.PlaneGeometry(12, 12, 90, 90); geo.rotateX(-Math.PI / 2); g.add(new T.Mesh(geo, H.mat(0x2b7bff, 0.35, { wireframe: true }))); const p = geo.attributes.position;
      return (t) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, Math.sin(r * 1.6 - t * 3) * 0.5 / (1 + r * 0.15)); } p.needsUpdate = true; };
    }],
    ["mandel", "Математика", "Множество Мандельброта", "Знаменитый фрактал как 3D-рельеф: высота = через сколько шагов точка «убегает».", (g) => {
      const N = 160, geo = new T.PlaneGeometry(9, 9, N, N); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position, col = [];
      for (let i = 0; i < p.count; i++) { const cx = p.getX(i) / 3.2 - 0.6, cy = p.getZ(i) / 3.2; let x = 0, y = 0, k = 0; while (k < 60 && x * x + y * y < 4) { [x, y] = [x * x - y * y + cx, 2 * x * y + cy]; k++; }
        p.setY(i, k === 60 ? 0.9 : k / 60 * 1.6); const c = k === 60 ? new T.Color(0x220000) : H.hsl(k / 60 * 0.7, 0.9, 0.5); col.push(c.r, c.g, c.b); }
      geo.setAttribute("color", new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: T.DoubleSide })));
    }],
    ["sunflower", "Математика", "Подсолнух (золотой угол)", "1500 семечек, каждое повёрнуто на 137,5° — так растут настоящие подсолнухи.", (g) => {
      const ga = Math.PI * (3 - Math.sqrt(5)), n = 1500, inst = new T.InstancedMesh(new T.SphereGeometry(0.07, 8, 6), H.mat(0x8a5a1a, 0.3), n), d = new T.Object3D();
      for (let i = 0; i < n; i++) { const r = Math.sqrt(i) * 0.12, a = i * ga; d.position.set(Math.cos(a) * r, -r * r * 0.03, Math.sin(a) * r); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); inst.setColorAt(i, H.hsl(0.08 - i / 20000, 0.8, 0.25 + i / 6000)); }
      g.add(inst);
      for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2, p = new T.Mesh(new T.SphereGeometry(1, 12, 8), H.mat(0xffd21f, 0.4)); p.scale.set(1.2, 0.05, 0.35); p.position.set(Math.cos(a) * 5.4, -0.7, Math.sin(a) * 5.4); p.rotation.y = -a; g.add(p); }
    }],
    ["spiro", "Математика", "Спирограф 3D", "Кривая из двух вращений рисует цветочный узор в пространстве.", (g) => {
      const pts = []; for (let i = 0; i <= 3000; i++) { const t = i / 3000 * Math.PI * 22; pts.push(new T.Vector3(1.9 * Math.cos(t) + 1.7 * Math.cos(t * 1.9 / 1.1), Math.sin(t * 0.5) * 1.2, 1.9 * Math.sin(t) - 1.7 * Math.sin(t * 1.9 / 1.1))); }
      const geo = new T.BufferGeometry().setFromPoints(pts), col = []; pts.forEach((_, i) => { const c = H.hsl(i / pts.length); col.push(c.r, c.g, c.b); }); geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      g.add(new T.Line(geo, new T.LineBasicMaterial({ vertexColors: true })));
    }],
    ["pendulums", "Физика", "Волна маятников", "15 маятников разной длины: они то образуют волну, то хаос, то снова выстраиваются.", (g) => {
      const P = []; for (let i = 0; i < 15; i++) { const L = 1.2 + i * 0.16, piv = new T.Group(); piv.position.set(0, 3, (i - 7) * 0.45);
        const bob = H.sphere(0.18, H.hsl(i / 15).getHex(), 0.5, 12); bob.position.y = -L; piv.add(H.line([new T.Vector3(), new T.Vector3(0, -L, 0)], 0x8899aa), bob); g.add(piv); P.push({ piv, w: 2 * Math.PI * (30 - i) / 30 }); }
      const bar = H.box(0.1, 0.1, 7.2, 0x556070, 0.2); bar.position.y = 3; g.add(bar);
      return (t) => P.forEach((o) => { o.piv.rotation.z = 0.5 * Math.cos(o.w * t * 0.5); });
    }],
    ["cradle", "Физика", "Колыбель Ньютона", "Импульс передаётся через шары: ударил первый — отлетел последний.", (g) => {
      const P = []; for (let i = 0; i < 5; i++) { const piv = new T.Group(); piv.position.set((i - 2) * 0.82, 2.5, 0); const b = H.sphere(0.4, 0xd8dee9, 0.1, 24); b.material.metalness = 1; b.material.roughness = 0.1; b.position.y = -3;
        piv.add(H.line([new T.Vector3(0, 0, -0.8), new T.Vector3(0, -3, 0), new T.Vector3(0, 0, 0.8)], 0x8899aa), b); g.add(piv); P.push(piv); }
      const top = H.box(4.6, 0.1, 1.8, 0x333a45, 0.1); top.position.y = 2.55; g.add(top);
      return (t) => { const s = Math.sin(t * 2.6) * 0.6; P[0].rotation.z = s < 0 ? s : 0; P[4].rotation.z = s > 0 ? s : 0; };
    }],
    ["interference", "Физика", "Интерференция волн", "Два источника: где гребни встречаются — волна выше, где гребень встречает впадину — тишина.", (g) => {
      const geo = new T.PlaneGeometry(12, 12, 110, 110); geo.rotateX(-Math.PI / 2); g.add(new T.Mesh(geo, H.mat(0x4fa8ff, 0.4, { wireframe: true }))); const p = geo.attributes.position;
      return (t) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r1 = Math.hypot(x - 2, z), r2 = Math.hypot(x + 2, z); p.setY(i, (Math.sin(r1 * 2.5 - t * 4) + Math.sin(r2 * 2.5 - t * 4)) * 0.25); } p.needsUpdate = true; };
    }],
    ["magnet", "Физика", "Магнитное поле", "Силовые линии: выходят из северного полюса (красный) и входят в южный (синий).", (g) => {
      const n = H.box(0.6, 1, 0.6, 0xff3b3b, 0.4), s = H.box(0.6, 1, 0.6, 0x3a6bff, 0.4); n.position.y = 0.5; s.position.y = -0.5; g.add(n, s);
      const R = [1.2, 2, 3, 4.2], path = (k, th, Rr) => { const r = Rr * Math.pow(Math.sin(th), 2); return new T.Vector3(r * Math.sin(th), r * Math.cos(th), 0).applyAxisAngle(new T.Vector3(0, 1, 0), k / 12 * Math.PI * 2); };
      for (let k = 0; k < 12; k++) for (const Rr of R) { const pts = []; for (let i = 0; i <= 80; i++) pts.push(path(k, 0.05 + i / 80 * (Math.PI - 0.1), Rr)); g.add(H.line(pts, 0x6fd0ff, 0.6)); }
      const fl = []; for (let i = 0; i < 60; i++) { const m = H.sphere(0.05, 0xffffff, 2, 6); g.add(m); fl.push({ m, k: Math.random() * 12 | 0, R: R[i % 4], o: Math.random() }); }
      return (t) => fl.forEach((f) => f.m.position.copy(path(f.k, 0.05 + ((f.o + t * 0.15) % 1) * (Math.PI - 0.1), f.R)));
    }],
    ["doublependulum", "Физика", "Двойной маятник", "Простейшая хаотическая система. След показывает путь нижнего груза.", (g) => {
      let a1 = 2, a2 = 2.5, w1 = 0, w2 = 0; const L = 1.8, piv = new T.Vector3(0, 2.5, 0), b1 = H.sphere(0.2, 0xff4b4b, 0.6), b2 = H.sphere(0.2, 0x4fa8ff, 0.8); g.add(b1, b2);
      const rod = H.line([piv, piv, piv], 0xbfc7d5); rod.frustumCulled = false; g.add(rod); const n = 1500, tp = new Float32Array(n * 3), tg = new T.BufferGeometry(); tg.setAttribute("position", new T.BufferAttribute(tp, 3));
      const trail = new T.Line(tg, new T.LineBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.7 })); trail.frustumCulled = false; g.add(trail); let k = 0;
      return (t, dt) => { for (let s = 0; s < 8; s++) { const h = Math.min(dt, 0.03) / 8, G = 9.81, d = a1 - a2, den = 3 - Math.cos(2 * d);
          const e1 = (-G * 3 * Math.sin(a1) - G * Math.sin(a1 - 2 * a2) - 2 * Math.sin(d) * (w2 * w2 * L + w1 * w1 * L * Math.cos(d))) / (L * den);
          const e2 = (2 * Math.sin(d) * (w1 * w1 * L * 2 + G * 2 * Math.cos(a1) + w2 * w2 * L * Math.cos(d))) / (L * den); w1 += e1 * h; w2 += e2 * h; a1 += w1 * h; a2 += w2 * h; }
        const p1 = piv.clone().add(new T.Vector3(Math.sin(a1) * L, -Math.cos(a1) * L, 0)), p2 = p1.clone().add(new T.Vector3(Math.sin(a2) * L, -Math.cos(a2) * L, 0));
        b1.position.copy(p1); b2.position.copy(p2); rod.geometry.setFromPoints([piv, p1, p2]); tp.copyWithin(3, 0, (n - 1) * 3); tp.set([p2.x, p2.y, p2.z], 0); k = Math.min(n, k + 1); tg.setDrawRange(0, k); tg.attributes.position.needsUpdate = true; };
    }],
    ["prism", "Физика", "Призма и радуга", "Белый свет разлагается на 7 цветов: каждый цвет преломляется по-своему.", (g) => {
      const pr = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 2, 3), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0 })); pr.rotation.x = Math.PI / 2; g.add(pr);
      g.add(H.line([new T.Vector3(-7, -0.6, 0), new T.Vector3(-0.6, 0, 0)], 0xffffff));
      ["#ff0000", "#ff7f00", "#ffff00", "#00ff00", "#0077ff", "#4b0082", "#8f00ff"].forEach((c, i) => g.add(H.line([new T.Vector3(0.6, 0, 0), new T.Vector3(7, -0.8 - i * 0.35, 0)], c)));
    }],
    ["sound", "Физика", "Звуковая волна", "Звук — это сжатия и разрежения воздуха: частицы колеблются, волна бежит вперёд.", (g) => {
      const n = 3000, pts = H.points(n, () => [0, 0, 0, 0x6fd0ff], 0.06); g.add(pts); const pos = pts.geometry.attributes.position, B = Array.from({ length: n }, () => [H.rnd(-7, 7), H.rnd(-1.5, 1.5), H.rnd(-1.5, 1.5)]);
      const sp = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 0.3, 32), H.mat(0x333a45, 0.2)); sp.rotation.z = Math.PI / 2; sp.position.x = -7.4; g.add(sp);
      return (t) => { B.forEach(([x, y, z], i) => pos.setXYZ(i, x + Math.sin(x * 1.4 - t * 6) * 0.35, y, z)); pos.needsUpdate = true; sp.position.x = -7.4 + Math.sin(-7 * 1.4 - t * 6) * 0.2; };
    }],
    ["fireworks", "Физика", "Фейерверк", "Ракеты взрываются, искры падают под действием гравитации.", (g) => {
      const n = 6000, pts = H.points(n, () => [0, -100, 0, 0xffffff], 0.09); g.add(pts); const pos = pts.geometry.attributes.position, col = pts.geometry.attributes.color, V = new Float32Array(n * 3), L = new Float32Array(n); let k = 0, next = 0;
      return (t, dt) => { if (t > next) { next = t + H.rnd(0.4, 1); const c = H.hsl(Math.random()), o = new T.Vector3(H.rnd(-4, 4), H.rnd(1, 4), H.rnd(-3, 3));
          for (let i = 0; i < 400; i++) { const v = new T.Vector3().randomDirection().multiplyScalar(H.rnd(1, 3.5)), j = k++ % n; pos.setXYZ(j, o.x, o.y, o.z); V.set([v.x, v.y, v.z], j * 3); L[j] = 1; col.setXYZ(j, c.r, c.g, c.b); } }
        for (let i = 0; i < n; i++) { if (L[i] <= 0) continue; L[i] -= dt * 0.5; V[i * 3 + 1] -= 2.5 * dt; pos.setXYZ(i, pos.getX(i) + V[i * 3] * dt, pos.getY(i) + V[i * 3 + 1] * dt, pos.getZ(i) + V[i * 3 + 2] * dt);
          if (L[i] <= 0) pos.setY(i, -100); } pos.needsUpdate = col.needsUpdate = true; };
    }],
    ["balls", "Физика", "Прыгающие шары", "40 шаров с гравитацией и упругими отскоками от пола и стен.", (g) => {
      g.add(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(8, 6, 8)), new T.LineBasicMaterial({ color: 0xff3b3b })));
      const B = []; for (let i = 0; i < 40; i++) { const r = H.rnd(0.15, 0.4), m = H.sphere(r, H.hsl(Math.random()).getHex(), 0.4, 16); m.position.set(H.rnd(-3, 3), H.rnd(-1, 2.5), H.rnd(-3, 3)); g.add(m); B.push({ m, r, v: new T.Vector3(H.rnd(-3, 3), H.rnd(-1, 3), H.rnd(-3, 3)) }); }
      return (t, dt) => B.forEach((b) => { b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); const p = b.m.position;
        for (const [ax, lim] of [["x", 4], ["y", 3], ["z", 4]]) { if (p[ax] < -lim + b.r) { p[ax] = -lim + b.r; b.v[ax] = Math.abs(b.v[ax]); if (ax === "y" && b.v.y < 2) b.v.y = H.rnd(5, 8); } if (p[ax] > lim - b.r) { p[ax] = lim - b.r; b.v[ax] = -Math.abs(b.v[ax]); } } });
    }],
    ["tornado", "Физика", "Торнадо", "Воронка из 6000 частиц: внизу узкая, вверху широкая, всё закручивается.", (g) => {
      const n = 6000, pts = H.points(n, () => [0, 0, 0, 0xb9c3cf], 0.07, false); g.add(pts); const pos = pts.geometry.attributes.position, P = Array.from({ length: n }, () => ({ h: Math.random(), a: Math.random() * 7, o: Math.random() }));
      return (t, dt) => { P.forEach((p, i) => { p.h += dt * 0.12; if (p.h > 1) p.h = 0; p.a += dt * (4 - p.h * 2); const r = 0.2 + p.h * p.h * 3.5 + p.o * 0.3; pos.setXYZ(i, Math.cos(p.a) * r, p.h * 7 - 3.5, Math.sin(p.a) * r); }); pos.needsUpdate = true; };
    }],
    ["swarm", "Физика", "Рой частиц", "10 000 частиц притягиваются к невидимому центру, который летает по кругу.", (g) => {
      const n = 10000, pts = H.points(n, () => { const v = new T.Vector3().randomDirection().multiplyScalar(4); return [v.x, v.y, v.z, H.hsl(H.rnd(0.95, 1.05), 0.9, 0.6)]; }, 0.04); g.add(pts);
      const pos = pts.geometry.attributes.position, V = new Float32Array(n * 3);
      return (t, dt) => { const a = new T.Vector3(Math.sin(t * 0.7) * 3, Math.cos(t * 0.9) * 2, Math.sin(t * 0.5) * 3);
        for (let i = 0; i < n; i++) { const dx = a.x - pos.getX(i), dy = a.y - pos.getY(i), dz = a.z - pos.getZ(i), d = Math.hypot(dx, dy, dz) + 0.3, f = 6 / (d * d);
          V[i * 3] = (V[i * 3] + dx * f * dt) * 0.99; V[i * 3 + 1] = (V[i * 3 + 1] + dy * f * dt) * 0.99; V[i * 3 + 2] = (V[i * 3 + 2] + dz * f * dt) * 0.99;
          pos.setXYZ(i, pos.getX(i) + V[i * 3] * dt, pos.getY(i) + V[i * 3 + 1] * dt, pos.getZ(i) + V[i * 3 + 2] * dt); } pos.needsUpdate = true; };
    }],
    ["matrix", "Мир", "Цифровой дождь", "Зелёные потоки данных падают вниз в 3D.", (g) => {
      const n = 4000, pts = H.points(n, () => [H.rnd(-8, 8), H.rnd(-5, 5), H.rnd(-8, 8), 0x2bff6a], 0.1); g.add(pts); const pos = pts.geometry.attributes.position, sp = new Float32Array(n).map(() => H.rnd(1, 5));
      return (t, dt) => { for (let i = 0; i < n; i++) { let y = pos.getY(i) - sp[i] * dt; if (y < -5) y = 5; pos.setY(i, y); } pos.needsUpdate = true; };
    }],
    ["city", "Мир", "Голографический город", "Процедурный город из 400 небоскрёбов со светящимися окнами и машинами.", (g) => {
      const n = 400, inst = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x3a4a66, emissive: 0x16203a, metalness: 0.6, roughness: 0.35 }), n), d = new T.Object3D();
      const grid = new T.GridHelper(17, 34, 0xff3b3b, 0x441010); grid.position.y = -2; g.add(grid);
      for (let i = 0; i < n; i++) { const x = (i % 20 - 10) * 0.8, z = ((i / 20 | 0) - 10) * 0.8, h = H.rnd(0.3, 1) * (3 - Math.hypot(x, z) * 0.25) + 0.2; d.position.set(x, Math.max(0.2, h) / 2 - 2, z); d.scale.set(0.6, Math.max(0.2, h), 0.6); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }
      g.add(inst); g.add(H.points(3000, () => [(Math.random() * 20 | 0) * 0.8 - 8 + H.rnd(-0.31, 0.31), H.rnd(-2, 0.5), (Math.random() * 20 | 0) * 0.8 - 8 + H.rnd(-0.31, 0.31), Math.random() < 0.5 ? 0xffd27a : 0x6fd0ff], 0.09));
      const cars = H.points(200, () => [0, 0, 0, 0xff3b3b], 0.12); g.add(cars); const cp = cars.geometry.attributes.position;
      return (t) => { for (let i = 0; i < 200; i++) { const lane = (i % 20 - 10) * 0.8 + 0.4, s = ((t * 0.05 + i * 0.37) % 1) * 16 - 8; i % 2 ? cp.setXYZ(i, lane, -1.95, s) : cp.setXYZ(i, s, -1.95, lane); } cp.needsUpdate = true; };
    }],
    ["terrain", "Мир", "Полёт над горами", "Бесконечный процедурный ландшафт: снег, скалы, лес, вода.", (g) => {
      const N = 80, geo = new T.PlaneGeometry(14, 14, N, N); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position, col = new Float32Array(p.count * 3); geo.setAttribute("color", new T.BufferAttribute(col, 3));
      g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
      return (t) => { for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - t * 1.2, h = Math.max(-0.4, (H.noise(x * 0.3, z * 0.3) + H.noise(x * 0.7, z * 0.7) * 0.4) * 1.6);
          p.setY(i, h - 1); col.set(h < -0.35 ? [0.1, 0.3, 0.7] : h < 0.4 ? [0.15, 0.45, 0.15] : h < 1.1 ? [0.4, 0.35, 0.3] : [0.95, 0.95, 1], i * 3); }
        p.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals(); };
    }],
    ["ocean", "Мир", "Океан", "Волны из трёх синусоид — так рисуют воду в играх.", (g) => {
      const geo = new T.PlaneGeometry(16, 16, 100, 100); geo.rotateX(-Math.PI / 2); g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x0a4d8c, roughness: 0.2, metalness: 0.3, flatShading: true }))); const p = geo.attributes.position, base = Float32Array.from(p.array);
      return (t) => { for (let i = 0; i < p.count; i++) { const x = base[i * 3], z = base[i * 3 + 2]; let y = 0; for (const [dx, dz, f, a] of [[1, 0.3, 0.9, 0.35], [-0.4, 1, 1.4, 0.2], [0.7, -0.7, 2.3, 0.08]]) y += Math.sin((x * dx + z * dz) * f + t * f * 1.3) * a; p.setY(i, y - 1); }
        p.needsUpdate = true; geo.computeVertexNormals(); };
    }],
    ["volcano", "Мир", "Вулкан", "Извержение: лава вылетает из кратера и стекает по склонам.", (g) => {
      const cone = new T.Mesh(new T.CylinderGeometry(0.6, 3.5, 3, 32, 1, true), H.mat(0x3b2a22, 0.05)); cone.position.y = -1.5; g.add(cone);
      const n = 3000, pts = H.points(n, () => [0, -100, 0, 0xff5a00], 0.12); g.add(pts); const pos = pts.geometry.attributes.position, V = Array.from({ length: n }, () => [0, 0, 0, 0]); let k = 0;
      return (t, dt) => { for (let i = 0; i < 30; i++) { const j = k++ % n; pos.setXYZ(j, 0, 0, 0); V[j] = [H.rnd(-1.5, 1.5), H.rnd(4, 8), H.rnd(-1.5, 1.5), 1]; }
        for (let i = 0; i < n; i++) { const v = V[i]; if (v[3] <= 0) continue; v[1] -= 9.8 * dt; let x = pos.getX(i) + v[0] * dt, y = pos.getY(i) + v[1] * dt, z = pos.getZ(i) + v[2] * dt; const r = Math.hypot(x, z), surf = -r * 0.86 + 0.5;
          if (y < surf && r > 0.6) { y = surf; v[1] = 0; v[0] = x / r * 1.2; v[2] = z / r * 1.2; v[3] -= dt * 0.25; } if (y < -3 || v[3] <= 0) { y = -100; v[3] = 0; } pos.setXYZ(i, x, y, z); } pos.needsUpdate = true; };
    }],
    ["heart", "Мир", "Сердце", "3D-сердце бьётся с частотой 72 удара в минуту.", (g) => {
      const m = H.param((u, v) => { const a = u * Math.PI * 2, b = v * Math.PI, k = Math.pow(Math.sin(a), 3), h = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 16;
        return [k * 2.6 * Math.sin(b), h * 2.6 * Math.sin(b), Math.cos(b) * 1.2]; }, 80, 40, 0xff1a3a);
      g.add(m); return (t) => { const ph = (t * 1.2) % 1, s = 1 + (ph < 0.15 ? Math.sin(ph / 0.15 * Math.PI) * 0.12 : ph < 0.3 ? Math.sin((ph - 0.15) / 0.15 * Math.PI) * 0.06 : 0); m.scale.setScalar(s); };
    }],
    ["clock", "Мир", "Голографические часы", "Настоящее время твоего компьютера в 3D.", (g) => {
      g.add(H.ring(3, 0xff3b3b, 0.9)); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, d = H.box(0.08, 0.08, 0.4, 0xffffff, 1); d.position.set(Math.sin(a) * 2.6, 0, -Math.cos(a) * 2.6); d.rotation.y = -a; g.add(d); }
      const hand = (len, w, c) => { const p = new T.Group(), m = H.box(w, 0.06, len, c, 0.9); m.position.z = -len / 2; p.add(m); g.add(p); return p; };
      const hh = hand(1.5, 0.14, 0xffffff), mm = hand(2.3, 0.09, 0xffffff), ss = hand(2.5, 0.04, 0xff3b3b);
      return () => { const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = d.getHours() % 12 + m / 60; ss.rotation.y = -s / 60 * Math.PI * 2; mm.rotation.y = -m / 60 * Math.PI * 2; hh.rotation.y = -h / 12 * Math.PI * 2; };
    }],
    ["cube3", "Мир", "Кубик 3×3", "Пазл-кубик сам себя перемешивает: 27 кубиков и повороты граней.", (g) => {
      const cols = [0xff3b3b, 0xff8a00, 0xffffff, 0xffd21f, 0x2bdc5a, 0x3a6bff], C = [];
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const m = new T.Mesh(new T.BoxGeometry(0.95, 0.95, 0.95), cols.map((c) => new T.MeshStandardMaterial({ color: c, roughness: 0.4 }))); m.position.set(x, y, z); g.add(m); C.push(m); }
      let move = null;
      return (t, dt) => { if (!move) { const ax = ["x", "y", "z"][Math.random() * 3 | 0], layer = (Math.random() * 3 | 0) - 1, piv = new T.Group(); g.add(piv);
          C.filter((c) => Math.round(c.position[ax]) === layer).forEach((c) => piv.attach(c)); move = { piv, ax, a: 0, dir: Math.random() < 0.5 ? 1 : -1 }; }
        move.a = Math.min(Math.PI / 2, move.a + dt * 4); move.piv.rotation[move.ax] = move.a * move.dir;
        if (move.a >= Math.PI / 2) { [...move.piv.children].forEach((c) => { g.attach(c); c.position.round(); }); g.remove(move.piv); move = null; } };
    }],
    ["snow", "Мир", "Снежный шар", "Стеклянный шар, внутри домик, ёлки и снег, который кружится.", (g) => {
      g.add(new T.Mesh(new T.SphereGeometry(3, 48, 32), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, roughness: 0, clearcoat: 1, depthWrite: false })));
      const house = H.box(1.2, 0.9, 1, 0x8a5a33, 0.1); house.position.y = -1.6; g.add(house); const roof = new T.Mesh(new T.ConeGeometry(1, 0.8, 4), H.mat(0xff3b3b, 0.2)); roof.position.y = -0.75; roof.rotation.y = Math.PI / 4; g.add(roof);
      for (let i = 0; i < 3; i++) { const tr = new T.Mesh(new T.ConeGeometry(0.4, 1.2, 8), H.mat(0x1f7a3a, 0.2)); tr.position.set(-1.5 + i * 1.5, -1.5, 1.2); g.add(tr); }
      const n = 1500, sn = H.points(n, () => { const v = new T.Vector3().randomDirection().multiplyScalar(Math.random() * 2.8); return [v.x, v.y, v.z, 0xffffff]; }, 0.06, false); g.add(sn); const pos = sn.geometry.attributes.position;
      return (t, dt) => { for (let i = 0; i < n; i++) { let y = pos.getY(i) - dt * 0.4; if (y < -2) y = 2.5; pos.setXYZ(i, pos.getX(i) + Math.sin(t + i) * dt * 0.2, y, pos.getZ(i)); } pos.needsUpdate = true; };
    }],
    ["fireflies", "Мир", "Светлячки", "300 светлячков летают по волнам и мерцают.", (g) => {
      const n = 300, pts = H.points(n, () => [0, 0, 0, 0xd8ff6a], 0.15); g.add(pts); const pos = pts.geometry.attributes.position, S = Array.from({ length: n }, () => [Math.random() * 7, Math.random() * 7, H.rnd(0.2, 0.6)]);
      return (t) => { S.forEach(([a, b, s], i) => pos.setXYZ(i, Math.sin(t * s + a) * 5, Math.sin(t * s * 1.3 + b) * 2.5, Math.cos(t * s * 0.8 + a * b) * 5)); pos.needsUpdate = true; pts.material.opacity = 0.7 + Math.sin(t * 4) * 0.3; };
    }],
    ["bridge", "Мир", "Мост и поезд", "Подвесной мост и поезд, который ездит туда и обратно.", (g) => {
      for (const s of [-1, 1]) { for (const z of [-0.8, 0.8]) { const tw = H.box(0.3, 6, 0.3, 0xff3b3b, 0.3); tw.position.set(s * 3, 0, z); g.add(tw); }
        const pts = []; for (let i = 0; i <= 40; i++) { const x = -8 + i * 0.4; pts.push(new T.Vector3(x, Math.abs(x) < 3 ? 3 - (9 - x * x) * 0.22 : 3 - (Math.abs(x) - 3) * 0.9, s * 0.8)); } g.add(H.line(pts, 0xffd27a)); }
      const deck = H.box(16, 0.15, 1.8, 0x333a45, 0.1); deck.position.y = -0.9; g.add(deck); const train = new T.Group(); for (let i = 0; i < 4; i++) { const c = H.box(1.4, 0.6, 0.9, i ? 0x3a6bff : 0xffd21f, 0.3); c.position.x = -i * 1.5; train.add(c); } train.position.y = -0.5; g.add(train);
      return (t) => { train.position.x = Math.sin(t * 0.4) * 6; train.scale.x = Math.cos(t * 0.4) > 0 ? 1 : -1; };
    }],
  ];
  const BY = Object.fromEntries(SCENES.map((s, i) => [s[0], i]));
  // camera distance / height per world (default 11)
  const CAM = { solar: [20, 0.55], galaxy: [15, 0.6], city: [15, 0.55], terrain: [13, 0.45], ocean: [15, 0.4], saturn: [13, 0.3], nacl: [10, 0.4],
    diamond: [10, 0.4], menger: [9, 0.45], interference: [14, 0.6], wave: [14, 0.6], mandel: [12, 0.8], sunflower: [12, 0.9], pendulums: [12, 0.2],
    fireworks: [14, 0.2], balls: [14, 0.35], magnet: [13, 0.2], swarm: [13, 0.3], matrix: [13, 0.2], bridge: [15, 0.25], tornado: [13, 0.15],
    nebula: [12, 0.3], comet: [13, 0.6], moon: [12, 0.6], earth: [9, 0.3], sound: [14, 0.3], prism: [13, 0.1], volcano: [12, 0.35], clock: [8, 0.9] };

  // ---------------------------------------------------------------- engine
  async function init() {
    if (T) return true;
    try { T = await import(`http://${LINK}/web/three.module.js`); }
    catch (e) { $("worldsMsg").textContent = "3D-движок ещё не готов: нажми 📱 LINK один раз (скачаются файлы) и открой снова."; return false; }
    $("worldsMsg").textContent = "";
    renderer = new T.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = T.ACESFilmicToneMapping;
    $("worldsStage").appendChild(renderer.domElement);
    scene = new T.Scene(); scene.background = new T.Color(0x030409);
    camera = new T.PerspectiveCamera(55, 1, 0.1, 300);
    scene.add(new T.HemisphereLight(0xbfd0ff, 0x150505, 1.1));
    const key = new T.DirectionalLight(0xffffff, 1.8); key.position.set(5, 8, 6); scene.add(key);
    const red = new T.PointLight(0xff3030, 40, 40); red.position.set(-6, 3, -4); scene.add(red);
    buildMenu(); resize(); addEventListener("resize", resize); mouse(renderer.domElement);
    return true;
  }
  function buildMenu() {
    const box = $("worldsList"); box.innerHTML = ""; let lastCat = "";
    SCENES.forEach(([id, cat, title], i) => {
      if (cat !== lastCat) { const h = document.createElement("div"); h.className = "w-cat"; h.textContent = cat; box.appendChild(h); lastCat = cat; }
      const b = document.createElement("button"); b.className = "w-item"; b.dataset.i = i; b.innerHTML = `<span>${String(i + 1).padStart(2, "0")}</span>${title}`;
      b.onclick = () => load(i); box.appendChild(b);
    });
  }
  function load(i) {
    idx = (i + SCENES.length) % SCENES.length;
    if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    root = new T.Group(); scene.add(root);
    const [id, cat, title, desc, build] = SCENES[idx], g = new T.Group(); root.add(g);
    try { cur = build(g) || null; } catch (e) { console.error("world", id, e); cur = null; }
    const [cd, cp] = CAM[id] || [11, 0.35];
    view.tYaw = view.yaw = 0.6; view.tPitch = view.pitch = cp; view.tDist = view.dist = id === "warp" ? 0.1 : cd;
    $("worldsTitle").textContent = title; $("worldsDesc").textContent = desc; $("worldsCount").textContent = `${idx + 1} / ${SCENES.length} · ${cat}`;
    document.querySelectorAll(".w-item").forEach((b) => b.classList.toggle("on", +b.dataset.i === idx));
    const on = document.querySelector(".w-item.on"); if (on) on.scrollIntoView({ block: "nearest" });
    if (window.ultronSfx) window.ultronSfx("whoosh");
  }
  function resize() { if (!renderer) return; const w = innerWidth, h = innerHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function frame(t) {
    if (!open) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    if (cur) try { cur(t / 1000, dt); } catch (e) { console.error(e); cur = null; }
    if (view.auto && performance.now() - lastHand > 1500 && !drag) view.tYaw += dt * 0.12;
    view.yaw += (view.tYaw - view.yaw) * 0.12; view.pitch += (view.tPitch - view.pitch) * 0.12; view.dist += (view.tDist - view.dist) * 0.12;
    const cp = Math.cos(view.pitch); camera.position.set(Math.sin(view.yaw) * cp * view.dist, Math.sin(view.pitch) * view.dist, Math.cos(view.yaw) * cp * view.dist);
    camera.lookAt(0, 0, 0); updateHandUi();
    renderer.render(scene, camera); raf = requestAnimationFrame(frame);
  }
  // ---------------------------------------------------------------- mouse
  let drag = false;
  function mouse(c) {
    let lx = 0, ly = 0;
    c.addEventListener("pointerdown", (e) => { drag = true; lx = e.clientX; ly = e.clientY; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => { if (!drag) return; view.tYaw -= (e.clientX - lx) * 0.006; view.tPitch = clampP(view.tPitch + (e.clientY - ly) * 0.005); lx = e.clientX; ly = e.clientY; });
    c.addEventListener("pointerup", () => { drag = false; });
    c.addEventListener("wheel", (e) => { view.tDist = Math.max(0.1, Math.min(40, view.tDist * (1 + e.deltaY * 0.001))); });
  }
  const clampP = (p) => Math.max(-1.3, Math.min(1.4, p));
  // ---------------------------------------------------------------- hands
  let lastHand = 0, grab = null, zoom0 = null, swipe = { x: null, t: 0 };
  function onHands(list) {
    const now = performance.now(); if (!list.length) { grab = null; zoom0 = null; swipe.x = null; return; } lastHand = now;
    const st = list.slice(0, 2).map((h) => { const lm = h.lm, size = Math.hypot(lm[0][0] - lm[9][0], lm[0][1] - lm[9][1]) || 1e-3;
      const pin = Math.hypot(lm[4][0] - lm[8][0], lm[4][1] - lm[8][1]) / size, ext = [8, 12, 16, 20].filter((k) => Math.hypot(lm[k][0] - lm[0][0], lm[k][1] - lm[0][1]) / size > 1.6).length;
      return { x: lm[9][0], y: lm[9][1], pin: pin < 0.35, open: ext >= 4 }; });
    if (st.length === 2 && st[0].pin && st[1].pin) {          // two hands pinched: zoom
      const d = Math.hypot(st[0].x - st[1].x, st[0].y - st[1].y); if (zoom0 == null) zoom0 = { d, dist: view.tDist };
      view.tDist = Math.max(0.1, Math.min(40, zoom0.dist * zoom0.d / Math.max(0.02, d))); grab = null; return;
    }
    zoom0 = null; const h = st[0];
    if (h.pin) { if (!grab) grab = { x: h.x, y: h.y, yaw: view.tYaw, pitch: view.tPitch };
      view.tYaw = grab.yaw - (h.x - grab.x) * 7; view.tPitch = clampP(grab.pitch + (h.y - grab.y) * 5); swipe.x = null; return; }
    grab = null;
    if (!h.open || now < swipe.t) { swipe.x = null; return; }
    if (swipe.x == null || now - swipe.s > 450) { swipe.x = h.x; swipe.s = now; return; }
    if (Math.abs(h.x - swipe.x) > 0.28) { load(idx + (h.x > swipe.x ? 1 : -1)); swipe = { x: null, t: now + 700 }; }
  }
  function updateHandUi() {
    const live = performance.now() - lastHand < 500, el = $("worldsHand"); if (!el) return;
    el.textContent = !live ? "✋ рука не видна" : grab ? "● ВРАЩАЮ" : zoom0 ? "● ЗУМ" : "○ РУКА"; el.classList.toggle("on", live);
  }
  function connect() {
    if (ws && ws.readyState <= 1) return;
    try { ws = new WebSocket(`ws://${LINK}/ui`); } catch (e) { return; }
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === "hands" && open && (m.mode === "scene" || !m.hands.length)) onHands(m.hands); };
    ws.onclose = () => { if (open) setTimeout(connect, 1500); };
  }
  function find(q) {
    if (q in BY) return BY[q];
    const s = String(q).toLowerCase().trim();
    let i = SCENES.findIndex(([id, , title]) => title.toLowerCase().includes(s) || id === s);
    if (i < 0) i = SCENES.findIndex(([, , title]) => s.includes(title.toLowerCase().split(/[ (]/)[0]));
    return i < 0 ? null : i;
  }
  // ---------------------------------------------------------------- public
  window.ultronWorlds = {
    list: () => SCENES.map(([id, cat, title]) => ({ id, cat, title })),
    async show(id) {
      $("worlds").classList.remove("hidden");
      if (!(await init())) return false;
      if (!open) { open = true; resize(); connect(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
      const want = typeof id === "number" ? id : id != null && id !== "" ? find(id) : root ? idx : 0;
      if (want == null) { if (!root) load(0); return false; }
      if (!root || want !== idx) load(want);
      return true;
    },
    hide() { open = false; cancelAnimationFrame(raf); $("worlds").classList.add("hidden"); },
    isOpen: () => open, next() { load(idx + 1); }, prev() { load(idx - 1); }, feedHands: (h) => onHands(h), current: () => SCENES[idx][0], count: () => SCENES.length,
  };
  document.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") window.ultronWorlds.hide(); else if (e.key === "ArrowRight") load(idx + 1); else if (e.key === "ArrowLeft") load(idx - 1);
  });
  $("worldsClose").onclick = () => window.ultronWorlds.hide();
  $("worldsPrev").onclick = () => load(idx - 1); $("worldsNext").onclick = () => load(idx + 1);
})();
