{
/* "Usta mısın?": arıza bulma oyunu. Metinler, vakalar ve maliyetler sayfadaki #g JSON'undan gelir. */
const G = JSON.parse(document.getElementById('g').textContent), T = G.t, SIM = G.sim;
const $ = s => document.querySelector(s), root = $('#game');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fill = (s, v) => s.replace('%1', v);
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const FONT = 'Barlow, system-ui, sans-serif';

/* Günün araçları: herkes için aynı sıra */
const day = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date());
const rng = seed => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = seed => { const r = rng(seed), a = Object.keys(SIM); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 5); };

let S;                                   // oyun durumu
const KEY = 'carpulse-usta';
const save = () => { if (S.daily) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* kayıt yoksa oyun yine sürer */ } };
const fresh = (seed, daily) => ({ day, daily, order: pick(seed), n: 0, results: [], car: null });
const newCar = () => ({ score: 100, tests: [], wrong: [], state: 'play' });
const start = () => {
  let old; try { old = JSON.parse(localStorage.getItem(KEY)); } catch { /* yok */ }
  const ok = old && old.day === day && Array.isArray(old.order) && old.order.length === 5 && old.order.every(k => SIM[k]) && Array.isArray(old.results);
  S = ok ? old : fresh('carpulse' + day, true);
  S.car ??= newCar();
  render();
};

/* Motor simülasyonu */
const E = { rpm: 800, gas: 0, t: 0, ang: 0, mis: [0, 0, 0, 0], temp: 90, o2: [], ph: 0 };
const cur = () => SIM[S.order[S.n]];
const resetEngine = () => { Object.assign(E, { rpm: 800, gas: 0, mis: [0, 0, 0, 0], temp: cur().temp ?? 90, o2: [], ph: 0 }); };
const warmUp = () => { resetEngine(); for (let i = 0; i < 240; i++) step(0.03); E.mis.fill(0); }; // ekran dolu başlasın
const step = dt => {
  const c = cur(); E.t += dt;
  const hunt = (c.rough ?? 0) * Math.max(0, 1 - E.gas * 3) * (45 * Math.sin(E.t * 5.1) + 35 * Math.sin(E.t * 8.7));
  const goal = 800 + E.gas * 4200 + hunt + 6 * Math.sin(E.t * 2.3);
  E.rpm += (goal - E.rpm) * Math.min(1, dt * (goal > E.rpm ? 3.2 : 2.2));
  E.ang += E.rpm / 60 * dt;
  E.ph += dt * (0.8 + E.rpm / 1600);
  if (c.mis) E.mis[c.mis - 1] += E.rpm / 120 * dt * 0.55;
  const target = (c.temp ?? 90) + (c.temp ? -E.gas * 6 : E.gas * 3);
  E.temp += (target - E.temp) * dt * 0.15;
  const sq = Math.tanh(3 * Math.sin(E.ph * 2 * Math.PI));
  const front = 0.45 + 0.36 * sq + 0.02 * Math.sin(E.t * 31);
  const rear = c.rear ? 0.45 + 0.31 * Math.tanh(3 * Math.sin((E.ph - 0.09) * 2 * Math.PI)) : 0.66 + 0.02 * Math.sin(E.t * 0.9);
  E.o2.push([E.t, front, rear]); while (E.o2.length && E.o2[0][0] < E.t - 7) E.o2.shift();
};
const values = () => {
  const c = cur(), k = Math.min(1, Math.max(0, (E.rpm - 900) / 1600));
  const trim = c.a + (c.b - c.a) * k + 1.4 * Math.sin(E.t * 1.7);
  const volt = (c.volt ?? 14.2) + (c.volt ? -0.12 : 0.05) * E.gas + 0.04 * Math.sin(E.t * 3);
  return { rpm: Math.round(E.rpm / 10) * 10, trim: (trim >= 0 ? '+' : '−') + Math.abs(Math.round(trim)) + ' %', temp: Math.round(E.temp) + ' °C', volt: volt.toFixed(1).replace('.', G.dec) + ' V', maf: (3.8 * E.rpm / 800 * (c.maf ?? 1)).toFixed(1).replace('.', G.dec) + ' g/s', mis: E.mis.map(Math.floor).join(' ') };
};

