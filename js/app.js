(() => {
const E = Engine;
const KEY = 'luckyFoil5', START = 500000;              // cents: 5,000.00
const TEST = new URLSearchParams(location.search).has('test');
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const $ = id => document.getElementById(id);
const fmt = E.fmt;
const seed = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] || 1; };
const pct = x => (x * 100).toFixed(2) + '%';
// your own return can be huge after a big win: from 1,000% on, whole percents with separators, so the column fits a phone
const pctRes = x => x >= 10 ? Math.round(x * 100).toLocaleString('en-US') + '%' : pct(x);
const oneIn = x => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ICON = { trio: '\u{1F352}', comet: '\u2604\uFE0F', pearl: '\u{1F41A}', lantern: '\u{1F3EE}', duel: '\u2660\uFE0F', vault: '\u{1F510}' };
const SYM = { shell: '\u{1F41A}', fish: '\u{1F420}', crab: '\u{1F980}', anchor: '\u2693', star: '\u2B50', lantern: '\u{1F3EE}', moon: '\u{1F319}',
  chime: '\u{1F390}', blossom: '\u{1F338}', dragon: '\u{1F409}', crown: '\u{1F451}', gem: '\u{1F48E}', bell: '\u{1F514}', clover: '\u{1F340}',
  key: '\u{1F511}', bag: '\u{1F4B0}', ring: '\u{1F48D}', watch: '\u231A', hat: '\u{1F3A9}' };
const SUIT = { S: '\u2660', H: '\u2665', D: '\u2666', C: '\u2663' };
const FOILS = ['silver', 'gold', 'copper', 'holo'], BRUSHES = ['coin', 'wide'];

// ---------- state + storage ----------
const blank = () => ({ n: 0, spent: 0, won: 0, best: 0 });
let S = { v: 1, credit: START, theme: 'trio', tk: null, foil: 'silver', brush: 'coin', mute: false, last: null, stats: {} };
let busy = false, fast = false, force = null, nextSeed = null, saveFailed = false, note = '', noteTone = '';
const okCents = x => Number.isInteger(x) && x >= 0 && x < 1e13;
function load() {
  let s = null, raw = null, repaired = false;
  try { raw = localStorage.getItem(KEY); s = JSON.parse(raw); } catch {}
  if (s && typeof s === 'object') {
    if (okCents(s.credit)) S.credit = s.credit;
    if (E.T[s.theme]) S.theme = s.theme;
    if (FOILS.includes(s.foil)) S.foil = s.foil;
    if (BRUSHES.includes(s.brush)) S.brush = s.brush;
    S.mute = !!s.mute;
    S.last = okCents(s.last) ? s.last : null;
    if (s.stats && typeof s.stats === 'object') for (const id of E.ORDER) {
      const x = s.stats[id];
      if (x && ['n', 'spent', 'won', 'best'].every(k => okCents(x[k]))) S.stats[id] = { n: x.n, spent: x.spent, won: x.won, best: x.best };
    }
    if (s.tk) {
      if (E.valid(s.tk) && typeof s.tk.paid === 'boolean') { S.tk = s.tk; S.tk.open = S.tk.open.map(Boolean); S.theme = S.tk.theme; }
      else if (!s.tk.paid && E.T[s.tk.theme]) {
        // never lose a stake to a damaged save: the price goes back
        S.credit += E.T[s.tk.theme].price;
        const st = S.stats[s.tk.theme];                  // and the ticket no longer counts in your results
        if (st && st.n > 0 && st.spent >= E.T[s.tk.theme].price) { st.n--; st.spent -= E.T[s.tk.theme].price; }
        repaired = true;
        note = `The saved ticket could not be read: its price ${fmt(E.T[s.tk.theme].price)} was returned`;
      }
    }
  } else if (raw) note = 'The saved game could not be read: a fresh start with 5,000.00 credit';
  for (const id of E.ORDER) if (!S.stats[id]) S.stats[id] = blank();
  // the price given back is kept at once: what the screen shows is what is saved
  if (repaired) save();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch { saveFailed = true; }
}
load();
const T = () => E.T[S.theme];
const inPlay = () => !!(S.tk && !S.tk.paid);
const shown = () => (S.tk && S.tk.theme === S.theme ? S.tk : null);    // the ticket on screen, if it is this kind

// ---------- sound ----------
const SND = { chip: 'chips-handle-1', tick: 'card-place-1', win: 'jingles_PIZZI08', big: 'jingles_STEEL02' };
let AC = null, noise = null, noiseGain = null;
const BUF = {};
// quiet as soon as the game is out of sight: another tab, another app, the screen off
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });

