// Lucky Foil 5: scratch-ticket engine. Pure functions over plain, JSON-safe objects. No DOM, no clock, no Math.random.
// Money is kept in whole cents (100 = 1.00).
//
// How a ticket is decided (the same way paper scratch tickets work): when you buy, a seeded draw picks one row of
// the ticket's prize table, or "no prize", with exactly the odds published in the game. The ticket's face is then
// printed to show that result under the ticket's rules. Scratching only uncovers what was printed at purchase.
// score() reads a printed face by the rules alone (it never looks at the draw), and the tests check that it always
// agrees with the draw.
const Engine = (() => {
  const W = 1000000;                                   // every prize row has a weight out of a million tickets
  const fmt = c => (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const U = x => Math.round(x * 100);                  // whole units in the tables below -> cents

  // seeded generator (mulberry32): the same seed always prints the same ticket
  function rng32(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const int = (r, n) => Math.floor(r() * n);
  const pick = (r, a) => a[int(r, a.length)];
  function mix(r, a) { for (let i = a.length - 1; i > 0; i--) { const j = int(r, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- the six tickets ----------
  // tiers: [prize, weight out of W, ways]. A way is one printed combination that adds up to the prize;
  // when a row has several, one is picked at random (that never changes the odds of the row).
  // Amounts are in whole units here and turned into cents below.
  const T = {
    trio: {
      name: 'Cherry Trio', price: 1, short: 'Match 3',
      rule: 'Find the same amount 3 times: win that amount.',
      shown: [1, 2, 5, 10, 20, 50, 100, 1000, 5000],
      tiers: [[1, 140000], [2, 60000], [5, 16000], [10, 6000], [20, 2000], [50, 600], [100, 300], [1000, 40], [5000, 10]],
    },
    comet: {
      name: 'Comet Numbers', price: 2, short: 'Numbers',
      rule: 'Match any of your numbers to a winning number: win the prize under it. A comet wins its prize at once.',
      shown: [2, 4, 5, 10, 20, 40, 100, 500, 10000],
      tiers: [[2, 150000], [4, 60000, [[4], [2, 2]]], [5, 20000], [10, 20000, [[10], [5, 5]]], [20, 6000, [[20], [10, 10]]],
        [40, 1500, [[40], [20, 20]]], [100, 500], [500, 80], [10000, 10]],
    },
    pearl: {
      name: 'Pearl Diver', price: 3, short: 'Find it',
      rule: 'Find a pearl: win the prize under it. Twin pearls win double the prize under them.',
      shown: [3, 5, 6, 10, 15, 30, 60, 300, 15000],
      tiers: [[3, 180000], [6, 60000, [[6], [3, 3]]], [10, 25500, [[10], [5, 5]]], [15, 12000, [[15], [5, 10]]],
        [30, 8000, [[30], [15, 15], [10, 10, 10]]], [60, 2000, [[60], [30, 30]]], [300, 250], [15000, 10]],
    },
    lantern: {
      name: 'Lantern Rows', price: 5, short: 'Rows + multiplier',
      rule: 'Three of the same symbol in a row win that row\u2019s prize. The multiplier box multiplies everything you win.',
      shown: [5, 10, 20, 50, 100, 500, 2000], mults: [1, 2, 3, 5, 10],
      // a lantern way is [multiplier, row prize, row prize, ...]
      tiers: [[5, 180000, [[1, 5]]], [10, 70000, [[1, 10], [2, 5], [1, 5, 5]]], [20, 30000, [[1, 20], [2, 10], [1, 10, 10]]],
        [50, 10000, [[1, 50], [5, 10], [2, 20, 5]]], [100, 3000, [[1, 100], [10, 10], [2, 50]]], [500, 300, [[1, 500], [5, 100], [10, 50]]],
        [2000, 40, [[1, 2000], [10, 100, 100]]], [20000, 6, [[10, 2000]]]],
    },
    duel: {
      name: 'High Card Duel', price: 10, short: 'Beat the dealer',
      rule: 'Each of your cards that beats the dealer\u2019s card wins the prize under it (a tie does not). A crown in the bonus box wins its prize.',
      shown: [10, 15, 20, 25, 50, 100, 200, 1000, 25000],
      tiers: [[10, 160000], [20, 70000, [[20], [10, 10]]], [50, 30000, [[50], [25, 25], [10, 10, 10, 20]]],
        [100, 12000, [[100], [50, 50], [25, 25, 50]]], [200, 4000, [[200], [100, 100]]], [1000, 500, [[1000], [200, 200, 200, 200, 200]]], [25000, 10]],
    },
    vault: {
      name: 'Golden Vault', price: 20, short: 'Keys + money bags',
      rule: 'Find 3 keys: open the vault and win its prize. Each money bag wins the prize under it.',
      shown: [20, 40, 50, 100, 200, 500, 1000, 5000, 50000],
      // a vault way is [vault prize (0: the vault stays shut), money bag, money bag, ...]
      tiers: [[20, 200000, [[0, 20], [20]]], [40, 100000, [[40], [0, 20, 20], [20, 20]]], [50, 40000, [[50], [0, 50]]],
        [100, 23000, [[100], [50, 50], [0, 50, 50]]], [200, 6000, [[200], [100, 100], [0, 100, 100]]], [500, 1200, [[500], [0, 500]]],
        [1000, 300, [[1000], [500, 500]]], [5000, 40], [50000, 8]],
    },
  };
  const ORDER = ['trio', 'comet', 'pearl', 'lantern', 'duel', 'vault'];
  for (const id of ORDER) {
    const t = T[id];
    t.id = id; t.price = U(t.price); t.shown = t.shown.map(U);
    t.tiers = t.tiers.map(([p, w, ways]) => {
      ways = (ways || [[p]]).map(w => id === 'lantern' ? [w[0], ...w.slice(1).map(U)] : w.map(U));
      return { prize: U(p), weight: w, ways };
    });
    t.top = Math.max(...t.tiers.map(x => x.prize));
  }

  // ---------- printing a face ----------
  // trio: 9 amounts in a 3x3 grid. A win prints its amount 3 times; no other amount appears more than twice.
  function trio(r, way, t) {
    const z = [], n = {};
    if (way) for (let i = 0; i < 3; i++) { z.push({ k: 'amt', v: way[0] }); n[way[0]] = 3; }
    const pool = t.shown.filter(v => !way || v !== way[0]);
    while (z.length < 9) { const v = pick(r, pool); if ((n[v] || 0) < 2) { n[v] = (n[v] || 0) + 1; z.push({ k: 'amt', v }); } }
    return mix(r, z);
  }
  // comet: 2 winning numbers, then 8 of your numbers (1-30, all different) each with a prize. A part of a win is
  // printed as one of your numbers matching a winning number, or as a comet (each winning number used once).
  function comet(r, way, t) {
    const win = [];
    while (win.length < 2) { const n = 1 + int(r, 30); if (!win.includes(n)) win.push(n); }
    const mine = [], used = new Set(win);
    let wi = 0;
    for (const v of way || []) {
      if (wi < 2 && r() >= 0.3) mine.push({ k: 'mine', n: win[wi++], v });
      else mine.push({ k: 'mine', star: true, v });
    }
    while (mine.length < 8) {
      const n = 1 + int(r, 30);
      if (used.has(n) || mine.some(m => m.n === n)) continue;
      mine.push({ k: 'mine', n, v: pick(r, t.shown) });
    }
    return [{ k: 'win', n: win[0] }, { k: 'win', n: win[1] }, ...mix(r, mine)];
  }
  // pearl: 12 spots, each a sea symbol with a prize. A part is a pearl with its prize, or twin pearls with half of it.
  const SEA = ['shell', 'fish', 'crab', 'anchor', 'star'];
  function pearl(r, way, t) {
    const z = [];
    for (const v of way || []) {
      if (v % 2 === 0 && t.shown.includes(v / 2) && r() < 0.35) z.push({ k: 'sym', s: 'twin', v: v / 2 });
      else z.push({ k: 'sym', s: 'pearl', v });
    }
    while (z.length < 12) z.push({ k: 'sym', s: pick(r, SEA), v: pick(r, t.shown) });
    return mix(r, z);
  }
  // lantern: 3 rows of 3 symbols, each row with its prize box, then a multiplier box.
  // Zones: row i symbols at 4i..4i+2, its prize at 4i+3; the multiplier at 12.
  const SKY = ['lantern', 'moon', 'chime', 'blossom', 'dragon'];
  function lantern(r, way, t) {
    const rows = way ? way.slice(1) : [], x = way ? way[0] : pick(r, t.mults);
    const which = mix(r, [0, 1, 2]).slice(0, rows.length);
    const z = [];
    for (let i = 0; i < 3; i++) {
      const k = which.indexOf(i);
      let s;
      if (k >= 0) { const a = pick(r, SKY); s = [a, a, a]; }
      else do s = [pick(r, SKY), pick(r, SKY), pick(r, SKY)]; while (s[0] === s[1] && s[1] === s[2]);
      for (const a of s) z.push({ k: 'sym', s: a });
      z.push({ k: 'row', v: k >= 0 ? rows[k] : pick(r, t.shown) });
    }
    z.push({ k: 'mult', x });
    return z;
  }
  // duel: the dealer's card, 6 of your cards each with a prize, and a bonus box. Ranks 2-14 (11 J, 12 Q, 13 K, 14 A).
  const SUITS = 'SHDC', BONUS = ['gem', 'bell', 'clover'];
  function duel(r, way, t) {
    const parts = [...(way || [])];
    let bonus = null;
    if (parts.length && r() < 0.25) bonus = parts.splice(int(r, parts.length), 1)[0];
    const d = parts.length ? 4 + int(r, 10) : 4 + int(r, 11);           // 4..13 when a card must beat it, else 4..14
    const z = [{ k: 'dealer', r: d, s: pick(r, SUITS) }], hands = [];
    for (const v of parts) hands.push({ k: 'hand', r: d + 1 + int(r, 14 - d), s: pick(r, SUITS), v });
    while (hands.length < 6) hands.push({ k: 'hand', r: 2 + int(r, d - 1), s: pick(r, SUITS), v: pick(r, t.shown) });
    z.push(...mix(r, hands));
    z.push(bonus != null ? { k: 'bonus', s: 'crown', v: bonus } : { k: 'bonus', s: pick(r, BONUS), v: pick(r, t.shown) });
    return z;
  }
  // vault: the vault box with its prize, then 12 spots. A win prints 3 keys (the vault prize) and/or money bags
  // with their prizes; a face that does not open the vault has at most 2 keys. Other spots are loot with amounts.
  const LOOT = ['ring', 'watch', 'gem', 'hat'];
  function vault(r, way, t) {
    const open = way && way[0] > 0, z = [];
    for (let i = 0, n = open ? 3 : int(r, 3); i < n; i++) z.push({ k: 'sym', s: 'key' });
    for (const v of way ? way.slice(1) : []) z.push({ k: 'sym', s: 'bag', v });
    while (z.length < 12) z.push({ k: 'sym', s: pick(r, LOOT), v: pick(r, t.shown) });
    return [{ k: 'vault', v: open ? way[0] : pick(r, t.shown) }, ...mix(r, z)];
  }
  const PRINT = { trio, comet, pearl, lantern, duel, vault };

  // ---------- reading a face by the rules ----------
  // returns { win (cents), hits (zone indexes that make the win, to light up) }
  function score(ticket) {
    const z = ticket.zones, hits = [];
    let win = 0;
    switch (ticket.theme) {
      case 'trio': {
        const n = {};
        z.forEach(c => { n[c.v] = (n[c.v] || 0) + 1; });
        for (const v in n) if (n[v] >= 3) { win += +v; z.forEach((c, i) => { if (c.v === +v) hits.push(i); }); }
        break;
      }
      case 'comet': {
        const w = z.filter(c => c.k === 'win').map(c => c.n);
        z.forEach((c, i) => {
          if (c.k !== 'mine' || !(c.star || w.includes(c.n))) return;
          win += c.v; hits.push(i);
          if (!c.star) z.forEach((d, j) => { if (d.k === 'win' && d.n === c.n && !hits.includes(j)) hits.push(j); });
        });
        break;
      }
      case 'pearl':
        z.forEach((c, i) => { if (c.s === 'pearl') { win += c.v; hits.push(i); } else if (c.s === 'twin') { win += 2 * c.v; hits.push(i); } });
        break;
      case 'lantern': {
        let sum = 0;
        for (let i = 0; i < 3; i++) {
          const a = z[4 * i].s;
          if (z[4 * i + 1].s === a && z[4 * i + 2].s === a) { sum += z[4 * i + 3].v; hits.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3); }
        }
        if (sum) { win = sum * z[12].x; hits.push(12); }
        break;
      }
      case 'duel': {
        const d = z[0].r;
        z.forEach((c, i) => {
          if (c.k === 'hand' && c.r > d) { win += c.v; hits.push(i); }
          if (c.k === 'bonus' && c.s === 'crown') { win += c.v; hits.push(i); }
        });
        if (hits.some(i => z[i].k === 'hand')) hits.unshift(0);
        break;
      }
      case 'vault': {
        const keys = [];
        z.forEach((c, i) => { if (c.s === 'key') keys.push(i); if (c.s === 'bag') { win += c.v; hits.push(i); } });
        if (keys.length >= 3) { win += z[0].v; hits.push(0, ...keys); }
        break;
      }
    }
    return { win, hits: hits.sort((a, b) => a - b) };
  }

  // ---------- buying ----------
  // force: { tier: index or -1 for no prize, way: index } is only for tests and the ?test hook.
  function buy(id, seed, force) {
    const t = T[id];
    if (!t) throw new Error('no such ticket: ' + id);
    const r = rng32(seed);
    let tier = -1;
    const x = int(r, W);                                // the draw: 0..W-1
    for (let i = 0, acc = 0; i < t.tiers.length; i++) { acc += t.tiers[i].weight; if (x < acc) { tier = i; break; } }
    if (force) tier = force.tier;
    const row = tier >= 0 ? t.tiers[tier] : null;
    const wi = row ? (force && force.way != null ? force.way : int(r, row.ways.length)) : 0;
    const way = row ? row.ways[wi] : null;
    const zones = PRINT[id](r, way, t);
    return { theme: id, seed: seed >>> 0, price: t.price, prize: row ? row.prize : 0, tier, zones, open: zones.map(() => false), paid: false };
  }
  const serial = tk => { const s = String(tk.seed).padStart(10, '0'); return `${ORDER.indexOf(tk.theme) + 1}${tk.price / 100}-${s.slice(0, 4)}-${s.slice(4)}`; };

  // ---------- the published figures ----------
  // exact, from the prize table: each ticket is drawn on its own with these odds, so nothing changes from ticket to ticket
  function stats(id) {
    const t = T[id];
    const rows = t.tiers.map(x => ({ prize: x.prize, weight: x.weight, p: x.weight / W, oneIn: W / x.weight }));
    const winW = t.tiers.reduce((a, x) => a + x.weight, 0);
    const back = t.tiers.reduce((a, x) => a + x.prize * x.weight, 0);  // cents returned per W tickets
    return { rows, pWin: winW / W, oneIn: W / winW, rtp: back / (t.price * W), top: t.top, price: t.price };
  }

  // a saved ticket is only used if it is a well-formed face of its ticket that reads to its own prize
  function valid(tk) {
    try {
      if (!tk || !T[tk.theme] || !Array.isArray(tk.zones) || !Array.isArray(tk.open) || tk.open.length !== tk.zones.length) return false;
      if (tk.price !== T[tk.theme].price || !Number.isInteger(tk.prize) || tk.prize < 0) return false;
      const n = { trio: 9, comet: 10, pearl: 12, lantern: 13, duel: 8, vault: 13 }[tk.theme];
      return tk.zones.length === n && score(tk).win === tk.prize;
    } catch { return false; }
  }

  const rankName = r => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] || String(r);
  return { W, T, ORDER, fmt, rng32, buy, score, stats, valid, serial, rankName, SEA, SKY, BONUS, LOOT };
})();
if (typeof module !== 'undefined') module.exports = Engine;
