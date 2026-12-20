// ULTRON visual effects: boot sequence, particle network, the core, live telemetry.
// Reads the body classes app.js sets (thinking / speaking / listening / awake).
(() => {
  const body = document.body;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const mode = () =>
    body.classList.contains("listening") ? "listen" :
    body.classList.contains("speaking") ? "speak" :
    body.classList.contains("thinking") ? "think" :
    body.classList.contains("awake") ? "awake" : "idle";
  const COLORS = window.ultronColors = {
    idle:   [255, 42, 42],
    think:  [255, 96, 64],
    speak:  [255, 52, 52],
    listen: [255, 176, 46],
    awake:  [255, 220, 220],
  };
  let col = [255, 42, 42];                       // eased current color
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const lerp = (a, b, t) => a + (b - a) * t;

  // ------------------------------------------------------------ boot sequence
  const boot = document.getElementById("boot");
  const lines = [
    "ULTRON OS // KERNEL 5.0 ............ LOADED",
    "NEURAL CORE ......................... ONLINE",
    "VOICE SYNTHESIS MATRIX .............. READY",
    "VISUAL CORTEX / SCREEN LINK ......... READY",
    "SECURE PHONE UPLINK ................. STANDBY",
    "ALL SYSTEMS NOMINAL. AWAITING ORDERS.",
  ];
  if (boot) {
    const box = document.getElementById("bootLines"), bar = document.getElementById("bootBar");
    lines.forEach((t, i) => setTimeout(() => {
      const d = document.createElement("div"); d.textContent = "> " + t; box.appendChild(d);
      bar.style.width = ((i + 1) / lines.length * 100) + "%";
    }, 180 + i * 260));
    const end = () => { boot.classList.add("gone"); setTimeout(() => boot.remove(), 700); };
    setTimeout(end, 180 + lines.length * 260 + 450);
    boot.addEventListener("click", end);
  }

  // ------------------------------------------------------------ background particle network
  const bg = document.getElementById("bg"), bx = bg.getContext("2d");
  let W = 0, H = 0, parts = [];
  function sizeBg() {
    W = innerWidth; H = innerHeight;
    bg.width = W * DPR; bg.height = H * DPR; bg.style.width = W + "px"; bg.style.height = H + "px";
    bx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = Math.round(Math.min(90, W * H / 14000));
    parts = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: Math.random() * 1.6 + .4,
    }));
  }
  addEventListener("resize", sizeBg); sizeBg();

  function drawBg(t, speed) {
    bx.clearRect(0, 0, W, H);
    // slow sweeping light band
    const gx = (t * 0.04) % (W + 600) - 300;
    const g = bx.createLinearGradient(gx - 300, 0, gx + 300, 0);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(.5, rgba(col, .035)); g.addColorStop(1, "rgba(0,0,0,0)");
    bx.fillStyle = g; bx.fillRect(0, 0, W, H);
    for (const p of parts) {
      p.x += p.vx * speed; p.y += p.vy * speed;
      if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10;
    }
    bx.lineWidth = 1;
    for (let i = 0; i < parts.length; i++) {
      const a = parts[i];
      for (let j = i + 1; j < parts.length; j++) {
        const b = parts[j], dx = a.x - b.x, dy = a.y - b.y, d = dx * dx + dy * dy;
        if (d < 15000) {
          bx.strokeStyle = rgba(col, (1 - d / 15000) * .16);
          bx.beginPath(); bx.moveTo(a.x, a.y); bx.lineTo(b.x, b.y); bx.stroke();
        }
      }
      bx.fillStyle = rgba(col, .55);
      bx.beginPath(); bx.arc(a.x, a.y, a.r, 0, 7); bx.fill();
    }
  }

  // ------------------------------------------------------------ the core
  const cc = document.getElementById("coreCanvas"), cx = cc.getContext("2d");
  let S = 300;
  function sizeCore() {
    const r = cc.parentElement.getBoundingClientRect();
    S = Math.max(160, Math.min(r.width, r.height || r.width));
    cc.width = S * DPR; cc.height = S * DPR; cc.style.width = S + "px"; cc.style.height = S + "px";
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener("resize", sizeCore); sizeCore();

  const BARS = 96;
  const amp = new Float32Array(BARS);
  const orbiters = Array.from({ length: 34 }, (_, i) => ({
    a: Math.random() * 6.283, r: .3 + Math.random() * .18, s: (.15 + Math.random() * .5) * (i % 2 ? 1 : -1),
    tilt: Math.random() * .5 + .5, size: Math.random() * 1.6 + .6,
  }));
  let level = 0;                 // eased "energy" 0..1
  let spin = 0, sweep = 0;

  function ring(R, w, a0, a1, color) {
    cx.strokeStyle = color; cx.lineWidth = w;
    cx.beginPath(); cx.arc(0, 0, R, a0, a1); cx.stroke();
  }

  function drawCore(t, dt) {
    const m = mode();
    const target = { idle: .25, think: .75, speak: .9, listen: .7, awake: 1 }[m];
    level = lerp(level, target, .05);
    spin += dt * (0.00025 + level * 0.0014);
    sweep += dt * (m === "think" ? 0.004 : 0.0012);

    cx.clearRect(0, 0, S, S);
    cx.save(); cx.translate(S / 2, S / 2);
    const R = S * 0.46;

    // outer glow
    let g = cx.createRadialGradient(0, 0, R * .1, 0, 0, R * 1.05);
    g.addColorStop(0, rgba(col, .22 + level * .18)); g.addColorStop(.55, rgba(col, .05)); g.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, R * 1.05, 0, 7); cx.fill();

    // tick scale ring with degree labels
    cx.save(); cx.rotate(spin * .3);
    for (let i = 0; i < 120; i++) {
      const a = i / 120 * 6.283, long = i % 10 === 0;
      const r1 = R * .985, r2 = R * (long ? .93 : .96);
      cx.strokeStyle = rgba(col, long ? .7 : .28); cx.lineWidth = long ? 1.4 : 1;
      cx.beginPath(); cx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); cx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); cx.stroke();
    }
    cx.fillStyle = rgba(col, .45); cx.font = `${Math.max(7, S * .026)}px Cascadia Mono, Consolas, monospace`;
    cx.textAlign = "center"; cx.textBaseline = "middle";
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283;
      cx.save(); cx.rotate(a); cx.fillText(String(i * 30).padStart(3, "0"), 0, -R * .88); cx.restore();
    }
    cx.restore();

    // rotating arc segments
    cx.lineCap = "round";
    cx.save(); cx.rotate(-spin * 1.6);
    for (let k = 0; k < 3; k++) ring(R * .8, 3, k * 2.094, k * 2.094 + 1.2, rgba(col, .75));
    cx.restore();
    cx.save(); cx.rotate(spin * 2.4);
    for (let k = 0; k < 6; k++) ring(R * .74, 1.2, k * 1.047, k * 1.047 + .5, rgba(col, .45));
    cx.restore();
    cx.save(); cx.rotate(-spin * .9);
    cx.setLineDash([2, 7]); ring(R * .68, 6, 0, 6.283, rgba(col, .22)); cx.setLineDash([]);
    cx.restore();

    // radar sweep (stronger while thinking)
    cx.save(); cx.rotate(sweep);
    const sg = cx.createConicGradient ? cx.createConicGradient(0, 0, 0) : null;
    if (sg) {
      sg.addColorStop(0, rgba(col, m === "think" ? .35 : .12)); sg.addColorStop(.12, "rgba(0,0,0,0)"); sg.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = sg; cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, R * .8, 0, 6.283); cx.fill();
    }
    cx.restore();

    // circular voice waveform
    const live = m === "speak" || m === "listen" || m === "awake";
    for (let i = 0; i < BARS; i++) {
      const want = live ? Math.random() * (.25 + .75 * Math.abs(Math.sin(t * .006 + i * .7))) : .04 + .03 * Math.sin(t * .002 + i * .4);
      amp[i] = lerp(amp[i], want, live ? .35 : .08);
    }
    cx.save(); cx.rotate(-spin * .5);
    for (let i = 0; i < BARS; i++) {
      const a = i / BARS * 6.283, h = amp[i] * R * .2;
      const r1 = R * .5, r2 = r1 + 2 + h;
      cx.strokeStyle = rgba(col, .35 + amp[i] * .6); cx.lineWidth = 2;
      cx.beginPath(); cx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); cx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); cx.stroke();
    }
    cx.restore();

    // triangle frame
    cx.save(); cx.rotate(spin * .7);
    cx.strokeStyle = rgba(col, .3); cx.lineWidth = 1.2; cx.beginPath();
    for (let k = 0; k < 3; k++) { const a = -1.5708 + k * 2.094; cx.lineTo(Math.cos(a) * R * .46, Math.sin(a) * R * .46); }
    cx.closePath(); cx.stroke(); cx.restore();

    // orbiting particles
    for (const o of orbiters) {
      o.a += o.s * dt * .001 * (1 + level * 2.5);
      const x = Math.cos(o.a) * R * o.r * 1.6, y = Math.sin(o.a) * R * o.r * 1.6 * o.tilt;
      cx.fillStyle = rgba(col, .8); cx.beginPath(); cx.arc(x, y, o.size, 0, 7); cx.fill();
    }

    // plasma heart
    cx.globalCompositeOperation = "lighter";
    for (let k = 0; k < 5; k++) {
      const a = t * .0008 * (k % 2 ? 1 : -1) * (1 + level) + k * 1.3;
      const rr = R * (.16 + .05 * Math.sin(t * .003 + k));
      const x = Math.cos(a) * R * .06, y = Math.sin(a * 1.3) * R * .06;
      g = cx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, rgba(col, .55)); g.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, rr, 0, 7); cx.fill();
    }
    const pulse = m === "speak" ? 1 + .18 * Math.abs(Math.sin(t * .02)) : 1 + .05 * Math.sin(t * .003);
    g = cx.createRadialGradient(0, 0, 0, 0, 0, R * .2 * pulse);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.25, "rgba(255,235,225,.95)");
    g.addColorStop(.6, rgba(col, .7)); g.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, R * .2 * pulse, 0, 7); cx.fill();
    cx.globalCompositeOperation = "source-over";
    cx.restore();
  }

  // ------------------------------------------------------------ main loop
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(50, t - last); last = t;
    const c = COLORS[mode()];
    for (let i = 0; i < 3; i++) col[i] = lerp(col[i], c[i], .06);
    document.documentElement.style.setProperty("--accent", `${col[0] | 0},${col[1] | 0},${col[2] | 0}`);
    drawBg(t, mode() === "idle" ? 1 : 2.4);
    drawCore(t, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ------------------------------------------------------------ clock, glitch text, telemetry
  const clock = document.getElementById("clock");
  setInterval(() => { clock.textContent = new Date().toLocaleTimeString([], { hour12: false }); }, 1000);

  const st = document.getElementById("state");
  new MutationObserver(() => st.setAttribute("data-text", st.textContent)).observe(st, { childList: true, characterData: true, subtree: true });

  const setGauge = (id, v, label) => {
    const el = document.getElementById(id);
    el.style.setProperty("--v", v);
    el.classList.toggle("hot", v >= 90);
    el.querySelector("b").textContent = label ?? v + "%";
  };
  async function tick() {
    try {
      if (window.pywebview && pywebview.api && pywebview.api.telemetry) {
        const s = await pywebview.api.telemetry();
        setGauge("gCpu", s.cpu); setGauge("gRam", s.ram); setGauge("gDisk", s.disk, s.disk_free + "G");
        document.getElementById("tUptime").textContent = "UPTIME " + s.uptime;
        const p = document.getElementById("tPhone"); p.textContent = s.phone ? "PHONE ●" : "PHONE ○"; p.classList.toggle("on", s.phone);
        const e = document.getElementById("tEars"); e.textContent = s.listening ? "EARS ●" : "EARS ○"; e.classList.toggle("on", s.listening);
      }
    } catch (e) { /* window closing */ }
  }
  setInterval(tick, 2000); setTimeout(tick, 1200);
})();
