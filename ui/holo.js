// Ultron 3D hologram: objects you grab and turn with your hand (tracked by the phone camera).
// Loaded by index.html. three.js and the hand stream come from Ultron Link on 127.0.0.1:8766.
(function () {
  const LINK = "127.0.0.1:8766";
  const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
  let T = null, renderer, scene, camera, objects = [], world, handGroups = [], ws, open = false, raf = 0;
  let hands = [], grab = null, two = null, lastHand = 0;
  const el = () => document.getElementById("holo");

  async function init() {
    if (T) return true;
    try { T = await import(`http://${LINK}/web/three.module.js`); }
    catch (e) { document.getElementById("holoMsg").textContent = "3D engine not ready yet - open 📱 LINK once (it downloads the files), then try again."; return false; }
    const host = document.getElementById("holoStage");
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    scene = new T.Scene();
    scene.fog = new T.FogExp2(0x040507, 0.06);
    camera = new T.PerspectiveCamera(55, 1, 0.1, 100);
    camera.position.set(0, 0.4, 7);
    scene.add(new T.AmbientLight(0xffffff, 0.35));
    const key = new T.PointLight(0xff3030, 60, 30); key.position.set(3, 4, 5); scene.add(key);
    const rim = new T.PointLight(0x66ccff, 25, 30); rim.position.set(-4, -2, 3); scene.add(rim);
    world = new T.Group(); scene.add(world);
    const grid = new T.GridHelper(20, 40, 0xff2a2a, 0x331010); grid.position.y = -2.2;
    grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);
    addObject("ico", -2.4, 0.3, 0); addObject("knot", 0, 0.3, 0); addObject("cube", 2.4, 0.3, 0);
    for (let i = 0; i < 2; i++) handGroups.push(makeHand());
    resize(); addEventListener("resize", resize);
    mouseControls(renderer.domElement);
    return true;
  }

  function material() {
    return new T.MeshStandardMaterial({ color: 0x220606, emissive: 0xff2020, emissiveIntensity: 0.55,
      metalness: 0.7, roughness: 0.25, transparent: true, opacity: 0.88 });
  }
  function addObject(kind, x = (Math.random() - 0.5) * 4, y = 0.3, z = 0) {
    const geo = kind === "ico" ? new T.IcosahedronGeometry(0.9, 1)
      : kind === "knot" ? new T.TorusKnotGeometry(0.6, 0.2, 120, 16)
      : kind === "cube" ? new T.BoxGeometry(1.3, 1.3, 1.3)
      : kind === "ring" ? new T.TorusGeometry(0.8, 0.12, 16, 80)
      : new T.OctahedronGeometry(0.9);
    const mesh = new T.Mesh(geo, material());
    const wire = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: 0xff6b6b, transparent: true, opacity: 0.55 }));
    mesh.add(wire);
    mesh.position.set(x, y, z);
    mesh.userData = { spin: 0.002 + Math.random() * 0.004, base: 1 };
    world.add(mesh); objects.push(mesh);
    return mesh;
  }
  function makeHand() {
    const g = new T.Group();
    const dots = new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(new Float32Array(63), 3)),
      new T.PointsMaterial({ color: 0xffffff, size: 0.09 }));
    const pos = new Float32Array(BONES.length * 6);
    const lines = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pos, 3)),
      new T.LineBasicMaterial({ color: 0xff3b3b }));
    g.add(dots, lines); g.visible = false; scene.add(g);
    g.userData = { dots, lines };
    return g;
  }

  // hand landmark (x,y in 0..1, z relative) -> point in the scene
  function toWorld(p, depth) {
    return new T.Vector3((p[0] - 0.5) * 9, (0.5 - p[1]) * 6 + 0.3, depth + (-p[2]) * 6);
  }
  function handDepth(lm) {  // bigger hand on camera = closer
    const s = Math.hypot(lm[0][0] - lm[9][0], lm[0][1] - lm[9][1]);
    return Math.max(-3, Math.min(3, (s - 0.18) * 18));
  }
  const pinchOf = (lm) => Math.hypot(lm[4][0] - lm[8][0], lm[4][1] - lm[8][1]) / (Math.hypot(lm[0][0] - lm[9][0], lm[0][1] - lm[9][1]) || 1e-3);
  const roll = (lm) => Math.atan2(lm[17][1] - lm[5][1], lm[17][0] - lm[5][0]);   // turning the hand
  const pitch = (lm) => Math.atan2(lm[9][1] - lm[0][1], lm[9][2] - lm[0][2]);

  function updateHands() {
    const now = performance.now();
    handGroups.forEach((g, i) => {
      const h = hands[i];
      g.visible = !!h && now - lastHand < 600;
      if (!g.visible) return;
      const d = handDepth(h.lm), pts = h.lm.map((p) => toWorld(p, d));
      const dp = g.userData.dots.geometry.attributes.position, lp = g.userData.lines.geometry.attributes.position;
      pts.forEach((v, k) => dp.setXYZ(k, v.x, v.y, v.z));
      BONES.forEach(([a, b], k) => { lp.setXYZ(k * 2, pts[a].x, pts[a].y, pts[a].z); lp.setXYZ(k * 2 + 1, pts[b].x, pts[b].y, pts[b].z); });
      dp.needsUpdate = lp.needsUpdate = true;
      h.tip = pts[4].clone().add(pts[8]).multiplyScalar(0.5);
      h.pinched = pinchOf(h.lm) < (h.wasPinched ? 0.5 : 0.33);   // hysteresis: no flicker
      h.wasPinched = h.pinched;
    });
    const live = hands.filter((h) => h.tip && now - lastHand < 600);
    // two hands pinching = scale + turn the grabbed (or nearest) object
    if (live.length === 2 && live[0].pinched && live[1].pinched) {
      const dist = live[0].tip.distanceTo(live[1].tip), ang = Math.atan2(live[1].tip.y - live[0].tip.y, live[1].tip.x - live[0].tip.x);
      if (!two) {
        const mid = live[0].tip.clone().add(live[1].tip).multiplyScalar(0.5);
        const obj = (grab && grab.obj) || nearest(mid, 99);
        two = obj && { obj, dist, ang, scale: obj.scale.x, rotZ: obj.rotation.z };
      }
      if (two) {
        two.obj.scale.setScalar(Math.max(0.25, Math.min(4, two.scale * dist / (two.dist || 1e-3))));
        two.obj.rotation.z = two.rotZ + (ang - two.ang);
        glow(two.obj, true);
      }
      return;
    }
    if (two) { glow(two.obj, false); two = null; }
    const h = live[0];
    if (h && h.pinched) {
      if (!grab) {
        const obj = nearest(h.tip, 2.2);
        if (obj) grab = { obj, off: obj.position.clone().sub(h.tip), roll: roll(h.lm), pitch: pitch(h.lm),
                          rz: obj.rotation.z, rx: obj.rotation.x, ry: obj.rotation.y, x0: h.tip.x };
      }
      if (grab) {
        grab.obj.position.lerp(h.tip.clone().add(grab.off), 0.5);
        grab.obj.rotation.z = grab.rz - (roll(h.lm) - grab.roll) * 1.4;
        grab.obj.rotation.x = grab.rx + (pitch(h.lm) - grab.pitch) * 1.4;
        glow(grab.obj, true);
      }
    } else if (grab) { glow(grab.obj, false); grab = null; }
  }
  function nearest(p, maxD) {
    let best = null, bd = maxD;
    for (const o of objects) { const d = o.position.distanceTo(p); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  function glow(o, on) { o.material.emissiveIntensity = on ? 1.4 : 0.55; }

  function frame(t) {
    if (!open) return;
    updateHands();
    for (const o of objects) if (o !== (grab && grab.obj) && o !== (two && two.obj)) { o.rotation.y += o.userData.spin; }
    world.rotation.y += drag.vx; drag.vx *= 0.94;
    renderer.render(scene, camera);
    const st = document.getElementById("holoState");
    const live = hands.length && performance.now() - lastHand < 600;
    st.textContent = !live ? "WAITING FOR HAND — open HANDS → 3D HOLOGRAM on the phone" : (two ? "SCALE / TURN" : grab ? "● GRABBED" : "○ HAND TRACKED");
    st.classList.toggle("live", !!live);
    raf = requestAnimationFrame(frame);
  }
  function resize() {
    if (!renderer) return;
    const host = document.getElementById("holoStage"), w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  // mouse fallback: drag to spin the whole scene, wheel to zoom
  const drag = { on: false, x: 0, vx: 0 };
  function mouseControls(c) {
    c.addEventListener("pointerdown", (e) => { drag.on = true; drag.x = e.clientX; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => { if (drag.on) { drag.vx = (e.clientX - drag.x) * 0.004; drag.x = e.clientX; } });
    c.addEventListener("pointerup", () => { drag.on = false; });
    c.addEventListener("wheel", (e) => { camera.position.z = Math.max(3, Math.min(14, camera.position.z + e.deltaY * 0.005)); });
  }
  function connect() {
    if (ws && ws.readyState <= 1) return;
    try { ws = new WebSocket(`ws://${LINK}/ui`); } catch (e) { return; }
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.t === "hands") { if (m.mode === "scene" || !m.hands.length) { hands = m.hands; if (m.hands.length) lastHand = performance.now(); } }
    };
    ws.onclose = () => { if (open) setTimeout(connect, 1500); };
  }

  window.ultronHolo = {
    async show() {
      el().classList.remove("hidden");
      if (!(await init())) return;
      document.getElementById("holoMsg").textContent = "";
      open = true; resize(); connect(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    hide() { open = false; el().classList.add("hidden"); cancelAnimationFrame(raf); if (grab) grab = null; },
    add() { if (T) addObject(["ico", "knot", "cube", "ring", "octa"][Math.floor(Math.random() * 5)]); },
    reset() {
      if (!T) return;
      objects.forEach((o) => world.remove(o)); objects = [];
      addObject("ico", -2.4, 0.3, 0); addObject("knot", 0, 0.3, 0); addObject("cube", 2.4, 0.3, 0);
      world.rotation.set(0, 0, 0); camera.position.set(0, 0.4, 7);
    },
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) window.ultronHolo.hide(); });
})();