function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); nap(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    for (const [k, f] of Object.entries(SND))
      fetch('sounds/' + f + '.ogg').then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(d => { BUF[k] = d; }).catch(() => {});
  } catch { AC = null; }
}
// asleep after 4 quiet seconds: the scratch noise stops and the sound engine rests; a touch, a key or a sound wakes it
function nap() { clearTimeout(nap.t); nap.t = setTimeout(() => { if (noise) { try { noise.stop(); noise.disconnect(); } catch {} noise = null; noiseGain = null; } if (AC && AC.state === 'running') AC.suspend().catch(() => {}); }, 4000); }
function play(k, vol = 1) {
  if (S.mute || !AC || !BUF[k]) return;
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  nap();
  try { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = BUF[k]; g.gain.value = vol; s.connect(g).connect(AC.destination); s.start(); } catch {}
}
// the scratch: filtered noise, louder the faster you rub
function scratchSound(speed) {
  if (TEST && !S.mute) window.__scratched = (window.__scratched || 0) + 1;   // tests read that the scratch was heard
  if (S.mute || !AC) return;
  nap();
  try {
    if (!noise) {
      const len = AC.sampleRate, b = AC.createBuffer(1, len, AC.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      noise = AC.createBufferSource(); noise.buffer = b; noise.loop = true;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.7;
      noiseGain = AC.createGain(); noiseGain.gain.value = 0;
      noise.connect(f).connect(noiseGain).connect(AC.destination); noise.start();
    }
    noiseGain.gain.setTargetAtTime(Math.min(0.22, speed * 0.012), AC.currentTime, 0.02);
  } catch {}
}
const scratchQuiet = () => { if (noiseGain && AC) noiseGain.gain.setTargetAtTime(0, AC.currentTime, 0.05); };
addEventListener('pointerdown', audioInit, { capture: true });
addEventListener('keydown', audioInit, { capture: true });

// ---------- the ticket ----------
const card = (r, s) => {
  const n = E.rankName(r), u = SUIT[s], ix = `${n}<i>${u}</i>`;
  return `<span class="cd${'HD'.includes(s) ? ' red' : ''}${r >= 11 && r <= 13 ? ' face' : ''}" aria-label="${n}${u}"><span class="ix">${ix}</span><span class="pip">${r >= 11 && r <= 13 ? n : u}</span><span class="ix bt" aria-hidden="true">${ix}</span></span>`;
};
function zoneHTML(z) {
  if (!z) return '';
  switch (z.k) {
    case 'amt': return `<span class="c">${ICON.trio}</span><b class="v">${fmt(z.v)}</b>`;
    case 'win': return `<b class="big">${z.n}</b>`;
    case 'mine': return (z.star ? `<span class="e" data-s="comet">${'\u2604\uFE0F'}</span>` : `<b class="big">${z.n}</b>`) + `<b class="v">${fmt(z.v)}</b>`;
    case 'sym': return (z.s === 'pearl' ? '<span class="pearl"><i></i></span>' : z.s === 'twin' ? '<span class="pearl two"><i></i><i></i></span>' : `<span class="e" data-s="${z.s}">${SYM[z.s]}</span>`)
      + (z.v != null ? `<b class="v">${fmt(z.v)}</b>` : '');
    case 'row': return `<span class="s">Prize</span><b class="v">${fmt(z.v)}</b>`;
    case 'vault': return `<span class="e" data-s="vault">${ICON.vault}</span><b class="v">${fmt(z.v)}</b>`;
    case 'mult': return `<b class="big">\u00d7${z.x}</b>`;
    case 'dealer': return card(z.r, z.s);
    case 'hand': return card(z.r, z.s) + `<b class="v">${fmt(z.v)}</b>`;
    case 'bonus': return `<span class="e" data-s="${z.s}">${SYM[z.s]}</span><b class="v">${fmt(z.v)}</b>`;
  }
  return '';
}
// how each ticket lays out its spots: labels (strings) and spot classes, in zone order
const LAYOUT = {
  trio: [...Array(9)].map(() => 'amt'),
  comet: ['Winning numbers', 'win c2', 'win c3', 'Your numbers', ...Array(8).fill('mine')],
  pearl: Array(12).fill('sym'),
  lantern: ['Three alike in a row win its prize', 'sym', 'sym', 'sym', 'row', 'sym', 'sym', 'sym', 'row', 'sym', 'sym', 'sym', 'row', 'Multiplier', 'mult'],
  duel: ['Dealer', 'dealer', 'Your cards', ...Array(6).fill('hand'), 'Bonus', 'bonus'],
  vault: ['Vault', 'vault', 'Find 3 keys', ...Array(12).fill('sym')],
};
let cv = null, cx = null, rects = [];
function barcode(seed) {
  const r = E.rng32(seed || 7);
  let x = 0, bars = '';
  while (x < 96) { const w = 0.6 + Math.floor(r() * 3) * 0.7; if (r() < 0.55) bars += `<rect x="${x.toFixed(1)}" width="${w.toFixed(1)}" height="20"/>`; x += w + 0.5 + r() * 1.1; }
  return `<svg class="bc" viewBox="0 0 98 20" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}
function buildTicket(anim) {
  const t = T(), tk = shown(), el = $('ticket');
  el.dataset.t = t.id;
  let i = 0;
  const spots = LAYOUT[t.id].map(c => {
    if (/^[A-Z]/.test(c)) return `<div class="lab">${c}</div>`;
    const k = i++, cls = c.split(' '), z = tk && tk.zones[k];
    const col = cls[1] ? ` style="grid-column:${cls[1].slice(1)}"` : '';
    return `<div class="z ${cls[0]}${tk && tk.open[k] ? ' open' : ''}" data-i="${k}"${col}${tk && tk.open[k] ? '' : ' aria-hidden="true"'}>${zoneHTML(z)}</div>`;
  }).join('');
  el.innerHTML = `<h2 class="tn">${t.name.toUpperCase()}</h2>
    <div class="tu"><b><small>Price</small> ${fmt(t.price)}</b><span><small>Win up to</small> ${fmt(t.top)}</span></div>
    <p class="tr">${t.rule}</p>
    <div class="play${tk && !tk.paid ? ' live wait' : ''}" id="play">${spots}<span id="coin" aria-hidden="true"></span><canvas id="foil" aria-label="${tk ? 'Scratch foil: rub anywhere to uncover' : 'Buy a ticket to scratch'}"></canvas><canvas id="flk" aria-hidden="true"></canvas></div>
    <div class="tear" aria-hidden="true"></div>
    <div class="stub">${barcode(tk ? tk.seed : 0)}<div class="tf"><span>${tk ? 'No. ' + E.serial(tk) : 'Free play'}</span><span>&middot;</span><span>No cash value</span></div></div>`;
  // spots of one kind keep the same lines: one with no amount (a key among prizes) holds an empty line,
  // so its picture sits level with its neighbours' pictures
  const zs = [...el.querySelectorAll('#play .z')];
  for (const kind of new Set(zs.map(z => z.classList[1]))) {
    const same = zs.filter(z => z.classList[1] === kind);
    if (same.some(z => z.querySelector('.v'))) same.forEach(z => { if (z.firstChild && !z.querySelector('.v')) z.insertAdjacentHTML('beforeend', '<b class="v ph" aria-hidden="true">0.00</b>'); });
  }
  el.querySelectorAll('#play .e').forEach(e => { e.dataset.g = e.textContent; });   // the copy that carries the glow (css)
  cv = $('foil'); cx = cv.getContext('2d');
  wireFoil();
  fit();
  if (tk && tk.paid) markHits(false);
  if (anim && !fast && !RM.matches) { el.classList.remove('print'); void el.offsetWidth; el.classList.add('print'); }
}
// the biggest ticket that fits the space: as wide as the row of tickets and the buttons, and as tall as it
// likes to be (width / 0.76); when the height runs short it gets a little squatter (down to width / 0.86,
// the scratch area takes the difference) before it gets narrower
function fit() {
  // the phone's text size setting scales every font and line height, but no box: print on a ticket must not outgrow it
  document.documentElement.style.setProperty('--tz', 100 / ($('textSize').getBoundingClientRect().height || 100));
  const st = $('stage').getBoundingClientRect();
  if (!st.width) return;
  // the widest a ticket gets: 470px, more on a big screen (--tcap in css/fit.css)
  const cap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tcap')) || 470;
  const tw = Math.floor(Math.max(120, Math.min(st.width, st.height * 0.86, cap)));
  const th = Math.floor(Math.max(tw / 0.86, Math.min(st.height, tw / 0.6)));
  document.documentElement.style.setProperty('--tw', tw + 'px');
  document.documentElement.style.setProperty('--th', th + 'px');
  $('ticket').classList.toggle('tight', th < tw / 0.8);   // little height to spare: the parts sit closer
  const tear = $('ticket').querySelector('.tear');
  if (tear) $('ticket').style.setProperty('--ty', tear.offsetTop + 'px');
  fitSpots();
  sizeFoil();
}
// an amount wider than its spot (fonts differ between devices) gets smaller type, and so do all the others
// of its kind on the ticket: every amount on a ticket is one size, and so is every big number
function fitSpots() {
  for (const sel of ['#play .z .v', '#play .z .big']) {
    const els = [...document.querySelectorAll(sel)];
    els.forEach(v => { v.style.fontSize = ''; });
    let px = Infinity;
    for (const v of els) {
      // in a spot laid out in a row (a card beside its prize) the amount has only what the others leave
      const z = v.parentElement, zs = getComputedStyle(z), row = zs.flexDirection === 'row';
      const others = row ? [...z.children].filter(c => c !== v).reduce((w, c) => w + c.offsetWidth + (parseFloat(zs.columnGap) || 0), 0) : 0;
      const pad = parseFloat(zs.paddingLeft) + parseFloat(zs.paddingRight), room = (z.clientWidth - pad - others) * 0.92, base = parseFloat(getComputedStyle(v).fontSize);
      px = Math.min(px, v.scrollWidth > room ? Math.max(6, Math.floor(base * room / v.scrollWidth * 2) / 2) : base);
    }
    if (px < Infinity) els.forEach(v => { if (parseFloat(getComputedStyle(v).fontSize) > px) v.style.fontSize = `calc(${px}px*var(--tz))`; });   // (px is as seen: without --tz the phone would scale it once more)
  }
}
const dpr = () => Math.min(2, window.devicePixelRatio || 1);
function sizeFoil() {
  if (!cv) return;
  // layout sizes, not getBoundingClientRect: the ticket may be mid-animation (scaled), and the foil must match it at rest
  const play = $('play'), k = dpr();
  const w = Math.max(1, Math.round(play.clientWidth * k)), h = Math.max(1, Math.round(play.clientHeight * k));
  const box = el => ({ x: el.offsetLeft * k, y: el.offsetTop * k, w: el.offsetWidth * k, h: el.offsetHeight * k, el });
  rects = [...play.querySelectorAll('.z')].map(box);
  // keep what was already scratched when the size changes
  let old = null;
  if (cv.width > 1 && cv.dataset.painted && (cv.width !== w || cv.height !== h)) { old = document.createElement('canvas'); old.width = cv.width; old.height = cv.height; old.getContext('2d').drawImage(cv, 0, 0); }
  else if (cv.width === w && cv.height === h && cv.dataset.painted) return;
  cv.width = w; cv.height = h;
  paintFoil();
  if (old) { cx.globalCompositeOperation = 'destination-in'; cx.drawImage(old, 0, 0, w, h); cx.globalCompositeOperation = 'source-over'; }
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function paintFoil() {
  const tk = shown(), cs = getComputedStyle(document.documentElement), c = n => cs.getPropertyValue(n).trim();
  const k = dpr(), tw = parseFloat(cs.getPropertyValue('--tw')) * k, W = cv.width, H = cv.height;
  cx.clearRect(0, 0, W, H);
  cv.classList.remove('gone');
  cv.dataset.painted = '1';
  // the spots stay hidden until foil covers them, so a new ticket never flashes its symbols
  cv.parentElement?.classList.remove('wait');
  if (tk && tk.paid) return;
  const g = cx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, c('--fo1')); g.addColorStop(0.3, c('--fo2')); g.addColorStop(0.5, c('--fo3')); g.addColorStop(0.75, c('--fo2')); g.addColorStop(1, c('--fo4'));
  cx.fillStyle = g; rr(cx, 0, 0, W, H, tw * 0.03); cx.fill();
  cx.save(); cx.clip();
  // diagonal sheen, like light on metal
  // brushed bands, then a bright sheen across: it reads as metal, not grey paper
  const band = cx.createLinearGradient(0, 0, 0, H);
  for (let i = 0; i <= 12; i++) band.addColorStop(i / 12, i & 1 ? '#00000014' : '#ffffff10');
  cx.fillStyle = band; cx.fillRect(0, 0, W, H);
  for (const [at, a] of [[0.2, 0.55], [0.28, 0.25], [0.62, 0.4], [0.7, 0.18]]) {
    const sh = cx.createLinearGradient(0, 0, W, H);
    sh.addColorStop(Math.max(0, at - 0.08), '#ffffff00'); sh.addColorStop(at, `rgba(255,255,255,${a})`); sh.addColorStop(Math.min(1, at + 0.08), '#ffffff00');
    cx.fillStyle = sh; cx.fillRect(0, 0, W, H);
  }
  // grain
  for (let n = 0; n < W * H / (70 * k * k); n++) {
    cx.fillStyle = Math.random() < 0.5 ? '#ffffff44' : '#00000020';
    cx.fillRect(Math.random() * W, Math.random() * H, k, k);
  }
  // a printed pattern of the ticket's sign, tilted, across the sheet
  const step = tw * 0.12;
  cx.fillStyle = '#00000016'; cx.font = `400 ${Math.round(tw * 0.05)}px Bungee, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.translate(W / 2, H / 2); cx.rotate(-0.35);
  for (let y = -H; y < H; y += step) for (let x = -W; x < W; x += step * 1.6) cx.fillText((Math.round(y / step) & 1) ? '\u2605' : '\u25C6', x + ((Math.round(y / step) & 1) ? step * 0.8 : 0), y);
  cx.setTransform(1, 0, 0, 1, 0, 0);
  // one sheet of plain foil: no lines between the spots and no words on it
  cx.restore();
  if (!tk) {
    // not bought yet: a stamp across the middle
    cx.save(); cx.translate(W / 2, H / 2); cx.rotate(-0.12);
    const fs = Math.round(tw * 0.085), tx = 'BUY TO PLAY';
    cx.font = `400 ${fs}px Bungee, sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    const tw2 = cx.measureText(tx).width + fs;
    cx.fillStyle = '#ffffffcc'; rr(cx, -tw2 / 2, -fs * 0.85, tw2, fs * 1.7, fs * 0.35); cx.fill();
    cx.lineWidth = Math.max(2, fs * 0.08); cx.strokeStyle = '#8a1230'; cx.stroke();
    cx.fillStyle = '#8a1230'; cx.fillText(tx, 0, fs * 0.06);
    cx.restore();
  } else rects.forEach((q, i) => { if (tk.open[i]) clearSpot(q); });
}
// take the foil off one spot, with a little margin and round corners
const spotPath = q => { cx.beginPath(); cx.rect(q.x, q.y, q.w, q.h); };
function clearSpot(q, alpha = 1) {
  cx.save(); cx.globalCompositeOperation = 'destination-out'; cx.globalAlpha = alpha;
  spotPath(q); cx.fill();
  cx.restore();
}

// ---------- scratching ----------
let down = null, checkT = 0, unsaved = false;
addEventListener('pagehide', () => { if (unsaved) { unsaved = false; save(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && unsaved) { unsaved = false; save(); } }); const dirty = new Set();   // spots a stroke came near since the last check
const brushW = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tw')) * dpr() * (S.brush === 'wide' ? 0.13 : 0.075);
function pt(e) { const r = cv.getBoundingClientRect(), kx = cv.width / (r.width || 1), ky = cv.height / (r.height || 1); return { x: (e.clientX - r.left) * kx, y: (e.clientY - r.top) * ky, t: e.timeStamp || performance.now() }; }
let flakeT = 0, flk = [], flkRun = false;
// little bits of foil come off where the coin goes: 5 x 4 px chips of the foil's colours with a soft shadow, that fall,
// spin and fade in 0.55 s (ease-in). They are drawn on their own canvas over the foil: as elements, three new ones
// every 35 ms made Chrome restyle the page and re-time every running chip each frame: about a third of the main
// thread's time while scratching, measured with the CPU slowed to a mid phone's.
const easeIn = (() => { const bx = t => 3 * .42 * t * (1 - t) ** 2 + 3 * t * t * (1 - t) + t ** 3, by = t => 3 * t * t * (1 - t) + t ** 3;   // cubic-bezier(.42,0,1,1)
  return x => { let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (bx(m) < x) lo = m; else hi = m; } return by((lo + hi) / 2); }; })();
function flakes(x, y) {
  if (fast || RM.matches) return;
  const now = performance.now(); if (now - flakeT < 35) return; flakeT = now;
  const c = $('flk'); if (!c) return;
  const k = dpr(), ox = cv.offsetLeft, oy = cv.offsetTop, cs = getComputedStyle(document.documentElement);
  const f1 = cs.getPropertyValue('--fo1').trim(), f2 = cs.getPropertyValue('--fo2').trim();
  for (let i = 0; i < 3; i++) flk.push({ c, t0: now, x: ox + x / k, y: oy + y / k, f1, f2,
    dx: +(Math.random() * 40 - 20).toFixed(1), dy: +(14 + Math.random() * 26).toFixed(1), r: (Math.random() * 540 - 270 | 0) * Math.PI / 180 });
  if (!flkRun) { flkRun = true; requestAnimationFrame(drawFlakes); }
}
// one chip, drawn once per foil and screen: a canvas blur for every chip on every frame kept the graphics chip busy
const chips = new Map();
function chip(f1, f2, K) {
  const key = f1 + f2 + K; let o = chips.get(key);
  if (!o) {
    o = document.createElement('canvas'); o.width = Math.ceil(11 * K); o.height = Math.ceil(10 * K);
    const g = o.getContext('2d'); g.scale(o.width / 11, o.height / 10); g.translate(5.5, 5);
    // as the element: 5 x 4 px, round corners of 1px, the foil's two colours at 135deg, box-shadow 0 1px 1px #0005
    g.shadowColor = '#0005'; g.shadowBlur = K; g.shadowOffsetY = K;
    const gr = g.createLinearGradient(-2.25, -2.25, 2.25, 2.25); gr.addColorStop(0, f1); gr.addColorStop(1, f2);
    g.fillStyle = gr; g.beginPath(); g.roundRect(-2.5, -2, 5, 4, 1); g.fill();
    chips.set(key, o);
  }
  return o;
}
function drawFlakes(now) {
  const c = $('flk'), K = window.devicePixelRatio || 1;   // full screen sharpness, as the chips had as elements
  flk = flk.filter(f => f.c === c && now - f.t0 < 550);
  if (c) {
    const w = Math.round(c.clientWidth * K), h = Math.round(c.clientHeight * K);
    const g = c.getContext('2d');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } else g.clearRect(0, 0, w, h);
    for (const f of flk) {
      const e = easeIn(Math.max(0, now - f.t0) / 550), a = f.r * e, cx0 = f.x + 2.5 + f.dx * e, cy0 = f.y + 2 + f.dy * e;
      // as the element did: placed by its top-left corner, turned about its centre, its shadow 1px under it as it turns
      g.setTransform(K, 0, 0, K, cx0 * K, cy0 * K); g.rotate(a);
      g.globalAlpha = 1 - e; g.drawImage(chip(f.f1, f.f2, K), -5.5, -5, 11, 10);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  }
  if (flk.length) requestAnimationFrame(drawFlakes); else flkRun = false;
}
function rub(a, b) {
  const w = brushW();
  // the stroke, its round end and its bites reach at most 0.8 of the brush past the line
  { const m = w * 0.8, x0 = Math.min(a.x, b.x) - m, x1 = Math.max(a.x, b.x) + m, y0 = Math.min(a.y, b.y) - m, y1 = Math.max(a.y, b.y) + m;
    for (let i = 0; i < rects.length; i++) { const q = rects[i]; if (q.x < x1 && q.x + q.w > x0 && q.y < y1 && q.y + q.h > y0) dirty.add(i); } }
  flakes(b.x, b.y);
  cx.save();
  cx.globalCompositeOperation = 'destination-out';
  cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.lineWidth = w;
  cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x + 0.01, b.y); cx.stroke();
  // a coin leaves a ragged edge: a few small bites around the stroke
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = 2 + Math.min(10, d / (w * 0.3));
  for (let i = 0; i < n; i++) {
    const f = Math.random(), ang = Math.random() * Math.PI * 2, rad = w * (0.45 + Math.random() * 0.18);
    cx.beginPath(); cx.arc(a.x + (b.x - a.x) * f + Math.cos(ang) * rad, a.y + (b.y - a.y) * f + Math.sin(ang) * rad, w * (0.06 + Math.random() * 0.1), 0, 7); cx.fill();
  }
  cx.restore();
}
function wireFoil() {
  cv.addEventListener('pointerdown', e => {
    if (!inPlay() || busy) { if (!inPlay()) setMsg(S.credit >= T().price ? `Press Buy to get a ${T().name} ticket for ${fmt(T().price)}` : notEnough(), ''); return; }
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    down = pt(e); rub(down, down);
  });
  cv.addEventListener('pointermove', e => {
    if (!down || !inPlay()) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of evs.length ? evs : [e]) { const p = pt(ev); rub(down, p); scratchSound(Math.hypot(p.x - down.x, p.y - down.y) / Math.max(4, p.t - down.t)); down = p; }
    const now = performance.now();
    if (now - checkT > 110) { checkT = now; check(); }
  });
  const up = () => { if (!down) return; down = null; scratchQuiet(); check(); if (unsaved) { unsaved = false; save(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
}
// a spot counts as uncovered once most of its foil is gone; then it clears completely
function check() {
  const tk = shown();
  if (!tk || tk.paid) return;
  let opened = 0;
  for (const i of [...dirty]) {
    const q = rects[i]; if (!q || tk.open[i]) continue;
    const ix = Math.round(q.x + q.w * 0.1), iy = Math.round(q.y + q.h * 0.1), iw = Math.max(1, Math.round(q.w * 0.8)), ih = Math.max(1, Math.round(q.h * 0.8));
    const d = cx.getImageData(ix, iy, iw, ih).data;
    let clear = 0, all = 0;
    const step = Math.max(1, Math.floor(Math.min(iw, ih) / 16));
    for (let y = 0; y < ih; y += step) for (let x = 0; x < iw; x += step) { all++; if (d[(y * iw + x) * 4 + 3] < 60) clear++; }
    if (clear / all >= 0.55) { openZone(i); opened++; }
  }
  dirty.clear();
  if (opened) { play('tick', 0.35); if (tk.open.every(Boolean)) finish(); else { unsaved = true; message(); note = ''; noteTone = ''; } }
}
function openZone(i, wipe = false) {
  const tk = S.tk, q = rects[i];
  tk.open[i] = true;
  const z = $('play').querySelector(`.z[data-i="${i}"]`);
  if (z) { z.removeAttribute('aria-hidden'); z.classList.add('open'); }
  if (!q) return Promise.resolve();
  if (!wipe || fast || RM.matches) { clearSpot(q); return Promise.resolve(); }
  // a soft fade, and the spot rises a little as it shows
  if (z) { z.classList.remove('rise'); void z.offsetWidth; z.classList.add('rise'); }
  return new Promise(res => {
    const t0 = performance.now(), dur = 320, ease = f => 1 - (1 - f) ** 2;
    let done = 0;
    const step = now => {
      const f = Math.min(1, (now - t0) / dur), was = 1 - ease(done), left = 1 - ease(f);
      clearSpot(q, was > 0 ? 1 - left / was : 1);          // take away just enough to leave (1 - ease) of the foil
      done = f;
      if (f < 1) requestAnimationFrame(step); else { clearSpot(q); res(); }
    };
    requestAnimationFrame(step);
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// Reveal all: a coin zig-zags over a spot, scratching for real (same strokes, sound and flakes as your finger)
function autoScratch(q, dur) {
  const w = brushW(), rows = Math.max(2, Math.ceil(q.h / (w * 0.7))), pts = [];
  for (let r = 0; r <= rows; r++) pts.push({ x: q.x + q.w * (r & 1 ? 0.9 : 0.1), y: q.y + q.h * (0.08 + 0.84 * r / rows) });
  const seg = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)), total = seg.reduce((a, b) => a + b, 0);
  const at = d => { let i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const f = Math.min(1, d / seg[i]); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f }; };
  const coin = $('coin'), k = dpr();
  return new Promise(res => {
    const t0 = performance.now(); let prev = pts[0];
    const step = now => {
      const f = Math.min(1, (now - t0) / dur), cur = at(total * f);
      rub(prev, cur); prev = cur; scratchSound(14);
      if (coin) coin.style.transform = `translate(${cv.offsetLeft + cur.x / k}px,${cv.offsetTop + cur.y / k}px) translate(-50%,-50%) rotate(${(f * 50 - 25) | 0}deg)`;
      if (f < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
async function revealAll() {
  if (!inPlay() || busy) return;
  busy = true; render();
  const tk = S.tk, left = tk.open.map((o, i) => o ? -1 : i).filter(i => i >= 0);
  if (fast || RM.matches) left.forEach(i => openZone(i));
  else {
    // spot by spot in reading order, about a second for the whole ticket
    const per = Math.max(70, Math.min(170, 1000 / left.length)), coin = $('coin');
    if (coin) coin.classList.add('on');
    // each spot is kept as it uncovers, so a reload part-way keeps what Reveal all already showed
    for (const i of left) { await autoScratch(rects[i], per); openZone(i); save(); play('tick', 0.18); }
    if (coin) coin.classList.remove('on');
    scratchQuiet();
  }
  busy = false;
  finish();
}
function dropFoil() {
  if (!cv) return;
  if (fast || RM.matches) { cx.clearRect(0, 0, cv.width, cv.height); return; }
  const c = cv;
  c.classList.add('gone');
  setTimeout(() => { if (c === cv && c.classList.contains('gone')) { cx.clearRect(0, 0, c.width, c.height); c.classList.remove('gone'); } }, 450);
}
function markHits(pulse) {
  const tk = shown();
  if (!tk) return;
  const { hits } = E.score(tk);
  $('play').querySelectorAll('.z').forEach(z => {
    const hit = hits.includes(+z.dataset.i);
    z.classList.toggle('hit', hit); z.classList.toggle('pulse', hit && pulse && !fast && !RM.matches);
    z.classList.toggle('miss', !hit && hits.length > 0);
  });
  $('play').classList.remove('live');
}
// the whole ticket is uncovered: pay what it shows
function finish() {
  const tk = S.tk;
  if (!tk || tk.paid) return;
  const win = E.score(tk).win;                          // read from the face; the engine tests check it always equals tk.prize
  tk.paid = true;
  S.credit += win; S.last = win;
  const st = S.stats[tk.theme]; st.won += win; st.best = Math.max(st.best, win);
  save();
  markHits(true);
  dropFoil();
  const t = E.T[tk.theme];
  if (win > 0) {
    const big = win >= t.price * 20;
    note = `${big ? 'Big win! ' : 'Winner! '}This ticket pays ${fmt(win)}` + (saveFailed ? ' (not saved on this device)' : '');
    noteTone = big ? 'gold' : 'win';
    if (big) {
      // a big ticket gets the whole screen, like the slot's big wins: Big, Mega or Epic by how many times its price it paid
      const x = win / t.price, tier = x >= 50 ? ['Epic win!', '#ff5ad1', 'linear-gradient(#fff0fb,#ff9ae6 45%,#ff3fb8 80%,#8a0f62)', 'drop-shadow(0 4px 0 #4a0634) drop-shadow(0 0 24px #ff5ad1aa)']
        : x >= 25 ? ['Mega win!', '#5ad1ff', 'linear-gradient(#f0fbff,#9ae6ff 45%,#2fb4ff 80%,#0b4f8a)', 'drop-shadow(0 4px 0 #062a4a) drop-shadow(0 0 24px #5ad1ffaa)'] : ['Big win!', '#ffc83a'];
      celebrate({ title: tier[0], rc: tier[1], grad: tier[2], shadow: tier[3], line: `${t.name} \u00b7 ${Math.floor(x)}\u00d7 the ticket`, amount: win,
        coins: x >= 50 ? 100 : x >= 25 ? 75 : 50, ms: Math.min(4200, 1600 + x * 20), sub: ['added to your credit', `ticket ${fmt(t.price)}`], sound: () => play('big', .9) });
    } else { play('win', 0.8); coins(12); }
    bumpEl($('vCredit'));
  } else { note = 'No prize on this ticket' + (S.credit < 100 ? ': out of credit, reset it for free below' : '') + (saveFailed ? ' (not saved on this device)' : ''); noteTone = 'lose'; }
  render();
}

// ---------- buying ----------
const notEnough = () => `Not enough credit: ${T().name} costs ${fmt(T().price)}, you have ${fmt(S.credit)}`;
function buy() {
  if (busy || inPlay() || isHome()) return false;
  const t = T();
  if (S.credit < t.price) { setMsg(notEnough(), 'lose'); return false; }
  S.credit -= t.price;
  S.tk = E.buy(t.id, nextSeed ?? seed(), force); force = null; nextSeed = null;
  const st = S.stats[t.id]; st.n++; st.spent += t.price;
  save();
  note = ''; play('chip', 0.7);
  buildTicket(true);
  render();
  return true;
}
// ---------- home: the six tickets; tap one to open it ----------
const isHome = () => $('app').classList.contains('home');
// tapping a ticket buys it and opens it ready to scratch (buy = false only shows it: the Menu, and tests)
function openTicket(id, purchase = true) {
  if (!E.T[id] || busy || (inPlay() && id !== S.tk.theme)) return false;
  const card = document.querySelector(`.card[data-t="${id}"]`), from = isHome() && card ? card.getBoundingClientRect() : null;
  $('app').classList.remove('home');
  fit();
  setTheme(id);
  render();
  if (purchase && !inPlay()) buy();
  if (from) dealFrom(from, 0); else play('tick', 0.3);
  halo();
  return true;
}
function goHome() {
  if (isHome() || busy) return false;
  if (inPlay()) { setMsg('Scratch or reveal this ticket first', ''); return false; }
  $('app').classList.add('home');
  render();
  deal();
  play('tick', 0.2);
  return true;
}
// a burst of gold light behind a ticket as it opens
function halo() {
  const st = $('stage');
  st.classList.remove('halo');
  if (fast || RM.matches) return;
  void st.offsetWidth; st.classList.add('halo');
  clearTimeout(halo.t); halo.t = setTimeout(() => st.classList.remove('halo'), 900);
}
// the cards come in one after another
function deal() {
  const g = $('grid');
  g.classList.remove('enter');
  if (fast || RM.matches) return;
  void g.offsetWidth; g.classList.add('enter');
  clearTimeout(deal.t); deal.t = setTimeout(() => g.classList.remove('enter'), 900);
}
// every name on one line, all in the same size: the longest sets it
function fitCards() {
  if (!$('grid').offsetWidth) return;   // hidden behind a ticket: nothing to measure, the size found before stays
  const ns = [...document.querySelectorAll('.cn')];
  ns.forEach(n => n.parentElement.style.setProperty('--k', 1));
  let k = 1;
  for (const n of ns) if (n.scrollWidth > n.parentElement.clientWidth * 0.88) k = Math.min(k, n.parentElement.clientWidth * 0.88 / n.scrollWidth);
  ns.forEach(n => n.parentElement.style.setProperty('--k', k.toFixed(3)));
}
function setTheme(id) {
  if (!E.T[id] || busy || (inPlay() && id !== S.tk.theme)) return false;
  if (id === S.theme) return true;
  S.theme = id; save();
  const t = T();
  if (S.credit >= t.price) { note = `${t.name}: ${fmt(t.price)} a ticket, win up to ${fmt(t.top)}`; noteTone = ''; }
  buildTicket(false); render();
  return true;
}
// the ticket you tapped on the home screen grows out of its card into place
function dealFrom(a, rot = -6) {
  if (fast || RM.matches || !a) return;
  // where the ticket sits when still (its own print animation may be scaling it right now)
  const el = $('ticket'), st = $('stage').getBoundingClientRect();
  const b = { left: st.left + el.offsetLeft, top: st.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
  if (!b.width) return;
  el.classList.remove('print');
  const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2), k = a.width / b.width;
  el.getAnimations().forEach(x => x.cancel());
  const kf = [
    { transform: `translate(${dx}px,${dy}px) scale(${k.toFixed(3)}) rotate(${rot}deg)`, opacity: 0.6 },
    { transform: `translate(${dx * 0.15}px,${dy * 0.15}px) scale(1.03)`, opacity: 1, offset: 0.7 },
    { transform: 'none', opacity: 1 }
  ], how = { duration: 420, easing: 'cubic-bezier(.25,.8,.3,1)' };
  el.animate(kf, how);
  // the card behind the ticket that casts its shadow (#stage::after) moves with it
  $('stage').animate(kf, { ...how, pseudoElement: '::after' });
  play('tick', 0.3);
}
function doReset() {
  if (busy || inPlay()) return false;
  const before = S.credit;
  S.credit = START; S.last = null;
  save();
  note = `Credit reset: ${fmt(before)} \u2192 ${fmt(START)}` + (saveFailed ? ' (not saved on this device)' : ''); noteTone = '';
  render();
  return true;
}

// ---------- screen ----------
function setMsg(text, tone = '') {
  const m = $('msg'), s = m.firstElementChild;
  m.className = tone;
  if (s.textContent === text) return;
  s.textContent = text;
  fitMsg();
  s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop');
}
// a long message gets smaller type rather than being cut off
function fitMsg() {
  const m = $('msg'), s = m.firstElementChild;
  s.style.fontSize = '';
  let px = parseFloat(getComputedStyle(s).fontSize);
  while ((s.scrollWidth > s.clientWidth + 1 || s.offsetWidth > m.clientWidth) && px > 10) s.style.fontSize = (px -= 0.5) + 'px';
}
function message() {
  const tk = shown(), t = T();
  if (note) return setMsg(note, noteTone);
  if (isHome()) return setMsg(S.credit < 100 ? 'Out of credit: reset it for free below' : 'Tap a ticket to open it');
  if (inPlay() && tk) {
    const n = tk.open.filter(Boolean).length;
    return setMsg(n ? `${n} of ${tk.open.length} spots uncovered` : 'Scratch the foil, or press Reveal all');
  }
  if (S.credit < 100) return setMsg('Out of credit: reset it for free below');
  if (S.credit < t.price) return setMsg(notEnough(), 'lose');
  setMsg(`Press Buy to get a ${t.name} ticket for ${fmt(t.price)}`);
}
function render() {
  const t = T(), live = inPlay();
  const home = isHome();
  document.querySelectorAll('.card').forEach(b => {
    const short = S.credit < E.T[b.dataset.t].price;
    b.classList.toggle('short', short);
    b.setAttribute('aria-label', b.dataset.name + (short ? ', not enough credit' : ''));
  });
  $('vCredit').textContent = fmt(S.credit);
  $('vPrice').textContent = home ? '\u2014' : fmt(t.price);
  const l = $('vLast');
  l.textContent = S.last == null ? '\u2014' : fmt(S.last);
  l.classList.toggle('pos', S.last > 0);
  for (const b of document.querySelectorAll('#panel b')) if (b.dataset.fit !== b.textContent) { fitVal(b); b.dataset.fit = b.textContent; }
  $('buyPrice').textContent = fmt(t.price);
  $('buy').disabled = busy || live || S.credit < t.price;
  $('reveal').disabled = busy || !live;
  const broke = !live && S.credit < 100;
  $('app').classList.toggle('broke', broke);
  for (const [id, on] of [['playCtl', !broke], ['brokeCtl', broke]]) { $(id).classList.toggle('off', !on); $(id).inert = !on; }
  message();
  // a note is shown once: the next change of state replaces it
  note = ''; noteTone = '';
}
// a long amount shrinks to fit its box instead of being cut off
function fitVal(b) {
  b.style.fontSize = '';
  let px = parseFloat(getComputedStyle(b).fontSize);
  while (b.scrollWidth > b.clientWidth + 0.5 && px > 9) b.style.fontSize = (px -= 0.5) + 'px';
}
function bumpEl(el) { if (fast || RM.matches) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
function coins(n) {
  if (fast || RM.matches) return;
  const r = $('ticket').getBoundingClientRect(), fx = $('fx');
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'coin';
    const x = r.left + r.width / 2, y = r.top + r.height * 0.55;
    c.style.left = x - 9 + 'px'; c.style.top = y - 9 + 'px';
    fx.append(c);
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 120 + Math.random() * 220;
    const dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp;
    c.animate([{ transform: 'translate(0,0) scale(.4) rotateY(0)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(1) rotateY(360deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${dx * 1.2}px,${dy + 360}px) scale(.8) rotateY(720deg)`, opacity: 0 }],
      { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.4,1)', delay: Math.random() * 120 }).onfinish = () => c.remove();
  }
}
function renderMute() {
  $('muteBtn').innerHTML = S.mute
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="x" stroke-width="2.8" d="M15.5 8.5l6.5 7M22 8.5l-6.5 7"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 010 6M18.3 6.5a7.5 7.5 0 010 11"/></svg>';
  $('muteBtn').setAttribute('aria-label', S.mute ? 'Sound off' : 'Sound on');
  $('muteBtn').title = (S.mute ? 'Sound off' : 'Sound on') + ' (M)';
  $('sndSwitch').setAttribute('aria-checked', String(!S.mute));
}