/* Motor sesi: ateşleme frekansında testere dişi; tekleyen silindir alt frekansta duyulur */
let au = null;
const sound = on => {
  if (!on) { au?.ctx.close(); au = null; return; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.Q.value = 1.2; g.gain.value = 0.09; f.connect(g).connect(ctx.destination);
  const osc = (type, vol) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; v.gain.value = vol; o.connect(v).connect(f); o.start(); return [o, v]; };
  au = { ctx, f, g, a: osc('sawtooth', 0.8), b: osc('triangle', 0.7), c: osc('square', 0) };
};
const hum = () => {
  if (!au) return; const n = au.ctx.currentTime, hz = E.rpm / 30, set = (p, v) => p.setTargetAtTime(v, n, 0.04);
  set(au.a[0].frequency, hz); set(au.b[0].frequency, hz * 2.01); set(au.c[0].frequency, hz / 4); set(au.c[1].gain, cur().mis ? 0.9 : 0);
  set(au.f.frequency, 160 + E.rpm * 0.22); set(au.g.gain, 0.07 + E.gas * 0.06);
};

/* Tuval yardımcıları */
const fit = (cv, ratio) => { const w = cv.clientWidth, h = Math.round(w * ratio), d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.height = h + 'px'; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [x, w, h]; };
const TAU = Math.PI * 2, A0 = Math.PI * 0.8, A1 = Math.PI * 2.2;

const drawDash = cv => {
  const small = cv.clientWidth < 480, [x, w, h] = fit(cv, small ? 0.62 : 0.44), R = h * 0.5, cx = w / 2, cy = h * 0.56;
  x.lineCap = 'butt'; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 0; i <= 28; i++) {
    const a = A0 + (A1 - A0) * i / 28, big = i % 4 === 0, r1 = R * (big ? 0.84 : 0.9);
    x.strokeStyle = i >= 25 ? '#ff5a4d' : '#ece8e1'; x.lineWidth = big ? 3 : 1.2;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.lineTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98); x.stroke();
    if (big) { x.fillStyle = '#ece8e1'; x.font = `700 ${R * 0.17}px "Barlow Condensed", ${FONT}`; x.fillText(i / 4, cx + Math.cos(a) * R * 0.68, cy + Math.sin(a) * R * 0.68); }
  }
  x.fillStyle = '#9da5ad'; x.font = `400 ${Math.max(13, R * 0.1)}px ${FONT}`; x.fillText('x1000', cx, cy + R * 0.42);
  const na = A0 + (A1 - A0) * E.rpm / 7000;
  x.strokeStyle = '#ffa62b'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx - Math.cos(na) * R * 0.14, cy - Math.sin(na) * R * 0.14); x.lineTo(cx + Math.cos(na) * R * 0.82, cy + Math.sin(na) * R * 0.82); x.stroke();
  x.fillStyle = '#ffa62b'; x.beginPath(); x.arc(cx, cy, R * 0.08, 0, TAU); x.fill();
  if (small) return;
  // Hararet ve voltaj ibreleri
  const mini = (mx, lab, k, lo, hi) => { const r = R * 0.42, my = cy + R * 0.22, a = t => Math.PI * (1.15 + 0.7 * t); x.strokeStyle = '#ece8e1'; x.lineWidth = 2; x.beginPath(); x.arc(mx, my, r, a(0), a(1)); x.stroke(); x.fillStyle = '#9da5ad'; x.font = `400 14px ${FONT}`; x.fillText(lo, mx + Math.cos(a(0)) * r, my + Math.sin(a(0)) * r + 16); x.fillText(hi, mx + Math.cos(a(1)) * r, my + Math.sin(a(1)) * r + 16); x.fillText(lab, mx, my + 26); const n = a(Math.min(1, Math.max(0, k))); x.strokeStyle = '#ffa62b'; x.lineWidth = 3; x.beginPath(); x.moveTo(mx, my); x.lineTo(mx + Math.cos(n) * r * 0.86, my + Math.sin(n) * r * 0.86); x.stroke(); };
  mini(cx - R * 1.62, T.v.temp, (E.temp - 50) / 80, 'C', 'H');
  mini(cx + R * 1.62, T.v.volt, ((cur().volt ?? 14.2) - 11) / 5, '11', '16');
};

