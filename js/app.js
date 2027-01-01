(() => {
const E = Engine;
const KEY = 'luckyFoil5', START = 500000;              // cents: 5,000.00
const TEST = new URLSearchParams(location.search).has('test');
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const calmly = () => fast || RM.matches;                // no motion: reduced motion, or a test in a hurry
const $ = id => document.getElementById(id);
const fmt = E.fmt;
const seed = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] || 1; };
const pct = x => (x * 100).toFixed(2) + '%';
// your own return can be huge after a big win: from 1,000% on, whole percents with separators, so the column fits a phone
const pctRes = x => x >= 10 ? Math.round(x * 100).toLocaleString('en-US') + '%' : pct(x);
const oneIn = x => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// two pictures are drawn (index.html), the others are emoji
const pic = id => `<svg class="pic" aria-hidden="true"><use href="#p-${id}"/></svg>`;
const ICON = { trio: '\u{1F352}', comet: '\u2604\uFE0F', pearl: '\u{1F41A}', lantern: '\u{1F3EE}', duel: pic('duel'), vault: pic('vault') };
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
    S.last = okCents(s.last) && s.last ? s.last : null;    // (older saves: a ticket without a prize was kept here as a win of 0.00)
    if (s.stats && typeof s.stats === 'object') for (const id of E.ORDER) {
      const x = s.stats[id];
      if (x && ['n', 'spent', 'won', 'best'].every(k => okCents(x[k]))) S.stats[id] = { n: x.n, spent: x.spent, won: x.won, best: x.best };
    }
    if (s.tk) {
      if (E.valid(s.tk) && typeof s.tk.paid === 'boolean') { S.tk = s.tk; S.tk.open = S.tk.open.map(Boolean); S.theme = S.tk.theme;
        // its foil and its strokes: a save from before 1.0.10 has neither
        if (!FOILS.includes(S.tk.foil)) S.tk.foil = S.foil;
        const st = S.tk.st; if (!Array.isArray(st) || !st.every(l => Array.isArray(l) && l.length % 2 === 1 && l.every(Number.isFinite))) S.tk.st = []; }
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
const SND = { chip: 'chips-handle-1', tick: 'card-place-1', big: 'jingles_STEEL02' };
let AC = null, out = null, noise = null, noiseGain = null, noiseBuf = null;
const BUF = {}, RAW = {}, due = {};
// An ordinary win: a soft, high three-note chime (G5, C6, E6, a C major chord), each note ringing into the next. The same one as in Nightcap 21.
// Made here rather than from a clip: nearly pure tones with a rounded start and no buzz, because it is heard many times a visit.
function winChime() {
  const sr = 22050, len = 1.1, n = Math.round(sr * len), buf = AC ? AC.createBuffer(1, n, sr) : new AudioBuffer({ length: n, sampleRate: sr }), x = buf.getChannelData(0);
  for (const [t0, f, level] of [[0, 783.99, .8], [.1, 1046.5, .8], [.2, 1318.51, 1]]) {
    for (let i = Math.round(t0 * sr); i < n; i++) {
      const t = i / sr - t0, w = 2 * Math.PI * f * t;
      const env = level * Math.sin(Math.PI / 2 * Math.min(1, Math.max(0, t) / .015)) * Math.exp(-5 * t) * Math.min(1, (len - t0 - t) / .1);
      x[i] += env * (Math.sin(w) + .1 * Math.exp(-6 * t) * Math.sin(2 * w));
    }
  }
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) x[i] /= peak;
  return buf;
}
// quiet as soon as the game is out of sight: another tab, another app, the screen off
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) AC.suspend(); else { AC.resume(); nap(); } });