// ---------- menu ----------
// a labelled number: the value big, its name under it
const tile = (label, value, tone = '') => `<div class="tile"><b${tone ? ` class="${tone}"` : ''}>${value}</b><small>${label}</small></div>`;
const tickets = n => `${n.toLocaleString('en-US')} ${n === 1 ? 'ticket' : 'tickets'}`;
const badge = id => `<em class="tic" data-t="${id}" aria-hidden="true">${ICON[id]}</em>`;
// amounts too long for their tile get smaller type; only a tab on screen can be measured
const fitTiles = () => { if ($('menu').open) document.querySelectorAll('.mpanel:not([hidden]) .tile b, .mpanel:not([hidden]) dd').forEach(fitVal); };
function renderMenu(confirming = false) {
  const t = T(), live = inPlay(), tk = shown(), s = E.stats(t.id);
  // the ticket picked now, and how far it is
  const open = tk ? tk.open.filter(Boolean).length : 0;
  $('nowPlaying').innerHTML = `<div class="mhead">${badge(t.id)}<div><b>${t.name}</b><small>${t.short}</small></div><span class="pill${live ? ' on' : ''}">${live ? 'In play' : tk ? 'Finished' : 'Not bought'}</span></div><p>${t.rule}</p>`
    + '<div class="tiles">' + tile('Price', fmt(t.price)) + tile('Win up to', fmt(t.top))
    + (live ? tile('Uncovered', `${open} of ${tk.open.length}`) : tk ? tile('Prize', fmt(tk.prize), tk.prize ? 'pos' : '') : tile('Any prize', `1 in ${oneIn(s.oneIn)}`)) + '</div>';
  // your results
  let n = 0, sp = 0, won = 0, best = 0;
  $('resList').innerHTML = E.ORDER.map(id => {
    const x = S.stats[id]; n += x.n; sp += x.spent; won += x.won; best = Math.max(best, x.best);
    return `<li data-r="${id}">${badge(id)}<b>${E.T[id].name}</b><small>${x.n ? tickets(x.n) : 'Not bought yet'}</small>`
      + (x.n || x.won ? `<dl><div><dt>Spent</dt><dd>${fmt(x.spent)}</dd></div><div><dt>Won</dt><dd class="${x.won ? 'pos' : ''}">${fmt(x.won)}</dd></div><div><dt>Return</dt><dd>${x.spent ? pctRes(x.won / x.spent) : '\u2014'}</dd></div></dl>` : '') + '</li>';
  }).join('');
  const net = won - sp;
  $('resTiles').innerHTML = tile(n === 1 ? 'Ticket bought' : 'Tickets bought', n.toLocaleString('en-US')) + tile('Spent', fmt(sp)) + tile('Won', fmt(won), won ? 'pos' : '')
    + tile('Net result', (net > 0 ? '+' : net < 0 ? '\u2212' : '') + fmt(Math.abs(net)), net > 0 ? 'pos' : '') + tile('Return', sp ? pctRes(won / sp) : '\u2014') + tile('Best prize', best ? fmt(best) : '\u2014');
  $('resNote').textContent = (live ? 'The ticket in play counts as spent; its prize is added when it is uncovered. ' : '') + 'These are your own results on this device, not the odds: they swing a lot over a few tickets.';
  $('statsReset').disabled = !n && !won;
  // tickets and odds
  document.querySelectorAll('.tko').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.tk === S.theme)); b.disabled = live && b.dataset.tk !== S.tk.theme; });
  $('tkNote').textContent = live ? `Finish the ${E.T[S.tk.theme].name} ticket in play first to switch tickets.` : `${t.name}: ${t.short.toLowerCase()}. ${t.rule}`;
  $('oddsTitle').textContent = `${t.name} prizes and odds`;
  $('oddsTable').innerHTML = '<tr><th>Prize</th><th>Odds</th><th>Chance</th></tr>'
    + [...s.rows].reverse().map(r => `<tr><td>${fmt(r.prize)}</td><td>1 in ${oneIn(r.oneIn)}</td><td>${(r.p * 100).toFixed(4)}%</td></tr>`).join('')
    + `<tr class="tot"><td>Any prize</td><td>1 in ${oneIn(s.oneIn)}</td><td>${(s.pWin * 100).toFixed(2)}%</td></tr>`;
  $('oddsTiles').innerHTML = tile('Return to player', pct(s.rtp)) + tile('House edge', pct(1 - s.rtp)) + tile('Any prize', `1 in ${oneIn(s.oneIn)}`) + tile('Win nothing', pct(1 - s.pWin));
  $('oddsSum').textContent = `On average ${fmt(Math.round(s.rtp * t.price))} of every ${fmt(t.price)} spent comes back as prizes.`;
  // the Android app is offered on the web only: inside the app you have it already
  $('getApp').hidden = !!window.Capacitor;
  // credit
  $('credReset').hidden = confirming; $('credConfirm').hidden = !confirming;
  $('credReset').disabled = live || busy;
  $('credNote').textContent = live ? `Finish the ticket in play first: its ${fmt(S.tk.price)} is already spent.`
    : 'Resetting is free, and your results stay as they are.';
  $('credTiles').innerHTML = tile('Your credit', fmt(S.credit)) + tile('After a reset', fmt(START));
  $('credAsk').textContent = `Set your credit from ${fmt(S.credit)} to ${fmt(START)}?`;
  document.querySelectorAll('.foilopt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.foil === S.foil)));
  document.querySelectorAll('.brushopt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.brush === S.brush)));
  // the preview: this ticket's paper under the chosen foil, one stroke rubbed off, as wide against it as on a ticket (brushW)
  $('lookPrev').innerHTML = `<svg viewBox="0 0 320 150" data-t="${t.id}" role="img" aria-label="${S.foil} foil, scratched with ${S.brush === 'wide' ? 'the wide sweep' : 'a coin'}">
    <defs><linearGradient id="pvF" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--fo1)"/><stop offset=".3" style="stop-color:var(--fo2)"/><stop offset=".5" style="stop-color:var(--fo3)"/><stop offset=".75" style="stop-color:var(--fo2)"/><stop offset="1" style="stop-color:var(--fo4)"/></linearGradient>
    <mask id="pvM"><rect width="320" height="150" fill="#fff"/><path d="M34 108L96 42L132 108L194 42L230 108L286 42" fill="none" stroke="#000" stroke-width="${320 * (S.brush === 'wide' ? .13 : .075)}" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>
    <rect width="320" height="150" fill="#fbf3e2"/><g font-size="38" text-anchor="middle">${[52, 124, 196, 268].map(x => `<text x="${x}" y="89">${ICON[t.id]}</text>`).join('')}</g>
    <rect width="320" height="150" fill="url(#pvF)" mask="url(#pvM)"/></svg>`;
  $('foilNote').textContent = live ? 'A new foil starts with your next ticket. The one in play changes too if you reload the page or turn the screen.' : '';
  fitTiles();
}
function buildStatic() {
  $('grid').innerHTML = E.ORDER.map((id, i) => { const t = E.T[id], name = `${t.name}, ${fmt(t.price)} a ticket, win up to ${fmt(t.top)}`;
    return `<button class="card" data-t="${id}" data-name="${name}" style="--i:${i}" aria-label="${name}" title="${t.name} (${i + 1})"><span class="cn">${t.name.toUpperCase()}</span><span class="ci" aria-hidden="true">${id === 'duel' ? '<b class="suit">\u2660\uFE0E</b>' : ICON[id]}</span><span class="cw">Win up to<b>${fmt(t.top)}</b></span><span class="cf"><b>${fmt(t.price)}</b></span></button>`; }).join('');
  $('tkOpts').innerHTML = E.ORDER.map(id => `<button class="theme tko" data-tk="${id}" data-t="${id}" aria-pressed="false"><em>${ICON[id]}</em>${E.T[id].name}<small>${fmt(E.T[id].price)}</small></button>`).join('');
  $('rulesList').innerHTML = E.ORDER.map(id => {
    const t = E.T[id], s = E.stats(id);
    const extra = {
      trio: 'Nine amounts. Only one amount can appear three times on a ticket.',
      comet: 'Two winning numbers and eight of your numbers, all from 1 to 30. Each winning number can be matched once; a comet counts on its own.',
      pearl: 'Twelve sea spots. Every pearl and every pair of twin pearls on the ticket pays.',
      lantern: 'Three rows of three symbols, each with its prize box. The multiplier (\u00d71, \u00d72, \u00d73, \u00d75 or \u00d710) applies to the total of the winning rows; on a ticket with no winning row it has nothing to multiply.',
      duel: 'Card order from low to high: 2, 3 \u2026 10, J, Q, K, A. Suits do not matter. Six of your cards against one dealer card.',
      vault: 'Twelve spots and the vault box. Keys open the vault only when there are three of them; a ticket never shows more than three.',
    }[id];
    return `<div class="mcard rule"><div class="mhead">${badge(id)}<div><b>${t.name}</b><small>${fmt(t.price)} a ticket</small></div></div><p>${t.rule} ${extra}</p>`
      + `<div class="tiles">${tile('Top prize', fmt(t.top))}${tile('Any prize', '1 in ' + oneIn(s.oneIn))}${tile('Return to player', pct(s.rtp))}</div></div>`;
  }).join('');
}
const mtabs = [...document.querySelectorAll('.mtab')];
function showTab(id, focus) {
  for (const b of mtabs) { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
  document.querySelectorAll('.mpanel').forEach(p => { p.hidden = p.id !== 'tab-' + id; });
  $('menu').querySelector('.sheet').scrollTop = 0;
  fitTiles();
}
mtabs.forEach((b, i) => {
  b.addEventListener('click', () => showTab(b.dataset.tab));
  b.addEventListener('keydown', e => {
    const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: mtabs.length - 1 }[e.key];
    if (k === undefined) return;
    e.preventDefault(); showTab(mtabs[(k + mtabs.length) % mtabs.length].dataset.tab, true);
  });
});
function applyLook() {
  document.documentElement.dataset.foil = S.foil;
  if (cv) { delete cv.dataset.painted; sizeFoil(); }
}

// ---------- wiring ----------
buildStatic();
$('grid').addEventListener('click', e => { const b = e.target.closest('.card'); if (b) openTicket(b.dataset.t); });
$('back').onclick = goHome;
$('tkOpts').addEventListener('click', e => { const b = e.target.closest('.tko'); if (b && (isHome() ? openTicket(b.dataset.tk, false) : setTheme(b.dataset.tk))) renderMenu(); });
$('buy').onclick = buy;
$('reveal').onclick = revealAll;
$('reset').onclick = () => { if (S.credit < 100) doReset(); };
document.querySelectorAll('.foilopt').forEach(b => b.addEventListener('click', () => {
  // repainting would put foil back over spots half scratched, so the foil changes between tickets only
  S.foil = b.dataset.foil; save();
  document.documentElement.dataset.foil = S.foil;
  if (!inPlay()) applyLook();
  renderMenu();
}));
document.querySelectorAll('.brushopt').forEach(b => b.addEventListener('click', () => { S.brush = b.dataset.brush; save(); renderMenu(); }));
// iPhone Safari ignores user-scalable=no: its own pinch gestures are stopped here; and no copy menu on a long press or right click
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
document.addEventListener('contextmenu', e => e.preventDefault());
const toggleMute = () => { S.mute = !S.mute; if (S.mute) scratchQuiet(); save(); renderMute(); };
$('muteBtn').onclick = $('sndSwitch').onclick = toggleMute;
// while the Menu is open the status bar takes the colour of the page's top under the dark layer, and gets its own back after
const MENU_TOP = (() => { const c = (document.querySelector('meta[name=theme-color]')?.content || '#33265a').slice(1); return '#' + [0, 2, 4].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) / 3).toString(16).padStart(2, '0')).join(''); })();
// put back as soon as it closes, whichever way (button, tap outside, Esc): the open attribute goes, which an observer sees at once
new MutationObserver(() => { if (!$('menu').open) { statusBar(THEME_COLOR); document.documentElement.classList.remove('menufull'); } }).observe($('menu'), { attributes: true, attributeFilter: ['open'] });
// on an upright phone the Menu fills the screen (css/fit.css), so the status bar takes the Menu's own top colour
const MENU_FULL = matchMedia('(max-width:600px) and (orientation:portrait)');
const openMenu = tab => { renderMenu(); showTab(tab); $('menu').showModal(); fitTiles(); document.documentElement.classList.toggle('menufull', MENU_FULL.matches); statusBar(MENU_FULL.matches ? getComputedStyle(document.documentElement).getPropertyValue('--rail').trim() : MENU_TOP); };
$('menuBtn').onclick = () => openMenu('play');
// ? opens the Menu straight at the rules
$('rulesBtn').onclick = () => openMenu('rules');
$('menuClose').onclick = () => $('menu').close();
$('menu').addEventListener('click', e => { if (e.target === $('menu')) $('menu').close(); });
$('credReset').onclick = () => { if (!inPlay()) { renderMenu(true); $('credYes').focus(); } };
$('credNo').onclick = () => renderMenu();
$('credYes').onclick = () => { if (doReset()) $('menu').close(); else renderMenu(); };
$('statsReset').onclick = () => { for (const id of E.ORDER) S.stats[id] = blank(); save(); renderMenu(); };
document.addEventListener('pointerup', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.pointerType !== '') setTimeout(() => b.blur(), 0); });
addEventListener('keydown', e => {
  if ($('menu').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase(), onButton = e.target.closest && e.target.closest('button');
  if (k === 'escape' || k === 'backspace') { e.preventDefault(); return goHome(); }
  if (k === ' ' || k === 'enter') { if (onButton || isHome()) return; e.preventDefault(); if (!buy() && !inPlay()) message(); return; }
  if (k === 'r') { e.preventDefault(); return revealAll(); }
  if (k === 'm') { e.preventDefault(); return toggleMute(); }
  if (/^[1-6]$/.test(k)) { e.preventDefault(); if (!openTicket(E.ORDER[+k - 1])) setMsg('Scratch or reveal this ticket first', ''); }
});
const ro = new ResizeObserver(() => { fit(); fitCards(); fitMsg(); for (const b of document.querySelectorAll('#panel b')) fitVal(b); fitTiles(); });
ro.observe($('stage')); ro.observe($('grid')); ro.observe($('textSize'));   // (the last one: the phone's text size changed)

// ---------- celebration: a full-screen moment for something big, in the style of the slot's big wins ----------
// celebrate({ title, line, amount, text, sub, art, rc, grad, shadow, coins, sound, quiet }) shows it; a tap closes it once the amount has landed.
// amount (a number) counts up as +x.xx with the clink of chips; or text is shown as it is. Static with reduced motion.
const cel = document.createElement('div');
cel.id = 'cel'; cel.hidden = true;
cel.setAttribute('role', 'dialog'); cel.setAttribute('aria-modal', 'true'); cel.setAttribute('aria-labelledby', 'celTitle'); cel.setAttribute('aria-describedby', 'celLine celAmt celSub');
cel.innerHTML = '<div class="rays" aria-hidden="true"></div><canvas aria-hidden="true"></canvas><div class="box"><div class="art" aria-hidden="true"></div><h2 id="celTitle"></h2><p id="celLine"></p><p id="celAmt"></p><p id="celSub"></p><p class="hint">Tap to continue</p></div>';
document.body.append(cel);
cel.addEventListener('cancel', () => celShut?.());        // the app's back button (app/native.js)
// the phone's status bar takes the colour at the very top of the screen: the page's, or, while a big win covers it,
// the celebration's top edge (95% black over the page), so the two read as one
const THEME_COLOR = document.querySelector('meta[name=theme-color]')?.content || '#33265a', CEL_TOP = '#030205';
const statusBar = c => document.querySelector('meta[name=theme-color]')?.setAttribute('content', c);
let coverT = 0, celShut = null;   // celShut closes the win on screen at once
function celebrate(o) {
  const q = s => cel.querySelector(s), amt = q('#celAmt');
  cel.style.setProperty('--rc', o.rc);
  if (o.grad) cel.style.setProperty('--grad', o.grad); else cel.style.removeProperty('--grad');
  if (o.shadow) cel.style.setProperty('--tsh', o.shadow); else cel.style.removeProperty('--tsh');
  q('.art').innerHTML = o.art || '';
  q('#celTitle').textContent = o.title; q('#celLine').textContent = o.line || '';
  q('#celSub').replaceChildren(...(o.sub || []).map(t => Object.assign(document.createElement('span'), { textContent: t })));
  const final = o.amount != null ? '+' + fmt(o.amount) : o.text || '';
  cel.dataset.quiet = o.quiet ? '1' : '';
  cel.hidden = false; statusBar(CEL_TOP); clearTimeout(coverT); coverT = setTimeout(() => { if (!cel.hidden) document.documentElement.classList.add('covered'); }, CEL_FAST() ? 0 : 350); cel.classList.remove('in', 'pulse'); void cel.offsetWidth; if (!CEL_FAST()) cel.classList.add('in');   // tests see it settled
  // the title and the amount keep to one line (smaller if they must); the small lines may wrap, but balanced, so no word is left alone
  celFit(q('#celTitle')); amt.textContent = final; celFit(amt);
  celNoLone(q('#celLine')); q('#celSub').querySelectorAll('span').forEach(celNoLone);
  const calm = CEL_FAST() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = q('canvas'), ctx = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const N = !o.coins || CEL_FAST() ? 0 : calm ? 12 : o.coins;
  const coins = Array.from({ length: N }, () => ({ x: Math.random() * W, y: calm ? Math.random() * H : -Math.random() * H * 1.2, vx: (Math.random() - .5) * 2 * dpr, vy: (2 + Math.random() * 4) * dpr, r: (8 + Math.random() * 8) * dpr, a: Math.random() * 6.28, va: .05 + Math.random() * .15 }));
  let alive = true;
  let prevT = 0;
  const draw = now => {
    if (!alive) return;
    // moved by time: the same speed on a 60, 90 or 120 Hz screen, the one it has at 60 (a long stall counts as at most 3 frames)
    const dt = prevT && now ? Math.min(3, (now - prevT) / (1000 / 60)) : 1; prevT = now || 0;
    ctx.clearRect(0, 0, W, H);
    for (const c of coins) {
      if (!calm) { c.vy += .12 * dpr * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; if (c.y - c.r > H) { c.y = -c.r * 2; c.vy = (2 + Math.random() * 3) * dpr; c.x = Math.random() * W; } }
      const s = c.s || (c.s = coinPic(c.r, dpr));
      ctx.setTransform(Math.abs(Math.cos(c.a)) * .9 + .1, 0, 0, 1, c.x, c.y); ctx.drawImage(s, -s.width / 2, -s.height / 2);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!calm) requestAnimationFrame(draw);
  };
  if (N) draw(); else ctx.clearRect(0, 0, W, H);
  let counting = o.amount > 0 && !calm, pos = 0, rate = 1 / (o.ms || 1800), last = 0, lastChip = 0, shownAt = 0;
  const landed = () => { counting = false; amt.textContent = final; shownAt = performance.now(); cel.classList.remove('pulse'); void cel.offsetWidth; cel.classList.add('pulse'); };
  const step = now => {
    if (!counting || !alive) return;
    pos = Math.min(1, pos + (now - last) * rate); last = now;
    amt.textContent = '+' + fmt(o.amount * (1 - Math.pow(1 - pos, 3)));
    if (now - lastChip > 200) { CEL_TICK(); lastChip = now; }
    if (pos < 1) requestAnimationFrame(step); else landed();
  };
  if (counting) { amt.textContent = '+' + fmt(0); setTimeout(() => { last = performance.now(); requestAnimationFrame(step); }, 450); }
  else landed();
  if (o.sound && !CEL_FAST()) setTimeout(o.sound, 120);
  return new Promise(done => {
    const shut = celShut = () => { alive = false; counting = false; celShut = null; cel.hidden = true; statusBar(THEME_COLOR); clearTimeout(coverT); document.documentElement.classList.remove('covered'); cel.onclick = null; removeEventListener('keydown', key, true); done(); };
    const tap = () => {
      if (counting) { rate = Math.max(rate, (1 - pos) / 600); return; }
      if (!CEL_FAST() && performance.now() - shownAt < 700) return;   // the result stays up a moment before a tap can close it
      shut();
    };
    const key = e => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); tap(); } };
    cel.onclick = tap; addEventListener('keydown', key, true);
  });
}
// one coin of the rain, drawn once for its size: the gradient, its dark rim and its light inner ring
const COINS = new Map();
// drawn ahead, while the page is idle, so a big win's first frame only copies them (every size the rain can pick)
// (at most 2 s late: a page that always animates may never be idle; a win before then draws what is missing, as before)
(window.requestIdleCallback || setTimeout)(() => { const d = Math.min(2, devicePixelRatio || 1); for (let r = 8 * d; r <= 16 * d; r += .5) coinPic(r, d); }, { timeout: 2000 });
function coinPic(r, dpr) {
  r = Math.round(r * 2) / 2;
  const key = r + ':' + dpr; let o = COINS.get(key);
  if (!o) {
    const m = Math.ceil(r + dpr * 2), g = (o = document.createElement('canvas')).getContext('2d');
    o.width = o.height = m * 2; g.translate(m, m);
    const gr = g.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); gr.addColorStop(0, '#fff6b8'); gr.addColorStop(.5, '#ffc21a'); gr.addColorStop(1, '#a85a00');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 6.283); g.fill(); g.strokeStyle = '#7a3f00'; g.lineWidth = 1.5 * dpr; g.stroke();
    g.beginPath(); g.arc(0, 0, r * .62, 0, 6.283); g.strokeStyle = '#ffe58a'; g.lineWidth = 1.2 * dpr; g.stroke();
    COINS.set(key, o);
  }
  return o;
}
// the words of an element, counted per line they sit on
function celRows(x) {
  const out = new Map(), tw = document.createTreeWalker(x, NodeFilter.SHOW_TEXT), rg = document.createRange();
  for (let n; (n = tw.nextNode());) for (const m of n.data.matchAll(/\S+/g)) {
    rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
    const top = Math.round(rg.getClientRects()[0]?.top / 4); out.set(top, (out.get(top) || 0) + 1);
  }
  return [...out.values()];
}
// a small line may wrap, but no word is left on a line alone: if one would be, the line gets a little smaller
function celNoLone(x) {
  x.style.fontSize = '';
  let fs = parseFloat(getComputedStyle(x).fontSize), k = 0;
  const bad = () => { const r = celRows(x), w = r.reduce((a, b) => a + b, 0); return w > 1 && r.some(n => n < 2); };
  while (bad() && fs > 9 && k++ < 40) { fs -= .5; x.style.fontSize = fs + 'px'; }
}
// the title keeps to one line: smaller if it must
function celFit(t, min = 16) {
  t.style.fontSize = '';
  let fs = parseFloat(getComputedStyle(t).fontSize), k = 0;
  while (t.scrollWidth > t.clientWidth + .5 && fs > min && k++ < 80) { fs -= .5; t.style.fontSize = fs + 'px'; }
}
const CEL_FAST = () => fast, CEL_TICK = () => play('chip', .35);