const drawScope = cv => {
  const [x, w, h] = fit(cv, cv.clientWidth < 480 ? 0.5 : 0.3), line = (i, y0, hh, col, lab) => {
    x.fillStyle = col; x.font = `400 14px ${FONT}`; x.textAlign = 'left'; x.textBaseline = 'top'; x.fillText(lab, 0, y0);
    x.strokeStyle = '#2b3136'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, y0 + 20 + hh); x.lineTo(w, y0 + 20 + hh); x.stroke();
    x.strokeStyle = col; x.lineWidth = 2.4; x.lineJoin = 'round'; x.beginPath();
    E.o2.forEach((p, k) => { const px = w - (E.t - p[0]) / 7 * w, py = y0 + 20 + hh * (1 - p[i]); k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
  };
  const hh = h / 2 - 26; line(1, 4, hh - 4, '#ffa62b', T.front); line(2, h / 2, hh, '#8aafcf', T.rear);
};

/* Kaputun altı: çalışan motorun kesiti ve suçlu parça */
const PIN = { vacuum: [262, 92], maf: [150, 62], filter: [742, 372], coil: [382, 92], cat: [752, 214], exleak: [628, 176], thermostat: [212, 236], alternator: [226, 356], cap: [872, 318], purge: [300, 34] };
const parts = [];
const drawXray = (cv, id) => {
  const W = 960, H = 440, [x, w] = fit(cv, H / W), z = w / W, c = SIM[id]; x.scale(z, z);
  const pipe = (pts, col, wd) => { x.strokeStyle = col; x.lineWidth = wd; x.lineJoin = x.lineCap = 'round'; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke(); };
  const box = (a, b, ww, hh, col, r = 6) => { x.fillStyle = col; x.beginPath(); x.roundRect(a, b, ww, hh, r); x.fill(); };
  const lab = (s, a, b, al = 'center') => { x.fillStyle = '#9da5ad'; x.font = `400 ${Math.max(14, Math.min(26, 12.5 / z))}px ${FONT}`; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(s, a, b); };
  const intake = [[70, 62], [560, 62]], ex = [[600, 176], [650, 176], [690, 214], [930, 214]];
  // sabit parçalar
  pipe(intake, '#22303c', 34); pipe(ex, '#3a2a22', 30);
  box(24, 34, 56, 56, '#2b3136'); for (let i = 0; i < 5; i++) pipe([[34 + i * 9, 42], [34 + i * 9, 82]], '#545c64', 2);
  box(140, 38, 20, 48, '#545c64'); pipe([[206, 48], [218, 76]], '#ece8e1', 4);
  box(46, 180, 40, 150, '#22303c'); for (let i = 0; i < 9; i++) pipe([[52, 192 + i * 16], [80, 192 + i * 16]], '#3d6a8f', 2);
  pipe([[86, 236], [330, 236]], '#3d6a8f', 12); box(200, 222, 24, 28, c && id === 'thermostat' ? '#8aafcf' : '#545c64');
  box(96, 330, 76, 52, '#2b3136'); x.fillStyle = '#ece8e1'; x.font = `700 24px ${FONT}`; x.textAlign = 'center'; x.fillText('−  +', 134, 358);
  x.fillStyle = '#545c64'; x.beginPath(); x.arc(226, 356, 30, 0, TAU); x.fill(); const sp = E.ang * TAU * 0.6;
  x.strokeStyle = '#ece8e1'; x.lineWidth = 3; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(226, 356); x.lineTo(226 + 22 * Math.cos(sp + i * TAU / 3), 356 + 22 * Math.sin(sp + i * TAU / 3)); x.stroke(); }
  pipe([[250, 338], [322, 338]], '#545c64', 5); pipe([[250, 374], [322, 366]], '#545c64', 5); pipe([[172, 356], [196, 356]], '#ff5a4d', 3);
  box(708, 188, 92, 52, '#545c64', 14); for (let i = 0; i < 6; i++) pipe([[722 + i * 13, 196], [722 + i * 13, 232]], '#8b8f94', 2);
  box(770, 326, 160, 84, '#2b3136', 14); x.fillStyle = 'rgba(255,166,43,.35)'; x.beginPath(); x.roundRect(776, 362 + 2 * Math.sin(E.t * 2), 148, 42, 8); x.fill(); box(860, 308, 24, 20, '#545c64', 4);
  pipe([[770, 372], [590, 372], [590, 128], [350, 128]], '#6b5320', 5); box(722, 358, 40, 28, '#545c64', 8);
  pipe([[800, 326], [800, 268], [664, 268], [664, 34], [300, 34], [300, 48]], '#33412f', 5); box(640, 250, 48, 36, '#3b4a36', 8); box(288, 24, 24, 20, '#545c64', 4);
  // silindirler: ateşleme sırası 1-3-4-2
  box(330, 108, 252, 246, '#1f2327', 10);
  const off = [0, 540, 180, 360];
  for (let i = 0; i < 4; i++) {
    const cx = 364 + i * 62, th = (E.ang * 360 + (i === 1 || i === 2 ? 180 : 0)) * Math.PI / 180, cyc = ((E.ang * 360 + off[i]) % 720 + 720) % 720, y = 206 - 30 * Math.cos(th);
    const dead = c.mis === i + 1, fire = cyc < 120 && !dead;
    box(cx - 24, 124, 48, 130, '#101214', 4);
    x.fillStyle = fire ? `rgba(255,${150 - cyc | 0},40,${1 - cyc / 130})` : dead && cyc < 180 ? 'rgba(110,130,150,.35)' : cyc > 360 && cyc < 540 ? 'rgba(138,175,207,.28)' : 'rgba(255,255,255,.05)';
    x.fillRect(cx - 22, 126, 44, Math.max(2, y - 126));
    pipe([[cx, y + 16], [cx + 24 * Math.sin(th), 306 - 24 * Math.cos(th)]], '#9da5ad', 8);
    box(cx - 22, y, 44, 30, '#c4cbd1', 4); x.fillStyle = '#545c64'; x.fillRect(cx - 22, y + 6, 44, 3);
    x.fillStyle = '#545c64'; x.beginPath(); x.arc(cx, 306, 14, 0, TAU); x.fill();
    x.fillStyle = '#ece8e1'; x.beginPath(); x.arc(cx + 24 * Math.sin(th), 306 - 24 * Math.cos(th), 7, 0, TAU); x.fill();
    pipe([[cx - 12, 80], [cx - 12, 122]], '#22303c', 12); pipe([[cx + 12, 122], [cx + 12, 176]], '#22181400', 1);
    box(cx - 5, 92, 10, 32, dead ? '#ff5a4d' : '#c9a45c', 3);
  }
  pipe([[582, 176], [604, 176]], '#3a2a22', 30);
  // hava (mavi) ve egzoz (turuncu) akışı
  const v = 0.35 + E.rpm / 2600;
  while (parts.length < 60) parts.push({ k: Math.random(), y: Math.random() * 2 - 1, e: parts.length % 2 });
  for (const p of parts) {
    p.k += v * 0.006; if (p.k > 1) p.k = 0;
    const path = p.e ? ex : intake, L = path.slice(1).map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1])), tot = L.reduce((a, b) => a + b); let d = p.k * tot, i = 0; while (d > L[i]) d -= L[i++];
    const a = path[i], b = path[i + 1], u = d / L[i], px = a[0] + (b[0] - a[0]) * u, py = a[1] + (b[1] - a[1]) * u + p.y * 10;
    x.fillStyle = p.e ? (px > 800 && !c.rear ? 'rgba(200,205,210,.7)' : '#ff9a5a') : '#8aafcf'; x.beginPath(); x.arc(px, py, 3, 0, TAU); x.fill();
  }
  // kaçaklar
  const jet = (jx, jy, dx, dy, col) => { for (let i = 0; i < 12; i++) { const k = (E.t * 1.4 + i / 12) % 1; x.globalAlpha = 1 - k; x.fillStyle = col; x.beginPath(); x.arc(jx + dx * k + Math.sin(i * 7) * 14 * k, jy + dy * k, 2 + 4 * k, 0, TAU); x.fill(); } x.globalAlpha = 1; };
  if (id === 'vacuum') for (let i = 0; i < 10; i++) { const k = (E.t * 1.4 + i / 10) % 1; x.fillStyle = '#8aafcf'; x.globalAlpha = k; x.beginPath(); x.arc(262 + Math.sin(i * 5) * 26 * (1 - k), 128 - 46 * k, 3, 0, TAU); x.fill(); x.globalAlpha = 1; }
  if (id === 'exleak') jet(628, 168, 30, -70, '#9da5ad');
  if (id === 'cap') jet(872, 306, 24, -66, '#94c9a0');
  if (id === 'purge') jet(300, 48, 10, 40, '#94c9a0');
  const X = T.x; lab(X.air, 52, 110); lab(X.maf, 128, 18); lab(X.throttle, 226, 18); lab(X.rad, 66, 164); lab(X.bat, 134, 402); lab(X.alt, 238, 404); lab(X.cat, 754, 168); lab(X.filter, 700, 404); lab(X.tank, 850, 426); lab(X.can, 716, 300);
  // suçlu
  const [px, py] = PIN[id], r = 34 + (still ? 0 : 6 * Math.sin(E.t * 4)); x.strokeStyle = '#ff5a4d'; x.lineWidth = 5; x.beginPath(); x.arc(px, py, r, 0, TAU); x.stroke();
};