function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); nap(); if (Object.keys(BUF).length < 4) soundFiles(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    out = AC.createGain(); out.gain.value = S.mute ? 0 : 1; out.connect(AC.destination);     // everything goes through here, so Sound off is silent at once
    soundFiles();
  } catch { AC = null; }
}
// the chime is made and the files are fetched once the page is at rest, so the first touch only has to unpack them: that touch can already win.
// one that is still not ready when it is wanted is played as soon as it is, unless that is too late to belong to what is seen
function soundFiles() {
  try { BUF.win ||= winChime(); } catch {}              // an old browser makes it at the first touch instead
  for (const [k, f] of Object.entries(SND)) {
    RAW[k] ||= fetch('sounds/' + f + '.ogg').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(() => { delete RAW[k]; });
    if (AC && !BUF[k]) RAW[k].then(b => b && !BUF[k] && AC.decodeAudioData(b.slice(0))).then(d => { if (!d) return; BUF[k] = d; RAW[k] = Promise.resolve(); if (due[k] && performance.now() - due[k].t < 400) play(k, due[k].vol); due[k] = null; }).catch(() => {});
  }
}
// asleep after 4 quiet seconds: the scratch noise stops and the sound engine rests; a touch, a key or a sound wakes it
function nap() { clearTimeout(nap.t); nap.t = setTimeout(() => { if (noise) { try { noise.stop(); noise.disconnect(); } catch {} noise = null; noiseGain = null; } if (AC && AC.state === 'running') AC.suspend().catch(() => {}); }, 4000); }
function play(k, vol = 1) {
  if (S.mute || !AC) return;
  if (!BUF[k]) { due[k] = { t: performance.now(), vol }; return; }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  nap();
  try { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = BUF[k]; g.gain.value = vol; s.connect(g).connect(out); s.start(); } catch {}
}
// a spot is uncovered. The last one of a winning ticket is heard as the win sound alone: this clip is as loud as the chime and would land on its second note
const spotSound = vol => { if (!S.tk.open.every(Boolean) || !E.score(S.tk).win) play('tick', vol); };
// the scratch: filtered noise, louder the faster you rub
function scratchSound(speed) {
  if (TEST && !S.mute) window.__scratched = (window.__scratched || 0) + 1;   // tests read that the scratch was heard
  if (S.mute || !AC) return;
  if (AC.state === 'suspended' && !document.hidden) AC.resume().catch(() => {});       // a finger that lay still for a while, then rubs on
  nap();
  try {
    if (!noise) {
      if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
      noise = AC.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.7;
      noiseGain = AC.createGain(); noiseGain.gain.value = 0;
      noise.connect(f).connect(noiseGain).connect(out); noise.start();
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
let cv = null, cx = null, sx = null, rects = [];     // the foil, its brush, the brush of its shadow, and the spots
function barcode(seed) {
  const r = E.rng32(seed || 7);
  let x = 0, bars = '';
  while (x < 96) { const w = 0.6 + Math.floor(r() * 3) * 0.7; if (r() < 0.55) bars += `<rect x="${x.toFixed(1)}" width="${w.toFixed(1)}" height="20"/>`; x += w + 0.5 + r() * 1.1; }
  return `<svg class="bc" viewBox="0 0 98 20" preserveAspectRatio="none" aria-hidden="true">${bars}</svg>`;
}
function buildTicket(feed = false) {
  const t = T(), tk = shown(), old = $('ticket');
  let el = old;
  if (feed) {
    // the next ticket comes off the roll while the old one leaves: the old one keeps its print, not its names
    el = document.createElement('div'); el.className = 'ticket'; el.id = 'ticket';
    old.removeAttribute('id'); old.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    old.after(el);
  }
  el.dataset.t = t.id;
  let i = 0;
  const spots = LAYOUT[t.id].map(c => {
    if (/^[A-Z]/.test(c)) return `<div class="lab">${c}</div>`;
    const k = i++, cls = c.split(' '), z = tk && tk.zones[k];
    const col = cls[1] ? ` style="grid-column:${cls[1].slice(1)}"` : '';
    return `<div class="z ${cls[0]}${tk && tk.open[k] ? ' open' : ''}" data-i="${k}"${col}${tk && tk.open[k] ? '' : ' aria-hidden="true"'}>${zoneHTML(z)}</div>`;
  }).join('');
  const sign = `<span class="sign" aria-hidden="true">${ICON[t.id]}</span>`;
  el.innerHTML = `<h2 class="tn">${t.name.toUpperCase()}</h2>
    <div class="tu"><b><small>Price</small> ${fmt(t.price)}</b><span><small>Win up to</small> ${fmt(t.top)}</span></div>
    <p class="tr">${t.rule}</p>
    <div class="play${tk ? tk.paid ? '' : ' live wait' : ' new'}" id="play"><span class="mark" aria-hidden="true">${ICON[t.id]}</span>${spots}<canvas class="cover" id="shade" aria-hidden="true"></canvas><canvas class="cover" id="foil" aria-label="${tk ? 'Scratch foil: rub anywhere to uncover' : 'Buy a ticket to scratch'}"></canvas><canvas class="cover" id="flk" aria-hidden="true"></canvas></div><canvas id="coin" width="1" height="1" aria-hidden="true"></canvas>
    <div class="tear" aria-hidden="true"></div>
    <div class="stub">${sign}${barcode(tk ? tk.seed : 0)}${sign}<div class="tf"><span>${tk ? 'No. ' + E.serial(tk) : 'Free play'}</span><span>&middot;</span><span>No cash value</span></div></div>`;
  // spots of one kind keep the same lines: one with no amount (a key among prizes) holds an empty line,
  // so its picture sits level with its neighbours' pictures
  const zs = [...el.querySelectorAll('.z')];
  for (const kind of new Set(zs.map(z => z.classList[1]))) {
    const same = zs.filter(z => z.classList[1] === kind);
    if (same.some(z => z.querySelector('.v'))) same.forEach(z => { if (z.firstChild && !z.querySelector('.v')) z.insertAdjacentHTML('beforeend', '<b class="v ph" aria-hidden="true">0.00</b>'); });
  }
  el.querySelectorAll('.play .e').forEach(e => { e.dataset.g = e.textContent; });   // the copy that carries the glow (css)
  cv = $('foil'); cx = cv.getContext('2d'); sx = $('shade').getContext('2d');
  shreds = []; line = null; down = null; toolKey = ''; fitted = '';
  wireFoil();
  fit();
  if (tk && tk.paid) lightAll();
  return feed ? old : null;
}
// the biggest ticket that fits the space: as wide as the row of tickets and the buttons, and as tall as it
// likes to be (width / 0.76); when the height runs short it gets a little squatter (down to width / 0.86,
// the scratch area takes the difference) before it gets narrower
let fitted = '', TW = 300;
function fit() {
  const root = document.documentElement;
  // the phone's text size setting scales every font and line height, but no box: print on a ticket must not outgrow it
  const tz = 100 / ($('textSize').getBoundingClientRect().height || 100);
  if (tz !== fit.tz) root.style.setProperty('--tz', fit.tz = tz);
  if (isHome()) return;
  const st = $('stage').getBoundingClientRect();
  if (!st.width) return;
  // the widest a ticket gets: 470px, more on a big screen (--tcap in css/fit.css)
  const cap = parseFloat(getComputedStyle(root).getPropertyValue('--tcap')) || 470;
  const now = [st.width, st.height, tz, cap].join();
  if (now === fitted) return;                           // this ticket is measured for this place already
  fitted = now;
  const tw = TW = Math.floor(Math.max(120, Math.min(st.width, st.height * 0.86, cap)));
  const th = Math.floor(Math.max(tw / 0.86, Math.min(st.height, tw / 0.6)));
  root.style.setProperty('--tw', tw + 'px');
  root.style.setProperty('--th', th + 'px');
  $('ticket').classList.toggle('tight', th < tw / 0.8);   // little height to spare: the parts sit closer
  fitSpots();
  sizeFoil();
}
// an amount wider than its spot (fonts differ between devices) gets smaller type, and so do all the others
// of its kind on the ticket: every amount on a ticket is one size, and so is every big number
function fitSpots() {
  for (const sel of ['.z .v', '.z .big']) {
    const els = [...$('play').querySelectorAll(sel)];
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
  // beside a card every amount takes the room of the longest, so the cards stand straight under each other
  const side = [...$('play').querySelectorAll('.hand .v')]; side.forEach(v => { v.style.minWidth = ''; });
  const most = Math.max(0, ...side.map(v => v.offsetWidth));
  side.forEach(v => { v.style.minWidth = most + 'px'; });
}
const dpr = () => Math.min(2, window.devicePixelRatio || 1);

// ---------- the foil ----------
// The sheet is a canvas over the print. What is scratched is kept twice: as strokes on the ticket (S.tk.st), to draw them again after a
// reload or on another screen shape, and as a grid of small cells (G), to know what is bare without reading the picture back.
let G = null, rowsAt = [0, 1], shreds = [], line = null, toolKey = '';
const TAU = Math.PI * 2, CARD_TILT = Math.PI / 4;
const foilName = () => (shown() ? S.tk.foil : S.foil);
const brushW = () => TW * dpr() * (S.brush === 'wide' ? 0.184 : 0.075);   // the card is held at a slant: straight across it clears 0.13
function sizeFoil() {
  if (!cv) return;
  endLine(); down = null;                               // a stroke under way ends here: its points belong to the old size
  // layout sizes, not getBoundingClientRect: the ticket may be on its way (scaled), and the foil must match it at rest
  const play = $('play'), k = dpr(), w = Math.max(1, Math.round(play.clientWidth * k)), h = Math.max(1, Math.round(play.clientHeight * k));
  rects = [...play.querySelectorAll('.z')].map(el => ({ x: el.offsetLeft * k, y: el.offsetTop * k, w: el.offsetWidth * k, h: el.offsetHeight * k }));
  // an open spot is torn a little outside its own box, into the gap to the next row, so its edge never cuts a picture or an amount
  for (const q of rects) {
    let up = q.y, dn = h - q.y - q.h;
    for (const o of rects) if (o.x < q.x + q.w && o.x + o.w > q.x) { if (o.y + o.h <= q.y + 1) up = Math.min(up, (q.y - o.y - o.h) / 2); else if (o.y >= q.y + q.h - 1) dn = Math.min(dn, (o.y - q.y - q.h) / 2); }
    const most = q.h * .22; q.up = Math.max(0, Math.min(up, most)); q.dn = Math.max(0, Math.min(dn, most));
  }
  for (const c of [cv, sx.canvas, $('flk')]) { c.width = w; c.height = h; }
  // rows of spots, top to bottom: a stroke is kept by the row it is in, so it finds its spot on any screen shape
  const rows = [];
  for (const q of rects) { const r = rows[rows.length - 1]; if (r && Math.abs(r[0] + r[1] - 2 * q.y - q.h) < q.h) { r[0] = Math.min(r[0], q.y); r[1] = Math.max(r[1], q.y + q.h); } else rows.push([q.y, q.y + q.h]); }
  rowsAt = [0, ...rows.flat(), h]; for (let i = 1; i < rowsAt.length; i++) rowsAt[i] = Math.max(rowsAt[i], rowsAt[i - 1] + 0.5);
  paintFoil();
}
const toRow = y => { let i = 0; while (i < rowsAt.length - 2 && y > rowsAt[i + 1]) i++; return i + Math.max(0, Math.min(1, (y - rowsAt[i]) / (rowsAt[i + 1] - rowsAt[i]))); };
const fromRow = v => { const i = Math.min(rowsAt.length - 2, Math.floor(v)); return rowsAt[i] + (v - i) * (rowsAt[i + 1] - rowsAt[i]); };
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const foilColours = el => { const cs = getComputedStyle(el); return [1, 2, 3, 4].map(n => cs.getPropertyValue('--fo' + n).trim()); };
// one sheet of plain foil: no lines between the spots and no words on it
function paintSheet(g, W, H, tw, k, col) {
  const f = g.createLinearGradient(0, 0, W, H);
  f.addColorStop(0, col[0]); f.addColorStop(0.3, col[1]); f.addColorStop(0.5, col[2]); f.addColorStop(0.75, col[1]); f.addColorStop(1, col[3]);
  g.save();
  g.fillStyle = f; rr(g, 0, 0, W, H, tw * 0.03); g.fill(); g.clip();
  // brushed bands, then a bright sheen across: it reads as metal, not grey paper
  const band = g.createLinearGradient(0, 0, 0, H);
  for (let i = 0; i <= 12; i++) band.addColorStop(i / 12, i & 1 ? '#00000014' : '#ffffff10');
  g.fillStyle = band; g.fillRect(0, 0, W, H);
  for (const [at, a] of [[0.2, 0.55], [0.28, 0.25], [0.62, 0.4], [0.7, 0.18]]) {
    const sh = g.createLinearGradient(0, 0, W, H);
    sh.addColorStop(Math.max(0, at - 0.08), '#ffffff00'); sh.addColorStop(at, `rgba(255,255,255,${a})`); sh.addColorStop(Math.min(1, at + 0.08), '#ffffff00');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
  }
  // grain
  for (let n = 0; n < W * H / (70 * k * k); n++) {
    g.fillStyle = Math.random() < 0.5 ? '#ffffff44' : '#00000020';
    g.fillRect(Math.random() * W, Math.random() * H, k, k);
  }
  // a printed pattern, tilted, across the sheet
  const step = tw * 0.12;
  g.fillStyle = '#00000016'; g.font = `400 ${Math.round(tw * 0.05)}px Bungee, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.translate(W / 2, H / 2); g.rotate(-0.35);
  for (let y = -H; y < H; y += step) for (let x = -W; x < W; x += step * 1.6) { const odd = Math.round(y / step) & 1; g.fillText(odd ? '\u2605' : '\u25C6', x + (odd ? step * 0.8 : 0), y); }
  g.restore();
}
let measuring = false;                                   // (warm, below: a ticket laid out but not shown gets no foil)
// the last sheet is kept: the next ticket of the same foil and width starts with a copy (a lower scratch area takes the top part)
let sheet = null, sheetKey = '';
function makeSheet(foil, W, H) {
  const k = dpr(), key = [foil, W, k].join();
  if (key === sheetKey && sheet.height >= H && sheet.height <= H * 1.3) return;
  sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H;
  paintSheet(sheet.getContext('2d'), W, H, TW * k, k, foilColours($('ticket'))); sheetKey = key;
}
function paintFoil() {
  const tk = shown(), k = dpr(), tw = TW * k, W = cv.width, H = cv.height, foil = foilName();
  $('ticket').dataset.foil = foil;
  cx.clearRect(0, 0, W, H); sx.clearRect(0, 0, W, H);
  // the spots stay hidden until foil covers them, so a new ticket never flashes its symbols
  $('play').classList.remove('wait');
  const c = tw / 80, nx = Math.ceil(W / c), ny = Math.ceil(H / c);
  G = { c, nx, ny, gone: new Uint8Array(nx * ny), zone: new Int8Array(nx * ny).fill(-1), all: rects.map(() => 0), bare: rects.map(() => 0) };
  if (tk && tk.paid) return;
  // a spot is counted by its middle: the outer tenth on each side is left out
  rects.forEach((q, i) => {
    for (let y = Math.floor((q.y + q.h * .1) / c); y <= (q.y + q.h * .9) / c && y < ny; y++) for (let x = Math.floor((q.x + q.w * .1) / c); x <= (q.x + q.w * .9) / c && x < nx; x++) { G.zone[y * nx + x] = i; G.all[i]++; }
  });
  if (measuring) return;
  makeSheet(foil, W, H);
  cx.drawImage(sheet, 0, 0);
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
    return;
  }
  // what was scratched before: the same strokes again, and the spots already open
  for (const [tool, ...p] of tk.st) {
    const card = tool === 1, w = tw * (card ? 0.184 : 0.075);
    let a = null;
    for (let i = 0; i + 1 < p.length; i += 2) { const b = { x: p[i] / 1000 * W, y: fromRow(p[i + 1] / 1000) }; a = a || b; bare(a, b, w, card); scrape(cx, a, b, w, card, k); a = b; }
  }
  tk.open.forEach((o, i) => { if (o) clearSpot(i); });
  shade(0, 0, W, H);
}
// the foil's shadow on the paper: its own shape, a little down and to the right, drawn under it. Only the part that changed is drawn
let box = null;
const touch = (x0, y0, x1, y1) => { if (!box) { box = [x0, y0, x1, y1]; requestAnimationFrame(shadeBox); } else { box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], y0); box[2] = Math.max(box[2], x1); box[3] = Math.max(box[3], y1); } };
function shadeBox() { const b = box; box = null; if (b && sx) shade(...b); }
function shade(x0, y0, x1, y1) {
  const k = dpr(), dx = Math.round(1.2 * k), dy = Math.round(2 * k);
  const x = Math.max(0, Math.floor(x0)), y = Math.max(0, Math.floor(y0)), w = Math.min(cv.width, Math.ceil(x1) + 3 * k) - x, h = Math.min(cv.height, Math.ceil(y1) + 3 * k) - y;
  if (w <= 0 || h <= 0) return;
  sx.save(); sx.beginPath(); sx.rect(x, y, w, h); sx.clip();
  sx.clearRect(x, y, w, h); sx.drawImage(cv, x - dx, y - dy, w, h, x, y, w, h);
  sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#000'; sx.fillRect(x, y, w, h);
  sx.restore();
}
// torn outlines, one unit across, made once: round ones for the coin's edge, long ones for the card's
const torn = (n, across, jag) => Array.from({ length: 6 }, (_, s) => {
  const r = E.rng32(s * 7 + 3), p = new Path2D();
  for (let i = 0; i < n; i++) {
    const a = (i + (r() - .5) * .7) / n * TAU, q = .5 * (1 - jag / 2 + r() * jag), x = Math.cos(a), y = Math.sin(a), m = across < 1 ? 1 / Math.max(Math.abs(x), Math.abs(y)) : 1;
    p[i ? 'lineTo' : 'moveTo'](x * q * m, y * q * m * across);
  }
  p.closePath(); return p;
});
const BITES = torn(15, 1, .34), COMBS = torn(22, .2, .16);
// one stroke of the coin or the card on a sheet: a thin light rim where the foil lifts, then the foil comes off
function scrape(g, a, b, w, card, k) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / (w * .26))), at = [];
  for (let i = 1; i <= n; i++) {
    const f = i / n, r = card ? CARD_TILT + (Math.random() < .5 ? Math.PI : 0) : Math.random() * TAU, c = Math.cos(r) * w, s = Math.sin(r) * w;
    at.push([(card ? COMBS : BITES)[Math.random() * 6 | 0], c, s, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f]);
  }
  g.save();
  g.globalCompositeOperation = 'source-atop'; g.strokeStyle = '#ffffffc0'; g.lineWidth = 3.2 * k / w;
  for (const [p, c, s, x, y] of at) { g.setTransform(c, s, -s, c, x, y); g.stroke(p); }
  g.globalCompositeOperation = 'destination-out';
  for (const [p, c, s, x, y] of at) { g.setTransform(c, s, -s, c, x, y); g.fill(p); }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.beginPath();
  if (card) { const u = w * .47 * Math.SQRT1_2; g.moveTo(a.x - u, a.y - u); g.lineTo(a.x + u, a.y + u); g.lineTo(b.x + u, b.y + u); g.lineTo(b.x - u, b.y - u); g.fill(); }
  else { g.lineCap = 'round'; g.lineWidth = w * .84; g.moveTo(a.x, a.y); g.lineTo(b.x + .01, b.y); g.stroke(); }
  g.restore();
}
// the cells a stroke lays bare; returns how many were still covered
const REACH = new Map();
function reach(w, card, c) {
  const key = w + ',' + card + ',' + c; let o = REACH.get(key);
  if (!o) {
    o = []; const R = Math.ceil(w / 2 / c);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = Math.abs(x + y) * c * Math.SQRT1_2, v = Math.abs(y - x) * c * Math.SQRT1_2; if (card ? u <= w * .48 && v <= Math.max(w * .09, c * .71) : Math.hypot(x, y) * c <= w * .46) o.push([x, y]); }
    if (REACH.size > 8) REACH.clear();
    REACH.set(key, o);
  }
  return o;
}
function bareCell(x, y) {
  if (x < 0 || y < 0 || x >= G.nx || y >= G.ny) return 0;
  const i = y * G.nx + x; if (G.gone[i]) return 0;
  G.gone[i] = 1; const z = G.zone[i]; if (z >= 0) G.bare[z]++;
  return 1;
}
function bare(a, b, w, card) {
  const c = G.c, o = reach(w, card, c), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / c));
  let fresh = 0, lx = NaN, ly = NaN;
  for (let i = 0; i <= n; i++) {
    const x = Math.floor((a.x + (b.x - a.x) * i / n) / c), y = Math.floor((a.y + (b.y - a.y) * i / n) / c);
    if (x === lx && y === ly) continue;
    lx = x; ly = y;
    for (const [dx, dy] of o) fresh += bareCell(x + dx, y + dy);
  }
  return fresh;
}
// the uneven outline of an open spot, the same each time it is drawn
function spotPath(i) {
  const q = rects[i], r = E.rng32((S.tk.seed ^ (i + 1) * 2654435761) >>> 0), p = new Path2D(), nx = 9, ny = 6, j = q.w * .04, pts = [];
  const out = (n, d) => d * (n && n < nx - 1 ? .45 + r() * .55 : r() * .3), inn = () => r() * j;      // less at the corners: they are torn round
  for (let n = 0; n < nx; n++) pts.push([q.x + q.w * (n + .3 + r() * .4) / nx, q.y - out(n, q.up)]);
  for (let n = 0; n < ny; n++) pts.push([q.x + q.w - inn(), q.y + q.h * (n + .3 + r() * .4) / ny]);
  for (let n = nx; n--;) pts.push([q.x + q.w * (n + .3 + r() * .4) / nx, q.y + q.h + out(n, q.dn)]);
  for (let n = ny; n--;) pts.push([q.x + inn(), q.y + q.h * (n + .3 + r() * .4) / ny]);
  pts.forEach((m, n) => p[n ? 'lineTo' : 'moveTo'](...m)); p.closePath();
  return p;
}
function clearSpot(i) {
  const q = rects[i], p = spotPath(i), k = dpr(), c = G.c;
  cx.save();
  cx.globalCompositeOperation = 'source-atop'; cx.strokeStyle = '#ffffffc0'; cx.lineWidth = 3 * k; cx.lineJoin = 'round'; cx.stroke(p);
  cx.globalCompositeOperation = 'destination-out'; cx.fill(p);
  cx.restore();
  for (let y = Math.floor(q.y / c); y < (q.y + q.h) / c; y++) for (let x = Math.floor(q.x / c); x < (q.x + q.w) / c; x++) bareCell(x, y);
}
const CRUMBLE = 300;
// foil crumbles away piece by piece from the edges of what is bare: the last bits of an open spot, or (i = -1) all that is left of the sheet
function crumble(i, ms = CRUMBLE) {
  const all = i < 0, q = all ? { x: 0, y: 0, w: cv.width, h: cv.height } : { x: rects[i].x, y: rects[i].y - rects[i].up, w: rects[i].w, h: rects[i].h + rects[i].up + rects[i].dn }, c = G.c, g = G, my = cv, s = c * 2.6;
  const x0 = Math.max(0, Math.floor(q.x / c)), x1 = Math.min(g.nx - 1, Math.floor((q.x + q.w) / c)), y0 = Math.max(0, Math.floor(q.y / c)), y1 = Math.min(g.ny - 1, Math.floor((q.y + q.h) / c));
  const W = x1 - x0 + 1, dist = new Int16Array(W * (y1 - y0 + 1)).fill(-1), todo = [], left = [], t0 = performance.now(), edge = all ? null : spotPath(i);
  const end = () => { if (all) { cx.clearRect(0, 0, cv.width, cv.height); sx.clearRect(0, 0, cv.width, cv.height); } else { clearSpot(i); touch(q.x, q.y, q.x + q.w, q.y + q.h); } };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.gone[y * g.nx + x]) { dist[(y - y0) * W + x - x0] = 0; todo.push(x, y); }
  for (let n = 0; n < todo.length; n += 2) {
    const x = todo[n], y = todo[n + 1], d = dist[(y - y0) * W + x - x0];
    if (d) left.push([x, y, d + Math.random() * (all ? 5 : 1.5)]);
    for (const [u, v] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (u >= x0 && u <= x1 && v >= y0 && v <= y1 && dist[(v - y0) * W + u - x0] < 0) { dist[(v - y0) * W + u - x0] = d + 1; todo.push(u, v); }
  }
  if (!left.length) { end(); return; }
  left.sort((a, b) => a[2] - b[2]);
  const far = left[left.length - 1][2];
  let n = 0;
  const step = now => {
    if (my !== cv || g !== G) return;                   // another ticket or another size: it is drawn open there
    const f = Math.min(1, Math.max(0, now - t0) / ms);
    cx.save(); if (edge) cx.clip(edge);
    cx.globalCompositeOperation = 'destination-out';
    for (; n < left.length && left[n][2] <= f * far; n++) {
      const [x, y] = left[n], px = (x + .5) * c, py = (y + .5) * c;
      cx.setTransform(s, 0, 0, s, px, py); cx.fill(BITES[n % 6]);
      if (n % (all ? 110 : 26) === 5) shred(px, py, 0, 20);
    }
    cx.restore();
    shade(q.x - s, q.y - s, q.x + q.w + s, q.y + q.h + s);      // in this same frame: a shadow one frame late shows as dark spots
    if (f === 1) end(); else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- shreds ----------
// Thin curls of foil: pushed off by the tool, they slide down the ticket, lie at the bottom of the foil, and are blown away when the
// ticket is done. Drawn on their own canvas, and only while one moves.
const CURLS = new Map();
function curl(foil, n, K) {
  const key = foil + n + K; let o = CURLS.get(key);
  if (!o) {
    const col = foilColours($('ticket')), l = [3.4, 4.6, 5.6, 2.4][n], u = l + 5;
    o = document.createElement('canvas'); o.width = o.height = Math.ceil(2 * u * K);
    const g = o.getContext('2d'); g.scale(K, K); g.translate(u, u); g.lineCap = 'round';
    const bow = [1.4, 2.4, 1.6, .8][n], path = (dy, c, w) => { g.beginPath(); g.moveTo(-l, dy); g.quadraticCurveTo(-l * .1, -bow * 2 + dy, l, dy + (n & 1)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    path(1.6, '#0005', 3); path(.6, col[3], 3.2); path(0, col[1], 2.8); path(-.5, col[0], 1.2);
    CURLS.set(key, o);
  }
  return o;
}
let curlRun = false, curlT = 0, owed = 0;
function shred(x, y, dx, dy) {                           // canvas pixels, and the push in css pixels a second
  if (calmly() || shreds.length > 110) return;
  const k = dpr();
  shreds.push({ x: x / k, y: y / k, vx: dx + (Math.random() - .5) * 70, vy: dy - Math.random() * 40, a: Math.random() * TAU, va: (Math.random() - .5) * 14, n: Math.random() * 4 | 0, lie: false });
  if (!curlRun) { curlRun = true; curlT = 0; requestAnimationFrame(drawShreds); }
}
function drawShreds(now) {
  const c = $('flk'), K = dpr(), w = c.width / K, h = c.height / K, g = c.getContext('2d'), dt = Math.min(.05, curlT ? (now - curlT) / 1000 : .016), foil = foilName();
  curlT = now; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
  let move = false;
  const heap = drawShreds.heap; heap.fill(0);
  for (const s of shreds) if (s.lie) heap[Math.max(0, Math.min(23, s.x / w * 24 | 0))]++;
  shreds = shreds.filter(s => s.y < h + 14 && s.x > -14 && s.x < w + 14);
  for (const s of shreds) {
    if (!s.lie) {
      move = true;
      s.vy = Math.min(s.off ? 900 : 420, s.vy + 900 * dt); s.vx *= 1 - 1.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.a += s.va * dt;
      if (!s.off) {
        s.x = Math.max(4, Math.min(w - 4, s.x));
        const at = Math.min(23, s.x / w * 24 | 0), floor = h - 2.5 - Math.min(3, heap[at]) * 1.6;
        if (s.y >= floor) { if (heap[at] > 5) s.off = true; else { s.y = floor; s.lie = true; s.a = Math.round(s.a / Math.PI) * Math.PI + (Math.random() - .5) * .5; heap[at]++; } }
      }
    }
    const o = curl(foil, s.n, K), co = Math.cos(s.a), si = Math.sin(s.a);
    g.setTransform(co, si, -si, co, s.x * K, s.y * K); g.drawImage(o, -o.width / 2, -o.height / 2);
  }
  if (move) requestAnimationFrame(drawShreds); else curlRun = false;
}
drawShreds.heap = new Uint8Array(24);
function blowShreds() {
  for (const s of shreds) { s.lie = false; s.off = true; s.vx = (s.x > (cv.width / dpr()) / 2 ? 1 : -1) * (200 + Math.random() * 420); s.vy = -60 - Math.random() * 160; s.va = (Math.random() - .5) * 20; }
  if (shreds.length && !curlRun) { curlRun = true; curlT = 0; requestAnimationFrame(drawShreds); }
}

// ---------- coins and tools, drawn ----------
// one coin for everything: under your finger, in the Menu, from a win to your credit and in the rain of a big one
function coinFace(g, r) {
  const gr = g.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); gr.addColorStop(0, '#fff6b8'); gr.addColorStop(.5, '#ffc21a'); gr.addColorStop(1, '#a85a00');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.strokeStyle = '#7a3f00'; g.lineWidth = r * .09; g.beginPath(); g.arc(0, 0, r * .955, 0, TAU); g.stroke();
  g.strokeStyle = '#ffe58a'; g.lineWidth = r * .07; g.beginPath(); g.arc(0, 0, r * .76, 0, TAU); g.stroke();
  const star = (dy, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - TAU / 4, q = r * (i & 1 ? .27 : .6); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q + dy); } g.closePath(); g.fill(); };
  star(r * .05, '#fff1b0'); star(-r * .02, '#9a5a05');
}
// the coin turned by `a` about its upright axis: a face as narrow as it looks, and its edge beside it
function coinTurned(g, r, a) {
  const f = Math.max(.05, Math.abs(Math.cos(a))), e = r * .15 * Math.sin(a) * Math.sign(Math.cos(a) || 1);
  g.fillStyle = '#8a4b00'; g.beginPath(); g.ellipse(e, 0, r * f, r, 0, 0, TAU); g.fill(); g.fillRect(Math.min(e, -e), -r, Math.abs(2 * e), 2 * r);
  g.save(); g.translate(-e, 0); g.scale(f, 1); coinFace(g, r); g.restore();
}
// the tool in a square of s pixels. The point that touches the foil is at (.24, .66) for the coin, (.42, .62) for the card (TIP)
const TIP = { coin: [.24, .66], wide: [.42, .62] };
function drawTool(g, tool, s) {
  g.save(); g.shadowColor = '#0008'; g.shadowBlur = s * .05; g.shadowOffsetY = s * .04;
  if (tool === 'coin') {
    const R = s * .36, q = .5;
    g.translate(s * .54, s * .46); g.rotate(-.6);
    g.fillStyle = '#8a4b00'; g.beginPath(); g.ellipse(0, R * .16, R, R * q, 0, 0, TAU); g.fill(); g.shadowColor = 'transparent';
    g.fillRect(-R, 0, 2 * R, R * .16); g.scale(1, q); coinFace(g, R);
  } else {
    // a plastic card held on its short edge, leaning away to the upper right
    const L = s * .6, u = L / 2 * Math.SQRT1_2;
    g.translate(s * .42, s * .62); g.transform(1, 1, .62, -.62, 0, 0);   // x runs along the edge on the foil, y up the card
    const gr = g.createLinearGradient(-u, 0, u, u * 2.2); gr.addColorStop(0, '#5a7bff'); gr.addColorStop(1, '#7a2fd0');
    g.fillStyle = gr; g.beginPath(); g.roundRect(-u, 0, 2 * u, u * 2.1, u * .22); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = '#ffffff66'; g.fillRect(-u, 0, 2 * u, u * .13);
    g.fillStyle = '#1b1530'; g.fillRect(-u, u * 1.5, 2 * u, u * .34);
    g.fillStyle = '#ffd24a'; g.beginPath(); g.roundRect(-u * .66, u * .62, u * .5, u * .5, u * .1); g.fill();
  }
  g.restore();
}
// the tool under your finger: its edge is where you rub, the rest leans away up and to the right, so the spot stays in view
function showTool(p) {
  const el = $('coin'), k = dpr();
  if (!p) { el.classList.remove('on'); return; }
  const s = Math.round(TW * (S.brush === 'wide' ? .27 : .13)), key = S.brush + s + k;
  if (key !== toolKey) { toolKey = key; el.width = el.height = s * k; el.style.width = el.style.height = s + 'px'; drawTool(el.getContext('2d'), S.brush, s * k); }
  const [tx, ty] = TIP[S.brush], pl = $('play');         // on the ticket, not in the play area: there its edge would cut the tool
  el.style.transform = `translate(${(pl.offsetLeft + p.x / k - tx * s).toFixed(1)}px,${(pl.offsetTop + p.y / k - ty * s).toFixed(1)}px)`;
  el.classList.add('on');
}

// ---------- scratching ----------
let down = null, unsaved = false;
const keep = () => { if (unsaved) { unsaved = false; endLine(); save(); } };
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
function pt(e, r = cv.getBoundingClientRect()) { return { x: (e.clientX - r.left) * cv.width / (r.width || 1), y: (e.clientY - r.top) * cv.height / (r.height || 1), t: e.timeStamp || performance.now() }; }
// a stroke is kept as points a third of the tool apart, and only where it took foil off: rubbing bare paper adds nothing
const put = p => line.push(Math.round(p.x / cv.width * 1000), Math.round(toRow(p.y) * 1000));
function endLine() { if (line && line.end) put(line.end); if (line) delete line.end; line = null; }
function record(a, b, w, fresh) {
  if (!fresh) { endLine(); return; }
  const st = S.tk.st;
  if (!line) { if (st.length > 1500) return; line = [S.brush === 'wide' ? 1 : 0]; st.push(line); put(a); line.last = a; }
  if (Math.hypot(b.x - line.last.x, b.y - line.last.y) >= w * .3) { put(b); line.last = b; line.end = null; } else line.end = b;
  unsaved = true;
}
function rub(a, b) {
  const w = brushW(), card = S.brush === 'wide', fresh = bare(a, b, w, card), m = w * .65;
  scrape(cx, a, b, w, card, dpr());
  touch(Math.min(a.x, b.x) - m, Math.min(a.y, b.y) - m, Math.max(a.x, b.x) + m, Math.max(a.y, b.y) + m);
  record(a, b, w, fresh);
  // the foil that came off is pushed ahead of the tool
  owed += fresh;
  for (const d = Math.hypot(b.x - a.x, b.y - a.y) || 1; owed > 60; owed -= 60) shred(b.x, b.y, (b.x - a.x) / d * 90, (b.y - a.y) / d * 60);
}
function wireFoil() {
  const my = cv;
  let hand = null;                                      // the finger that scratches: a second one on the glass is left out, or a line runs between the two
  my.addEventListener('pointerdown', e => {
    if (e.button > 0 || (down && hand !== e.pointerId)) return;
    if (!inPlay() || busy) { if (!inPlay() && !busy) setMsg(S.credit >= T().price ? `Press Buy to get a ${T().name} ticket for ${fmt(T().price)}` : notEnough(), ''); return; }
    e.preventDefault(); still();                        // a finger on a ticket still on its way: it is there at once
    try { my.setPointerCapture(e.pointerId); } catch {}
    hand = e.pointerId; down = pt(e); rub(down, down); showTool(down); check();
  });
  my.addEventListener('pointermove', e => {
    if (!down || hand !== e.pointerId || my !== cv || !inPlay()) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [], r = cv.getBoundingClientRect();
    for (const ev of evs.length ? evs : [e]) { const p = pt(ev, r); rub(down, p); scratchSound(Math.hypot(p.x - down.x, p.y - down.y) / Math.max(4, p.t - down.t)); down = p; }
    showTool(down);
    check();
  });
  const up = e => { if (!down || hand !== e.pointerId || my !== cv) return; down = null; showTool(null); scratchQuiet(); keep(); };
  my.addEventListener('pointerup', up); my.addEventListener('pointercancel', up); my.addEventListener('lostpointercapture', up);
}
// a spot counts as uncovered once most of its foil is gone; its last bits then crumble away
function check() {
  const tk = shown();
  if (!tk || tk.paid) return;
  let opened = 0;
  G.bare.forEach((n, i) => { if (!tk.open[i] && n >= G.all[i] * .55) { openZone(i); opened++; } });
  if (opened) { spotSound(.35); if (tk.open.every(Boolean)) finish(); else { unsaved = true; message(); note = ''; noteTone = ''; } }
}
function openZone(i) {
  S.tk.open[i] = true;
  const z = $('play').querySelector(`.z[data-i="${i}"]`);
  z.removeAttribute('aria-hidden'); z.classList.add('open');
  if (calmly()) { clearSpot(i); touch(0, 0, cv.width, cv.height); } else { crumble(i); stir(z); }
}
// Reveal all: the tool zig-zags over a spot, scratching for real (same strokes, sound and shreds as your finger)
function autoScratch(q, dur) {
  const w = brushW() * (S.brush === 'wide' ? .7 : 1), rows = Math.max(2, Math.ceil(q.h / (w * 0.7))), pts = [];
  for (let r = 0; r <= rows; r++) pts.push({ x: q.x + q.w * (r & 1 ? 0.9 : 0.1), y: q.y + q.h * (0.08 + 0.84 * r / rows) });
  const seg = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)), total = seg.reduce((a, b) => a + b, 0);
  const at = d => { let i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const f = Math.min(1, d / seg[i]); return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f }; };
  return new Promise(res => {
    const t0 = performance.now(); let prev = pts[0];
    const step = now => {
      const f = Math.min(1, Math.max(0, now - t0) / dur), cur = at(total * f);
      rub(prev, cur); prev = cur; scratchSound(14); showTool(cur);
      if (f < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
async function revealAll() {
  if (!inPlay() || busy) return;
  busy = true; note = 'Uncovering\u2026'; down = null; endLine(); render();
  const left = S.tk.open.map((o, i) => o ? -1 : i).filter(i => i >= 0);
  if (calmly()) left.forEach(i => openZone(i));
  else {
    await arrived;                                      // a ticket still on its way is scratched once it lies still
    // spot by spot in reading order, about a second for the whole ticket
    const per = Math.max(70, Math.min(170, 1000 / left.length));
    // each spot is kept as it uncovers, so a reload part-way keeps what Reveal all already showed
    for (const i of left) { await autoScratch(rects[i], per); endLine(); openZone(i); save(); spotSound(.18); }
    showTool(null);
    scratchQuiet();
  }
  busy = false;
  finish();
}
// what is left of the foil crumbles too, and the shreds are blown off the ticket
const DROP = 420;
function dropFoil() {
  if (calmly()) { cx.clearRect(0, 0, cv.width, cv.height); sx.clearRect(0, 0, cv.width, cv.height); return; }
  crumble(-1, DROP);
  setTimeout(blowShreds, DROP - 160);
}

// ---------- pictures: each moves once as it is uncovered; later one at a time, now and then ----------
function stir(z) { z.classList.add('mv'); setTimeout(() => z.classList.remove('mv'), 2700); }
function life() {
  setTimeout(() => {
    const tk = shown();
    if (tk && !busy && !down && !calmly() && !document.hidden && !isHome() && !$('menu').open && cel.hidden) {
      // on a paid ticket only the winners keep a little life
      const zs = $('play').querySelectorAll(tk.paid ? '.z.hit:not(.pulse)' : '.z.open:not(.mv)');
      if (zs.length) stir(zs[Math.random() * zs.length | 0]);
    }
    life();
  }, 3600 + Math.random() * 2000);
}

// ---------- the end of a ticket ----------
// what wins together lights up together: a row, a number with its winning number, a card with the dealer's, the keys with the vault
function winGroups(tk) {
  const { hits } = E.score(tk), z = tk.zones, by = new Map(), add = (k, i) => by.set(k, [...(by.get(k) || []), i]);
  for (const i of hits) {
    const c = z[i];
    if (tk.theme === 'lantern') { if (i < 12) add(i >> 2, i); else if (c.x > 1) add('x', i); }   // times 1 adds nothing: it stays plain
    else if (tk.theme === 'comet' && c.k === 'win') add(hits.find(j => z[j].k === 'mine' && !z[j].star && z[j].n === c.n), i);
    else if (tk.theme === 'duel' && i === 0) add(hits.find(j => z[j].k === 'hand'), i);
    else if (tk.theme === 'vault' && (i === 0 || c.s === 'key')) add('keys', i);
    else add(i, i);
  }
  return [...by.values()];
}
const spot = i => $('play').querySelector(`.z[data-i="${i}"]`);
function lightAll() {
  const tk = shown(), hits = winGroups(tk).flat();
  tk.zones.forEach((c, i) => { spot(i).classList.toggle('hit', hits.includes(i)); spot(i).classList.toggle('miss', hits.length > 0 && !hits.includes(i) && c.k !== 'mult'); });
  $('play').classList.toggle('lost', !hits.length);
}
// a win being shown: the credit on screen waits for the coins. The money itself is saved before any of it starts
let shownCredit = null, lastWin, showing = [];
const later = (ms, f) => showing.push(setTimeout(f, ms));
function settle() {                                      // whatever is still being shown is over: everything lit, the credit right
  if (!showing.length && shownCredit == null) return;
  showing.forEach(clearTimeout); showing = []; shownCredit = null; lastWin = undefined; coinRun = 0; $('fx').querySelector('canvas')?.remove();
  if (shown()?.paid) lightAll();
  $('vCredit').textContent = fmt(S.credit);
}
// a big win's name, colour, lettering and glow, by how many times its price the ticket paid
const tierOf = x => (x >= 50 ? ['Epic win!', '#ff5ad1', 'linear-gradient(#fff0fb,#ff9ae6 45%,#ff3fb8 80%,#8a0f62)', 'drop-shadow(0 4px 0 #4a0634) drop-shadow(0 0 24px #ff5ad1aa)']
  : x >= 25 ? ['Mega win!', '#5ad1ff', 'linear-gradient(#f0fbff,#9ae6ff 45%,#2fb4ff 80%,#0b4f8a)', 'drop-shadow(0 4px 0 #062a4a) drop-shadow(0 0 24px #5ad1ffaa)'] : ['Big win!', '#ffc83a']);
// the whole ticket is uncovered: pay what it shows
function finish() {
  const tk = S.tk;
  if (!tk || tk.paid) return;
  const win = E.score(tk).win, t = E.T[tk.theme], calm = calmly(), big = win >= t.price * 20;   // read from the face; the engine tests check it always equals tk.prize
  if (win) play(big ? 'big' : 'win', big ? .9 : .28);    // at once, before anything else: what is seen takes its time, the sound does not
  endLine(); down = null; showTool(null); scratchQuiet();
  tk.paid = true; tk.st = []; unsaved = false;
  const before = S.last;
  S.credit += win; if (win) S.last = win;
  const st = S.stats[tk.theme]; st.won += win; st.best = Math.max(st.best, win);
  save();
  $('play').classList.remove('live');
  const unkept = saveFailed ? ' (not saved on this device)' : '';
  const say = () => {
    if (win > 0) { note = `${big ? 'Big win! ' : 'Winner! '}This ticket pays ${fmt(win)}` + unkept; noteTone = big ? 'gold' : 'win'; }
    else { note = 'No prize on this ticket' + (S.credit < 100 ? ': out of credit, reset it for free below' : '') + unkept; noteTone = 'lose'; }
    lastWin = undefined; render();
  };
  const reward = () => {
    if (!big) { if (!calm) { payCoins(win); return; } bumpEl($('vCredit')); return; }
    // a big ticket gets the whole screen, like the slot's big wins: Big, Mega or Epic by how many times its price it paid
    const x = win / t.price, tier = tierOf(x);
    celebrate({ title: tier[0], rc: tier[1], grad: tier[2], shadow: tier[3], line: `${t.name} \u00b7 ${Math.floor(x)}\u00d7 the ticket`, amount: win,
      coins: x >= 50 ? 100 : x >= 25 ? 75 : 50, ms: Math.min(4200, 1600 + x * 20), sub: ['added to your credit', `ticket ${fmt(t.price)}`] });
  };
  if (calm) { dropFoil(); lightAll(); say(); if (win) reward(); return; }
  // first the whole ticket is bare; then the winners light up one after another; then it is said; and only then the coins come
  lastWin = before; if (win) shownCredit = S.credit - win;
  busy = big; note = 'All spots uncovered'; render();
  if (big) later(CRUMBLE / 2, () => celRays(tierOf(win / t.price)[1]));      // the win screen's rays are ready before it comes
  const gs = winGroups(tk), gap = Math.min(190, 700 / Math.max(1, gs.length)), bareAt = CRUMBLE + DROP + 40, lit = bareAt + gs.length * gap;
  later(CRUMBLE, dropFoil);
  if (!win) { later(bareAt, () => { showing = []; lightAll(); say(); glint(); }); return; }
  gs.forEach((g, n) => later(bareAt + n * gap, () => {
    if (!n) tk.zones.forEach((c, i) => spot(i).classList.toggle('miss', c.k !== 'mult' && !gs.flat().includes(i)));
    for (const i of g) { const z = spot(i); z.classList.remove('mv'); z.classList.add('hit', 'pulse'); setTimeout(() => z.classList.remove('pulse'), 1900); }
  }));
  later(lit + 100, () => { if (!big) say(); });
  later(lit + (big ? 380 : 340), () => {
    showing = [];
    // the words under the win screen come once it covers them: its first picture has enough to draw
    if (big) { shownCredit = null; busy = false; later(300, () => { showing = []; say(); }); }
    reward();
  });
}
// one soft glint over Buy after a ticket without a prize
function glint() { const b = $('buy'); b.classList.remove('glint'); void b.offsetWidth; b.classList.add('glint'); setTimeout(() => b.classList.remove('glint'), 1000); }
// the prize flies from the winning spots to your credit, which counts up as the coins land
let coinRun = 0;
function payCoins(win) {
  const run = ++payCoins.n; coinRun = run;
  const fx = $('fx'), c = document.createElement('canvas'), g = c.getContext('2d'), k = dpr(), to = $('vCredit').getBoundingClientRect(), tx = to.left + to.width / 2, ty = to.top + to.height / 2;
  fx.querySelector('canvas')?.remove(); c.width = innerWidth * k; c.height = innerHeight * k; fx.append(c);
  const from = [...$('play').querySelectorAll('.z.hit')].map(z => z.getBoundingClientRect()), n = Math.max(6, Math.min(14, from.length * 2)), r = Math.max(8, Math.min(12, TW * .024));
  const cs = Array.from({ length: n }, (_, i) => { const b = from[i % from.length], x = b.left + b.width / 2 + (Math.random() - .5) * 16, y = b.top + b.height / 2; return { x, y, mx: (x + tx) / 2 + (Math.random() - .5) * 90, my: Math.min(y, ty) - 30 - Math.random() * 50, d: i * 50, t: 560 + Math.random() * 120, a: Math.random() * TAU, in: false }; });
  const base = shownCredit ?? S.credit - win, t0 = performance.now(), v = $('vCredit');
  let landed = 0;
  const step = now => {
    if (coinRun !== run) { c.remove(); return; }
    g.clearRect(0, 0, c.width, c.height);
    for (const o of cs) {
      const f = (now - t0 - o.d) / o.t;
      if (f < 0 || o.in) continue;
      if (f >= 1) { o.in = true; landed++; shownCredit = base + Math.round(win * landed / n); v.textContent = fmt(shownCredit); continue; }
      const e = f * f * (3 - 2 * f), q = 1 - e, x = q * q * o.x + 2 * q * e * o.mx + e * e * tx, y = q * q * o.y + 2 * q * e * o.my + e * e * ty, s = coinPic(r, k, o.a + f * 9), d = s.d, z = Math.min(1, .5 + f * 4) * (1 - e * .25);
      g.setTransform(z, 0, 0, z, x * k, y * k); g.drawImage(s.o, s.x, 0, d, d, -d / 2, -d / 2, d, d);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (landed < n) requestAnimationFrame(step); else { coinRun = 0; shownCredit = null; c.remove(); v.textContent = fmt(S.credit); fitVal(v); bumpEl(v); }
  };
  requestAnimationFrame(step);
}
payCoins.n = 0;

// ---------- buying ----------
const notEnough = () => `Not enough credit: ${T().name} costs ${fmt(T().price)}, you have ${fmt(S.credit)}`;
function buy(feed = true) {
  if (busy || inPlay() || isHome()) return false;
  const t = T();
  if (S.credit < t.price) { setMsg(notEnough(), 'lose'); return false; }
  settle(); still();
  S.credit -= t.price;
  S.tk = E.buy(t.id, nextSeed ?? seed(), force); force = null; nextSeed = null;
  S.tk.foil = S.foil; S.tk.st = [];                     // the foil it is printed with, and the strokes on it
  const st = S.stats[t.id]; st.n++; st.spent += t.price;
  save();
  note = ''; play('chip', 0.7);
  const old = buildTicket(feed && !calmly());
  if (old) { feedIn(old); $('buy').disabled = true; requestAnimationFrame(render); }    // (the texts a frame later, as in goHome)
  else render();
  return true;
}
// ---------- home: the six tickets; tap one to open it ----------
const isHome = () => $('app').classList.contains('home');
// tapping a ticket buys it and opens it ready to scratch (buy = false only shows it: the Menu, and tests)
function openTicket(id, purchase = true) {
  if (!E.T[id] || busy || (inPlay() && id !== S.tk.theme)) return false;
  settle(); still();
  const card = document.querySelector(`.card[data-t="${id}"]`), home = $('home').getBoundingClientRect(), a = isHome() && !calmly() ? cardBox(card) : null;
  if (a) a.pad = getComputedStyle(card).padding;
  $('app').classList.remove('home');
  const buys = purchase && !inPlay() && S.credit >= E.T[id].price;
  setTheme(id, !buys);                                  // a ticket that is bought at once is built once, by buy()
  if (buys) buy(false); else { fit(); if (purchase && !inPlay()) buy(); render(); }
  if (a) { const b = ticketBox(); place($('home'), home, 1); $('home').style.display = 'block'; between(card, a, b, true, () => { $('home').style.cssText = ''; }); }
  play('tick', 0.3);
  return true;
}
function goHome() {
  if (isHome() || busy) return false;
  if (inPlay()) { setMsg('Scratch or reveal this ticket first', ''); return false; }
  settle(); still();
  const st = $('stage'), r = st.getBoundingClientRect(), b = ticketBox();
  $('app').classList.add('home');
  // measured in one go, before anything else changes
  const card = document.querySelector(`.card[data-t="${S.theme}"]`), a = cardBox(card); a.pad = getComputedStyle(card).padding; fitCards();
  if (calmly()) render();
  else {
    place(st, r, 2);
    between(card, a, b, false, () => { st.style.cssText = ''; });
    requestAnimationFrame(render);                      // the texts below follow a frame later: the first frame has enough to do
  }
  play('tick', 0.2);
  return true;
}
// every name on one line, all in the same size: the longest sets it
function fitCards() {
  const g = $('grid'), key = [g.offsetWidth, g.offsetHeight, fit.tz].join();
  if (!g.offsetWidth || g.fitKey === key) return;       // hidden behind a ticket, or measured at this size already: the size found before stays
  g.fitKey = key;
  const ns = [...document.querySelectorAll('.cn')];
  ns.forEach(n => n.parentElement.style.setProperty('--k', 1));
  let k = 1;
  for (const n of ns) if (n.scrollWidth > n.parentElement.clientWidth * 0.88) k = Math.min(k, n.parentElement.clientWidth * 0.88 / n.scrollWidth);
  ns.forEach(n => n.parentElement.style.setProperty('--k', k.toFixed(3)));
}
function setTheme(id, build = true) {
  if (!E.T[id] || busy || (inPlay() && id !== S.tk.theme)) return false;
  if (id === S.theme) return true;
  S.theme = id; save();
  const t = T();
  if (S.credit >= t.price) { note = `${t.name}: ${fmt(t.price)} a ticket, win up to ${fmt(t.top)}`; noteTone = ''; }
  if (build) { settle(); still(); buildTicket(); render(); }
  return true;
}
// ---------- tickets that move ----------
// A ticket is always solid paper: it leaves its place in the shop and grows, comes off the roll, or goes back to its place.
let still = () => {}, arrived = Promise.resolve();       // ends the move under way at once; and when it is over by itself
const place = (el, r, z) => { el.style.cssText = `display:grid;position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;z-index:${z};pointer-events:none`; };
function moves(list, ms, easing, done) {
  still();
  const as = list.map(([el, frames, how]) => el.animate(frames, { duration: ms, easing, fill: 'both', ...how }));
  let there; arrived = new Promise(r => { there = r; });
  const end = still = () => { if (still === end) still = () => {}; clearTimeout(t); as[0].onfinish = null; as.forEach(a => a.cancel()); done(); there(); };
  // over when the last frame was shown, not when the time is up: a slow first frame must not cut the move short
  as[0].onfinish = end; const t = setTimeout(end, ms + 2500);
}
const ticketBox = () => { const el = $('ticket'), st = $('stage').getBoundingClientRect(); return { left: st.left + el.offsetLeft, top: st.top + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }; };
// a ticket's place in the shop, without the few pixels it floats at this moment
const cardBox = card => { const r = card.getBoundingClientRect(), up = parseFloat((getComputedStyle(card).translate || '').split(' ')[1]) || 0; return { left: r.left, top: r.top - up, width: r.width, height: r.height }; };
const floating = el => el.getAnimations().find(a => a.animationName === 'cfloat');
// box a moved and scaled a share f of the way onto box b, turned about its upright axis
const onto = (a, b, f, turn) => `translate(${((b.left + b.width / 2 - a.left - a.width / 2) * f).toFixed(1)}px,${((b.top + b.height / 2 - a.top - a.height / 2) * f).toFixed(1)}px) scale(${(1 + (b.width / a.width - 1) * f).toFixed(4)},${(1 + (b.height / a.height - 1) * f).toFixed(4)}) perspective(1200px) rotateY(${turn}deg)`;
// between its place in the shop (card) and its full size a ticket turns over: the shop's print is on one side, the foil on the other
function between(card, a, b, open, done) {
  const face = card.cloneNode(true), dir = open ? 'normal' : 'reverse';
  face.setAttribute('aria-hidden', 'true'); place(face, a, 6); face.style.display = 'flex'; face.style.padding = a.pad; for (const v of ['--k', '--i']) face.style.setProperty(v, card.style.getPropertyValue(v));   // (its own is a share of the shop's width)
  $('fx').append(face); card.style.visibility = 'hidden';
  // it floats on in step with its place in the shop, so it leaves and lands without a jump
  const f = floating(card), g = floating(face); if (f && g && f.startTime !== null) g.startTime = f.startTime;
  const h = .45, back = [{ transform: onto(b, a, 1, -180), visibility: 'hidden' }, { transform: onto(b, a, 1 - h, -90), visibility: 'visible', offset: h }, { transform: onto(b, a, 0, 0), visibility: 'visible' }];
  const list = [
    [$('ticket'), back],
    [$('stage'), [{ opacity: 0 }, { opacity: 0, offset: .8 }, { opacity: 1 }], { pseudoElement: '::after' }],      // its shadow, once it lies still
    [face, [{ transform: onto(a, b, 0, 0), visibility: 'visible' }, { transform: onto(a, b, h, 90), visibility: 'hidden', offset: h }, { transform: onto(a, b, 1, 180), visibility: 'hidden' }]],
    [$('home'), [{ opacity: 1 }, { opacity: .25, offset: h }, { opacity: 0, offset: .85 }, { opacity: 0 }]]
  ];
  // the buttons and the message come once the shop has gone from their place
  if (open) for (const id of ['controls', 'msg']) list.push([$(id), [{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }]]);
  moves(list.map(([el, k, how]) => [el, k, { ...how, direction: dir }]), open ? 460 : 400, open ? 'cubic-bezier(.35,.3,.3,1)' : 'cubic-bezier(.7,0,.65,.7)', () => { face.remove(); card.style.visibility = ''; done(); });
}
// the next ticket is fed out from the top and pushes the old one down and out
function feedIn(old) {
  const st = $('stage'), d = st.offsetHeight + 24;
  st.classList.add('feed');
  moves([
    [$('ticket'), [{ transform: `translateY(${-d}px)` }, { transform: 'none' }]],
    [st, [{ transform: `translateY(${-d}px)` }, { transform: 'none' }], { pseudoElement: '::after' }],
    [old, [{ transform: 'none' }, { transform: `translateY(${d}px)` }]]
  ], 480, 'cubic-bezier(.35,.1,.25,1)', () => { old.remove(); st.classList.remove('feed'); });
}

function doReset() {
  if (busy || inPlay()) return false;
  settle();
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
// text too long for its box gets smaller type instead of being cut off: measured once, then checked
function shrink(el, room, min) {
  // measured for these words in this place already: nothing to do
  const key = () => [el.textContent, room.box ? room.box.clientWidth : room(), innerWidth, innerHeight, fit.tz].join('|'), k0 = key();
  if (el.fitKey === k0) return;
  el.fitKey = k0;
  el.style.fontSize = '';
  const wide = room.need || (() => el.scrollWidth), was = parseFloat(getComputedStyle(el).fontSize), need = wide();
  if (need <= room() + .5) return;
  let px = Math.min(was - .5, Math.ceil(was * room() / need * 2) / 2 + .5);
  do el.style.fontSize = Math.max(min, px) + 'px'; while (wide() > room() + .5 && (px -= .5) >= min);
}
function fitMsg() {
  const m = $('msg'), s = m.firstElementChild;
  // the words and the room on both sides of them (scrollWidth leaves out the right side, so long words ran up to the frame)
  const need = () => { const g = document.createRange(), c = getComputedStyle(s); g.selectNodeContents(s); return g.getBoundingClientRect().width + parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) + 2; };
  const room = () => m.clientWidth - parseFloat(getComputedStyle(m).paddingLeft) * 2, was = s.fitKey, least = 10 * Math.min(1, fit.tz || 1);
  shrink(s, Object.assign(room, { box: m, need: () => (s.classList.remove('snug', 'two'), need()) }), least);
  // the longest words on the narrowest phones: a little less room beside them, and if that is not enough two lines
  if (s.fitKey !== was) for (const c of ['snug', 'two']) if (getComputedStyle(s).whiteSpace === 'nowrap' && need() > room() + .5) s.classList.add(c);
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
  $('vCredit').textContent = fmt(shownCredit ?? S.credit);
  $('vPrice').textContent = home ? '\u2014' : fmt(t.price);
  const l = $('vLast');
  const last = lastWin === undefined ? S.last : lastWin;  // a win is not told before it is seen
  l.textContent = last == null ? '\u2014' : fmt(last);
  l.classList.toggle('pos', last > 0);
  document.querySelectorAll('#panel b').forEach(fitVal);
  $('buyPrice').textContent = fmt(t.price);
  $('buy').disabled = busy || live || S.credit < t.price;
  $('reveal').disabled = busy || !live;
  const broke = !live && S.credit < 100 && lastWin === undefined;      // (not before the last ticket has told its result)
  $('app').classList.toggle('broke', broke);
  for (const [id, on] of [['playCtl', !broke], ['brokeCtl', broke]]) { $(id).classList.toggle('off', !on); $(id).inert = !on; }
  message();
  // a note is shown once: the next change of state replaces it
  note = ''; noteTone = '';
}
const fitVal = b => shrink(b, () => b.clientWidth, 9);
function bumpEl(el) { if (calmly()) return; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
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
function renderMenu(confirming = false, clearing = false) {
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
  $('statsReset').hidden = clearing; $('statsConfirm').hidden = !clearing;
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
  // the tools' pictures are drawn when the Menu first opens, not while the page starts
  if (!drawPreview.tools) { drawPreview.tools = true; document.querySelectorAll('.toolpic').forEach(c => drawTool(c.getContext('2d'), c.dataset.tool, c.width)); }
  drawPreview();
  $('foilNote').textContent = live ? 'A new foil starts with your next ticket.' : '';
  fitTiles();
}
// the preview: this ticket's own paper under the chosen foil, one stroke rubbed off with the chosen tool, exactly as in play
function drawPreview() {
  const id = S.theme, key = [id, S.foil, S.brush].join(), p = $('lookPrev');
  if (p.dataset.key === key) return;
  p.dataset.key = key;
  p.innerHTML = `<div class="pv" data-t="${id}" data-foil="${S.foil}" role="img" aria-label="${S.foil} foil, scratched with ${S.brush === 'wide' ? 'the edge of a card' : 'a coin'}"><span>${`<i>${ICON[id]}</i>`.repeat(4)}</span><canvas width="960" height="450"></canvas></div>`;
  const c = p.querySelector('canvas'), g = c.getContext('2d'), k = 3, tw = 1080, w = tw * (S.brush === 'wide' ? 0.184 : 0.075), at = [[102, 324], [288, 126], [396, 324], [582, 126], [690, 324], [858, 126]];
  paintSheet(g, c.width, c.height, tw, k, foilColours(p.firstElementChild));
  for (let i = 1; i < at.length; i++) scrape(g, { x: at[i - 1][0], y: at[i - 1][1] }, { x: at[i][0], y: at[i][1] }, w, S.brush === 'wide', k);
  const s = S.brush === 'wide' ? 290 : 160, [tx, ty] = TIP[S.brush];
  g.translate(858 - tx * s, 126 - ty * s); drawTool(g, S.brush, s);
}
function buildStatic() {
  $('grid').innerHTML = E.ORDER.map((id, i) => { const t = E.T[id], name = `${t.name}, ${fmt(t.price)} a ticket, win up to ${fmt(t.top)}`;
    return `<button class="card" data-t="${id}" data-name="${name}" style="--i:${i}" aria-label="${name}" title="${t.name} (${i + 1})"><span class="cn">${t.name.toUpperCase()}</span><span class="ci" aria-hidden="true">${ICON[id]}</span><span class="cw">Win up to<b>${fmt(t.top)}</b></span><span class="cf"><b>${fmt(t.price)}</b></span></button>`; }).join('');
  $('tkOpts').innerHTML = E.ORDER.map(id => `<button class="theme tko" data-tk="${id}" data-t="${id}" aria-pressed="false">${badge(id)}${E.T[id].name}<small>${fmt(E.T[id].price)}</small></button>`).join('');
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
// ---------- wiring ----------
buildStatic();
$('grid').addEventListener('click', e => { const b = e.target.closest('.card'); if (b) openTicket(b.dataset.t); });
$('back').onclick = goHome;
$('tkOpts').addEventListener('click', e => { const b = e.target.closest('.tko'); if (b && (isHome() ? openTicket(b.dataset.tk, false) : setTheme(b.dataset.tk))) renderMenu(); });
$('buy').onclick = () => buy();
$('reveal').onclick = revealAll;
$('reset').onclick = () => { if (S.credit < 100) doReset(); };
document.querySelectorAll('.foilopt').forEach(b => b.addEventListener('click', () => {
  S.foil = b.dataset.foil; save();
  document.documentElement.dataset.foil = S.foil;
  if (!shown()) { fitted = ''; fit(); }                 // a ticket not bought yet shows the new foil; one in play keeps its own
  renderMenu();
}));
document.querySelectorAll('.brushopt').forEach(b => b.addEventListener('click', () => { S.brush = b.dataset.brush; save(); renderMenu(); }));
// iPhone Safari ignores user-scalable=no: its own pinch gestures are stopped here; and no copy menu on a long press or right click
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
document.addEventListener('contextmenu', e => e.preventDefault());
const toggleMute = () => { S.mute = !S.mute; if (out) out.gain.value = S.mute ? 0 : 1; if (S.mute) scratchQuiet(); save(); renderMute(); };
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
// both cannot be undone, so both ask first
$('statsReset').onclick = () => { renderMenu(false, true); $('statsYes').focus(); $('statsConfirm').scrollIntoView({ block: 'nearest' }); };
$('statsNo').onclick = () => renderMenu();
$('statsYes').onclick = () => { for (const id of E.ORDER) S.stats[id] = blank(); save(); renderMenu(); };
document.addEventListener('pointerup', e => { const b = e.target.closest && e.target.closest('button'); if (b && e.pointerType !== '') setTimeout(() => b.blur(), 0); });
addEventListener('keydown', e => {
  if ($('menu').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat || !cel.hidden) return;                  // a key held down counts once; a win on screen takes its own keys, the game under it none
  const k = e.key.toLowerCase(), onButton = e.target.closest && e.target.closest('button');
  if (k === 'escape' || k === 'backspace') { e.preventDefault(); return goHome(); }
  if (k === ' ' || k === 'enter') { if (onButton || isHome()) return; e.preventDefault(); if (!buy() && !inPlay() && !busy) message(); return; }
  if (k === 'r') { e.preventDefault(); return revealAll(); }
  if (k === '?') { e.preventDefault(); return openMenu('rules'); }
  if (k === 'm') { e.preventDefault(); return toggleMute(); }
  if (/^[1-6]$/.test(k)) { e.preventDefault(); if (!openTicket(E.ORDER[+k - 1])) setMsg('Scratch or reveal this ticket first', ''); }
});
const ro = new ResizeObserver(() => { fit(); fitCards(); fitMsg(); document.querySelectorAll('#panel b').forEach(fitVal); fitTiles(); });
ro.observe($('stage')); ro.observe($('grid')); ro.observe($('textSize'));   // (the last one: the phone's text size changed)

// ---------- celebration: a full-screen moment for something big, in the style of the slot's big wins ----------
// celebrate({ title, line, amount, sub, rc, grad, shadow, coins, ms, sound }) shows it; a tap closes it once the amount has landed.
// amount (in cents) counts up as +x.xx with the clink of chips. Static with reduced motion.
const cel = document.createElement('div');
cel.id = 'cel'; cel.hidden = true;
cel.setAttribute('role', 'dialog'); cel.setAttribute('aria-modal', 'true'); cel.setAttribute('aria-labelledby', 'celTitle'); cel.setAttribute('aria-describedby', 'celLine celAmt celSub');
cel.innerHTML = '<canvas class="rays" width="1024" height="1024" aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas><div class="box"><h2 id="celTitle"></h2><p id="celLine"></p><p id="celAmt"></p><p id="celSub"></p><p class="hint">Tap to continue</p></div>';
document.body.append(cel);
cel.addEventListener('cancel', () => celShut?.());        // the app's back button (app/native.js)
// the phone's status bar takes the colour at the very top of the screen: the page's, or, while a big win covers it,
// the celebration's top edge (95% black over the page), so the two read as one
const THEME_COLOR = document.querySelector('meta[name=theme-color]')?.content || '#33265a', CEL_TOP = '#030205';
const statusBar = c => document.querySelector('meta[name=theme-color]')?.setAttribute('content', c);
let coverT = 0, celShut = null;   // celShut closes the win on screen at once
// the turning rays: soft and faint, so they are drawn once at 1024 dots and stretched. Drawn by the page at full size (three times
// that each way) they held up the first picture of a win
function celRays(col) {
  const c = cel.querySelector('.rays'), g = c.getContext('2d'), m = c.width / 2;
  if (c.dataset.c === col) return;
  c.dataset.c = col; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 2 * m, 2 * m); g.fillStyle = col; g.beginPath();
  for (let n = 0; n < 18; n++) { const a = (n * 20 - 90) * Math.PI / 180; g.moveTo(m, m); g.arc(m, m, m, a, a + 7 * Math.PI / 180); }
  g.fill(); g.globalCompositeOperation = 'destination-in';
  const f = g.createRadialGradient(m, m, 0, m, m, m); f.addColorStop(.1, '#000'); f.addColorStop(.7, '#0000'); g.fillStyle = f; g.fillRect(0, 0, 2 * m, 2 * m);
}
function celebrate(o) {
  const q = s => cel.querySelector(s), amt = q('#celAmt');
  if ($('menu').open) $('menu').close();                // opened while the last spots uncover: it would lie over the win
  cel.style.setProperty('--rc', o.rc); celRays(o.rc);
  if (o.grad) cel.style.setProperty('--grad', o.grad); else cel.style.removeProperty('--grad');
  if (o.shadow) cel.style.setProperty('--tsh', o.shadow); else cel.style.removeProperty('--tsh');
  q('#celTitle').textContent = o.title;
  q('#celSub').replaceChildren(...(o.sub || []).map(t => Object.assign(document.createElement('span'), { textContent: t })));
  const final = '+' + fmt(o.amount);
  cel.hidden = false; statusBar(CEL_TOP); clearTimeout(coverT); coverT = setTimeout(() => { if (!cel.hidden) document.documentElement.classList.add('covered'); }, CEL_FAST() ? 0 : 350); cel.classList.remove('in', 'pulse', 'out'); void cel.offsetWidth; if (!CEL_FAST()) cel.classList.add('in');   // tests see it settled
  // the title and the amount keep to one line (smaller if they must); the small lines may wrap, but balanced, so no word is left alone
  const fitWords = () => {
    const now = amt.textContent; amt.textContent = final;
    for (const x of [q('#celTitle'), amt]) shrink(x, () => x.clientWidth, 16);
    amt.textContent = now;
    // on a narrow screen the ticket's name gets a line of its own, without the dot that would be left hanging at its end
    const ln = q('#celLine'); ln.style.fontSize = ''; ln.textContent = o.line || ''; if (celRows(ln).length > 1) ln.textContent = o.line.replace(' \u00b7 ', '\n');
    celNoLone(ln); q('#celSub').querySelectorAll('span').forEach(celNoLone);
  };
  fitWords();
  const calm = CEL_FAST() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = q('canvas:not(.rays)'), ctx = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  let W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const N = !o.coins || CEL_FAST() ? 0 : calm ? 12 : o.coins;
  const coins = Array.from({ length: N }, () => ({ x: Math.random() * W, y: calm ? Math.random() * H : -Math.random() * H * 1.2, vx: (Math.random() - .5) * 2 * dpr, vy: (2 + Math.random() * 4) * dpr, r: 8 + (Math.random() * 5 | 0) * 2, a: Math.random() * 6.28, va: .05 + Math.random() * .15 }));
  let alive = true;
  let prevT = 0;
  const draw = now => {
    if (!alive) return;
    // moved by time: the same speed on a 60, 90 or 120 Hz screen, the one it has at 60 (a long stall counts as at most 3 frames)
    const dt = prevT && now ? Math.min(3, (now - prevT) / (1000 / 60)) : 1; prevT = now || 0;
    ctx.clearRect(0, 0, W, H);
    for (const c of coins) {
      if (!calm) { c.vy += .12 * dpr * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; if (c.y - c.r * dpr > H) { c.y = -c.r * dpr * 2; c.vy = (2 + Math.random() * 3) * dpr; c.x = Math.random() * W; } }
      if (c.y < -c.r * dpr * 1.3) continue;               // still above the screen
      const s = coinPic(c.r, dpr, c.a), d = s.d;
      ctx.drawImage(s.o, s.x, 0, d, d, c.x - d / 2, c.y - d / 2, d, d);
    }
    if (!calm) requestAnimationFrame(draw);
  };
  if (N) draw(); else ctx.clearRect(0, 0, W, H);
  // the phone is turned: the coins and the words take the new shape
  const turned = () => {
    const w = innerWidth * dpr, h = innerHeight * dpr; if (w === W && h === H) return;
    for (const c of coins) { c.x *= w / W; c.y *= h / H; }
    W = cv.width = w; H = cv.height = h; fitWords(); if (calm && N) draw();
  };
  addEventListener('resize', turned);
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
    const shut = celShut = () => { counting = false; celShut = null; cel.hidden = true; if (calm) alive = false; else { cel.classList.add('out'); setTimeout(() => { alive = false; cel.classList.remove('out'); }, 220); } statusBar(THEME_COLOR); clearTimeout(coverT); document.documentElement.classList.remove('covered'); cel.onclick = null; removeEventListener('keydown', key, true); removeEventListener('resize', turned); done(); };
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
const COINS = new Map(), TURNS = 12;
function coinPic(r, dpr, a) {
  const t = Math.floor(((a / Math.PI) % 1 + 1) % 1 * TURNS), key = r + ':' + dpr, m = Math.ceil(r * dpr * 1.2) + 1; let o = COINS.get(key);
  // all turns of one size on one strip: the graphics chip gets one picture a size, not twelve
  if (!o) {
    const g = (o = document.createElement('canvas')).getContext('2d'); o.width = m * 2 * TURNS; o.height = m * 2;
    for (let n = 0; n < TURNS; n++) { g.setTransform(1, 0, 0, 1, m * (2 * n + 1), m); coinTurned(g, r * dpr, n / TURNS * Math.PI); }
    COINS.set(key, o);
  }
  return { o, x: t * m * 2, d: m * 2 };
}
// drawn ahead, one size at a time while the page is idle, so a big win's first frame only copies them
const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
idle(function ahead(d, r = 8) { coinPic(r, Math.min(2, devicePixelRatio || 1), 0); if (r < 16) idle(() => ahead(d, r + 2), { timeout: 2000 }); }, { timeout: 2000 });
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
// the first ticket is made ready while the shop rests, in small steps, one each quiet moment, so a tap never waits for more than one:
// first it is laid out (between two frames: the page takes the ticket's layout and is back in the shop's before anything is shown),
// then its foil is painted
function warm() {
  if (!isHome() || calmly()) return;
  if ($('fx').firstChild || document.hidden || $('menu').open) { setTimeout(() => idle(warm, { timeout: 2000 }), 1000); return; }
  const home = $('home'), app = $('app');
  place(home, home.getBoundingClientRect(), 1); home.style.display = 'block';      // (hidden, the shop's lights would start again)
  app.classList.remove('home'); measuring = true;
  try { fitted = ''; fit(); } finally { measuring = false; fitted = ''; app.classList.add('home'); home.style.cssText = ''; }
  const W = cv.width, H = cv.height;
  // (the colours are read from the ticket: one still printed with another foil would give the wrong ones)
  idle(() => { if (isHome() && $('ticket').dataset.foil === S.foil) makeSheet(S.foil, W, H); }, { timeout: 2000 });
}
const CEL_FAST = () => fast, CEL_TICK = () => play('chip', .35);

// ---------- go ----------
// after the celebration is set up: a big win paid on load (below) shows it
document.documentElement.dataset.foil = S.foil;
$('app').classList.toggle('home', !inPlay());
buildTicket();
// a ticket that was fully uncovered but not yet paid when the page closed is paid now
if (S.tk && !S.tk.paid && S.tk.open.every(Boolean)) finish();   // it renders, saying what the ticket paid
else {
  if (inPlay() && (S.tk.st.length || S.tk.open.some(Boolean)) && !note) note = 'Ticket restored after reload: it is as you left it';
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
life();
if (!S.mute) addEventListener('load', () => idle(soundFiles));
document.fonts?.ready.then(() => { document.querySelectorAll('#grid,#panel b,#msg span').forEach(e => { e.fitKey = null; }); fitCards(); document.querySelectorAll('#panel b').forEach(fitVal); fitMsg(); sheetKey = ''; if (!down) { fitted = ''; fit(); } idle(warm, { timeout: 2000 }); });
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
  // how far an open spot's bare paper reaches past its box, above and below, on screen
  spill(i) { const k = cv.width / cv.getBoundingClientRect().width; return [rects[i].up * .45 / k, rects[i].dn * .45 / k]; },
  // the shreds of foil falling right now (drawn on a canvas, so a test cannot count elements)
  get flakes() { return shreds.filter(s => !s.lie).length; },
  foilAt(i) { const q = rects[i]; const d = cx.getImageData(Math.round(q.x + q.w / 2), Math.round(q.y + q.h / 2), 1, 1).data; return d[3]; },
};
try { if ('serviceWorker' in navigator && !TEST && !window.Capacitor &&   // the Android app has every file inside already
    (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
})();

showVersion(document.getElementById('ver'));