// ---------- go ----------
// after the celebration is set up: a big win paid on load (below) shows it
document.documentElement.dataset.foil = S.foil;
$('app').classList.toggle('home', !inPlay());
buildTicket(false);
// a ticket that was fully uncovered but not yet paid when the page closed is paid now
if (S.tk && !S.tk.paid && S.tk.open.every(Boolean)) finish();   // it renders, saying what the ticket paid
else {
  if (inPlay() && S.tk.open.some(Boolean) && !note) note = 'Ticket restored after reload: spots already uncovered stay uncovered';
  render();
}
renderMute();
// ---------- the phone's back button or gesture: one step back, as the header's arrow does; in the shop it leaves ----------
// Each step in (a ticket; the Menu or a big win over it) is one entry in the page's history, numbered in its state. It is made
// at the tap that opens the step, because Chrome passes over entries made without a touch. A step closed any other way takes
// its entry with it.
const deep = () => (isHome() ? 0 : 1) + ($('menu').open || !cel.hidden ? 1 : 0), entry = () => history.state?.lf || 0;
let leaving = false;                                    // our own way back is still under way: its popstate is not the player's
function syncBack() {
  // in the Android app the back button comes to app/native.js instead, so there it gets no entries: never both
  if (leaving || window.Capacitor?.isNativePlatform?.()) return;
  while (entry() < deep()) history.pushState({ lf: entry() + 1 }, '');
  if (entry() > deep()) { leaving = true; history.go(deep() - entry()); }
}
addEventListener('popstate', () => {
  if (leaving) leaving = false;
  else for (let d = deep(); d > entry(); d = deep()) {
    if (celShut) celShut(); else if ($('menu').open) $('menu').close(); else goHome();
    if (deep() === d) break;                            // a ticket in play stays, with the arrow's message; its entry comes back below
  }
  syncBack();
});
{ const o = new MutationObserver(syncBack); o.observe($('app'), { attributeFilter: ['class'] }); o.observe($('menu'), { attributeFilter: ['open'] }); o.observe(cel, { attributeFilter: ['hidden'] }); }
syncBack();
if (isHome()) deal();
document.fonts?.ready.then(() => { fitCards(); if (cv) { delete cv.dataset.painted; fit(); } });
if (TEST) window.__lf = {
  celebrate,
  get S() { return S; }, get busy() { return busy; }, get leaving() { return leaving; }, E, save,
  // open a ticket without buying it, so a test can choose the prize before it buys
  show(id) { return openTicket(id, false); },
  // fast: no motion and no waiting, so a test never waits on the clock
  set fast(v) { fast = v; document.documentElement.classList.toggle('fast', !!v); },
  // the next ticket bought prints this prize row (index into the ticket's table, or -1 for no prize) and way
  force(tier, way = 0) { force = { tier, way }; },
  // the next ticket bought has this seed: the same ticket face every time, to measure the same moment
  seed(n) { nextSeed = (n >>> 0) || 1; },
  // zone rectangles in page pixels, for driving the pointer
  zones() { const r = cv.getBoundingClientRect(), kx = r.width / cv.width, ky = r.height / cv.height; return rects.map(q => ({ x: r.left + q.x * kx, y: r.top + q.y * ky, w: q.w * kx, h: q.h * ky })); },
  // foil left at a point on the page (alpha 0-255), anywhere on the sheet
  alphaAt(x, y) { const r = cv.getBoundingClientRect(); return cx.getImageData(Math.round((x - r.left) * cv.width / r.width), Math.round((y - r.top) * cv.height / r.height), 1, 1).data[3]; },
  // the foil chips falling right now (drawn on a canvas, so a test cannot count elements)
  get flakes() { return flk.length; },
  foilAt(i) { const q = rects[i]; const d = cx.getImageData(Math.round(q.x + q.w / 2), Math.round(q.y + q.h / 2), 1, 1).data; return d[3]; },
};
try { if ('serviceWorker' in navigator && !TEST && !window.Capacitor &&   // the Android app has every file inside already
    (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
})();

showVersion(document.getElementById('ver'));