/* Ekranlar */
const shareText = () => `CarPulse · ${T.h1} ${S.day}\n${S.results.map(r => r.score >= 70 ? '🟩' : r.score > 0 ? '🟨' : '🟥').join('')} ${total()}/500\n${G.url}`;
const total = () => S.results.reduce((a, r) => a + r.score, 0);
let live = {};
const bar = () => {
  const b = el('div', 'bar'), d = el('div', 'dots'); d.setAttribute('role', 'img'); d.setAttribute('aria-label', T.car.replace('%1', Math.min(5, S.n + 1)));
  for (let i = 0; i < 5; i++) { const r = S.results[i]; d.append(el('i', r ? (r.score >= 70 ? 'win' : r.score > 0 ? 'half' : 'fail') : i === S.n ? 'now' : '')); }
  b.append(el('span', '', T.car.replace('%1', Math.min(5, S.n + 1)))); if (!S.daily) b.append(el('span', 'small', T.free));
  const o = el('output', '', S.car ? S.car.score : total()), pt = el('span', 'pts', T.score); pt.append(o); b.append(d, pt); live.score = o; return b;
};
const note = (text, cls) => { live.log.querySelector('.none')?.remove(); live.log.append(el('li', cls || '', text)); };
const runTest = id => {
  const C = S.car; if (C.tests.includes(id) || C.state !== 'play') return;
  C.tests.push(id); C.score = Math.max(0, C.score - G.cost[id]); save();
  if (C.score === 0) return endCar(false);
  render(id === 'scan' ? '#gas' : `[data-t="${id}"]`);
};
const guess = p => {
  const C = S.car, right = p === S.order[S.n]; if (right) return endCar(true);
  C.wrong.push(p); C.score = Math.max(0, C.score - G.wrong[p]); save();
  if (C.score === 0) return endCar(false);
  render(); live.log.lastElementChild?.scrollIntoView({ block: 'nearest' });
};
const endCar = won => { S.car.state = won ? 'won' : 'lost'; if (!won) S.car.score = 0; S.results[S.n] = { score: S.car.score }; save(); render('h2'); root.scrollIntoView({ block: 'start' }); };
const nextCar = () => { S.n++; S.car = S.n < 5 ? newCar() : null; if (S.car) warmUp(); save(); render('h2'); root.scrollIntoView({ block: 'start' }); };

const play = () => {
  const id = S.order[S.n], C = S.car, K = SIM[id], on = C.tests.includes('scan'), say = el('p', 'say', `“${T.c[id][0]}”`);
  const shop = el('div', 'shop'), left = el('div'), right = el('div');
  const rig = el('div', 'rig'), lamps = el('div', 'lamps');
  const lamp = (svg, cls, lab, lit) => { const s = el('span', cls + (lit ? ' on' : '')); s.innerHTML = svg; if (lit) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', lab); } return s; };
  lamps.append(lamp(G.engine, 'e' + (K.mis ? ' blink' : ''), T.lampe, true), lamp(G.battery, 'b', T.lampb, !!K.volt));
  live.dash = el('canvas'); live.dash.setAttribute('aria-hidden', 'true'); rig.append(lamps, live.dash);
  const gas = el('label', 'gas'); gas.append(el('span', '', T.gas)); const inp = el('input'); inp.type = 'range'; inp.min = 0; inp.max = 100; inp.value = E.gas * 100; inp.id = 'gas'; inp.oninput = () => { E.gas = inp.value / 100; }; gas.append(inp);
  const snd = el('button', 'snd', au ? T.soundoff : T.sound); snd.type = 'button'; snd.onclick = () => { sound(!au); snd.textContent = au ? T.soundoff : T.sound; };
  if (on) {
    const code = el('div', 'dtc', `${T.codes}: ${K.codes.join(', ')}`), dl = el('dl', 'vals'); live.v = {};
    for (const k of Object.keys(T.v)) { const d = el('div'); d.append(el('dt', '', T.v[k])); live.v[k] = d.appendChild(el('dd', '', '')); dl.append(d); }
    live.scope = el('canvas'); live.scope.setAttribute('aria-hidden', 'true'); rig.append(gas, code, dl, live.scope);
  } else rig.append(gas, el('p', 'offl', T.off));
  rig.append(snd); left.append(rig, el('p', 'small', T.sim)); left.lastChild.style.marginTop = '10px';
  // testler
  right.append(el('h2', '', T.tests), el('p', 'small', T.testsp)); const ts = el('div', 'tests');
  for (const t of Object.keys(T.t)) { if (C.tests.includes(t)) continue; const b = el('button', t === 'scan' ? 'first' : ''); b.type = 'button'; b.dataset.t = t; b.append(el('span', '', T.t[t][0]), el('b', '', '−' + G.cost[t])); b.onclick = () => runTest(t); ts.append(b); }
  right.append(ts);
  // notlar
  const h = el('h2', '', T.log); live.log = el('ul'); live.log.id = 'log'; live.log.setAttribute('aria-live', 'polite');
  left.append(h, live.log); if (!C.tests.length && !C.wrong.length) live.log.append(el('li', 'none small', T.empty));
  for (const t of C.tests) note(`${T.t[t][0]}: ${T.r[id][t] ?? T.t[t][1]}`); for (const w of C.wrong) note(fill(T.wrong, T.p[w]), 'bad');
  // teşhis
  const dg = el('div'); dg.append(el('h2', '', T.diag), el('p', 'small', T.diagp)); const ps = el('div', 'parts');
  for (const p of Object.keys(T.p)) { const b = el('button', '', T.p[p]); b.type = 'button'; b.disabled = C.wrong.includes(p); b.onclick = () => guess(p); ps.append(b); }
  dg.append(ps); dg.className = 'call'; shop.append(left, right, dg); root.append(bar(), say, shop);
};
const link = (href, text) => { const a = el('a', '', text); a.href = href; return a; };
const verdict = () => {
  const id = S.order[S.n], won = S.car.state === 'won', box = el('div', 'end');
  const h = el('h2', won ? 'ok' : 'stop', won ? T.right : T.lost); h.tabIndex = -1;
  live.x = el('canvas'); live.x.setAttribute('role', 'img'); live.x.setAttribute('aria-label', `${T.xray}: ${T.p[id]}`);
  const p = el('p', '', T.c[id][1]); p.style.fontSize = '19px';
  const acts = el('div', 'acts'), b = el('button', '', S.n < 4 ? T.next : T.finish); b.type = 'button'; b.onclick = nextCar; if (matchMedia('(prefers-color-scheme:light)').matches) b.style.background = '#ffa62b';
  acts.append(b, link(G.guides[SIM[id].guide], T.guide.replace('%1', SIM[id].guide))); box.append(h, el('h3', '', fill(T.was, T.p[id])), p, acts, live.x); root.append(bar(), box);
};
const closing = () => {
  const box = el('div', 'end'), pts = total(), h = el('h2', '', T.done); h.tabIndex = -1;
  box.append(h, el('h3', '', `${T.total.replace('%1', pts)}. ${T.ranks[pts >= 430 ? 3 : pts >= 330 ? 2 : pts >= 200 ? 1 : 0]}`));
  if (S.daily) { const s = el('div', 'share', shareText()); box.append(s, el('p', '', T.tomorrow)); }
  const acts = el('div', 'acts'), msg = el('span', 'small'); msg.setAttribute('role', 'status');
  if (S.daily) { const c = el('button', '', T.copy); c.type = 'button'; c.onclick = async () => { try { await navigator.clipboard.writeText(shareText()); msg.textContent = T.copied; } catch { msg.textContent = T.copyfail; } }; acts.append(c); }
  const a = el('button', '', T.again); a.type = 'button'; a.onclick = () => { S = fresh('x' + Math.random(), false); S.car = newCar(); warmUp(); render('h2'); root.scrollIntoView({ block: 'start' }); };
  acts.append(a, msg); box.append(acts); root.append(bar(), box);
};
const render = focus => {
  live = {}; root.replaceChildren();
  if (S.n >= 5) closing(); else if (S.car.state === 'play') play(); else verdict();
  if (focus) (root.querySelector(focus) ?? root.querySelector('button'))?.focus({ preventScroll: true });
};

/* Döngü */
let last = 0, tick = 0;
const loop = now => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.n < 5) {
    step(dt); hum(); if (live.dash) drawDash(live.dash); if (live.scope) drawScope(live.scope); if (live.x) drawXray(live.x, S.order[S.n]);
    if (live.v && now - tick > 160) { tick = now; const v = values(); for (const k in v) live.v[k].textContent = v[k]; }
  } else if (au) sound(false);
  requestAnimationFrame(loop);
};
document.addEventListener('visibilitychange', () => { if (document.hidden && au) sound(false); else if (!document.hidden && S.car?.state === 'play') render(); });
start(); if (S.n < 5) warmUp(); requestAnimationFrame(loop);
window.__usta = { state: () => S, engine: E, values };
}
