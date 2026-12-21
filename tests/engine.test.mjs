// Engine tests. Run with:  npm test
// The engine is js/engine.js, the same file the page loads, so what is tested is exactly what players get.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
const E = new Function('module', src + ';return Engine')(undefined);
const seedOf = i => (Math.imul(i + 1, 2654435761) >>> 0) || 1;
const SIM = 400000;                                        // tickets per ticket type in the simulation

// The figures the game prints in its Menu and README. If the prize tables change, these must be changed on purpose.
const PUBLISHED = {
  trio: { price: 100, rtp: 0.59, oneIn: '4.45', top: 500000 },
  comet: { price: 200, rtp: 0.605, oneIn: '3.87', top: 1000000 },
  pearl: { price: 300, rtp: 0.64, oneIn: '3.48', top: 1500000 },
  lantern: { price: 500, rtp: 0.67, oneIn: '3.41', top: 2000000 },
  duel: { price: 1000, rtp: 0.725, oneIn: '3.62', top: 2500000 },
  vault: { price: 2000, rtp: 0.75, oneIn: '2.70', top: 5000000 },
};

test('six tickets, each with its own price, rules and prize table', () => {
  assert.deepEqual(E.ORDER, ['trio', 'comet', 'pearl', 'lantern', 'duel', 'vault']);
  assert.equal(new Set(E.ORDER.map(id => E.T[id].price)).size, 6);
  for (const id of E.ORDER) {
    const t = E.T[id];
    assert.ok(t.name && t.rule && t.tiers.length >= 7, id);
    const w = t.tiers.reduce((a, x) => a + x.weight, 0);
    assert.ok(w < E.W, `${id}: weights leave room for losing tickets`);
    for (const x of t.tiers) {
      assert.ok(Number.isInteger(x.prize) && x.prize > 0 && Number.isInteger(x.weight) && x.weight > 0, id);
      for (const way of x.ways) {
        const sum = id === 'lantern' ? way[0] * way.slice(1).reduce((a, b) => a + b, 0) : way.reduce((a, b) => a + b, 0);
        assert.equal(sum, x.prize, `${id} ${E.fmt(x.prize)}: a way adds up to ${E.fmt(sum)}`);
      }
    }
  }
});

test('published odds, return to player and top prizes are the exact figures from the prize tables', () => {
  for (const id of E.ORDER) {
    const s = E.stats(id), p = PUBLISHED[id];
    assert.equal(s.price, p.price, id);
    assert.ok(Math.abs(s.rtp - p.rtp) < 1e-9, `${id}: rtp ${s.rtp}`);
    assert.equal(s.oneIn.toFixed(2), p.oneIn, `${id}: odds of any prize`);
    assert.equal(s.top, p.top, id);
    // by hand: sum of prize x chance, over the price
    const rtp = E.T[id].tiers.reduce((a, x) => a + x.prize * x.weight / E.W, 0) / E.T[id].price;
    assert.ok(Math.abs(rtp - s.rtp) < 1e-12, id);
  }
});

test('the same seed prints the same ticket; another seed a different one; a ticket survives JSON', () => {
  for (const id of E.ORDER) {
    const a = E.buy(id, 12345), b = E.buy(id, 12345), c = E.buy(id, 54321);
    assert.deepEqual(a, b);
    assert.notDeepEqual(a.zones, c.zones);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
    assert.ok(E.valid(JSON.parse(JSON.stringify(a))), id);
    assert.equal(a.paid, false); assert.ok(a.open.every(o => o === false));
  }
});

test('every prize row and every way prints a face that reads, by the rules alone, to exactly that prize', () => {
  for (const id of E.ORDER) E.T[id].tiers.forEach((x, tier) => x.ways.forEach((_, way) => {
    for (let i = 0; i < 300; i++) {
      const tk = E.buy(id, seedOf(i * 7 + tier * 1000 + way), { tier, way });
      const s = E.score(tk);
      assert.equal(tk.prize, x.prize);
      assert.equal(s.win, x.prize, `${id} tier ${tier} way ${way} seed ${tk.seed}: reads ${E.fmt(s.win)}`);
      assert.ok(s.hits.length > 0, 'a win lights something up');
      assert.ok(E.valid(tk));
    }
  }));
});

test('losing tickets read as no prize and light nothing up', () => {
  for (const id of E.ORDER) for (let i = 0; i < 3000; i++) {
    const tk = E.buy(id, seedOf(i), { tier: -1 });
    const s = E.score(tk);
    assert.equal(tk.prize, 0);
    assert.equal(s.win, 0, `${id} seed ${tk.seed}`);
    assert.deepEqual(s.hits, []);
  }
});

test('faces follow their rules: sizes, numbers, symbols and cards', () => {
  for (let i = 0; i < 2000; i++) {
    const s = seedOf(i);
    const trio = E.buy('trio', s).zones;
    assert.equal(trio.length, 9);
    const n = {}; trio.forEach(c => { n[c.v] = (n[c.v] || 0) + 1; });
    assert.ok(Object.values(n).filter(k => k >= 3).length <= 1 && Object.values(n).every(k => k <= 3), 'at most one amount three times');
    const comet = E.buy('comet', s).zones;
    assert.deepEqual(comet.slice(0, 2).map(c => c.k), ['win', 'win']);
    assert.notEqual(comet[0].n, comet[1].n);
    const mine = comet.slice(2).filter(c => !c.star).map(c => c.n);
    assert.equal(comet.length, 10); assert.equal(new Set(mine).size, mine.length, 'your numbers are all different');
    assert.ok([comet[0].n, comet[1].n, ...mine].every(x => x >= 1 && x <= 30));
    const pearl = E.buy('pearl', s).zones;
    assert.equal(pearl.length, 12);
    assert.ok(pearl.every(c => ['pearl', 'twin', ...E.SEA].includes(c.s) && E.T.pearl.shown.includes(c.v)));
    const lan = E.buy('lantern', s).zones;
    assert.equal(lan.length, 13); assert.equal(lan[12].k, 'mult'); assert.ok(E.T.lantern.mults.includes(lan[12].x));
    for (let r = 0; r < 3; r++) assert.equal(lan[4 * r + 3].k, 'row');
    const duel = E.buy('duel', s).zones;
    assert.equal(duel.length, 8); assert.equal(duel[0].k, 'dealer'); assert.equal(duel[7].k, 'bonus');
    assert.ok(duel.slice(0, 7).every(c => c.r >= 2 && c.r <= 14 && 'SHDC'.includes(c.s)));
    const vault = E.buy('vault', s), vz = vault.zones, keys = vz.filter(c => c.s === 'key').length;
    assert.equal(vz.length, 13); assert.equal(vz[0].k, 'vault'); assert.ok(E.T.vault.shown.includes(vz[0].v));
    assert.ok(vz.slice(1).every(c => c.s === 'key' ? c.v === undefined : ['bag', ...E.LOOT].includes(c.s) && E.T.vault.shown.includes(c.v)));
    assert.ok(keys <= 3, 'never more than 3 keys');
    if (keys < 3) assert.ok(!E.score(vault).hits.includes(0), 'a shut vault is not lit');
  }
});

test(`simulation of ${SIM.toLocaleString('en-US')} tickets each: every prize row comes up as often as published, and the return agrees`, () => {
  for (const id of E.ORDER) {
    const t = E.T[id], st = E.stats(id);
    const count = new Array(t.tiers.length + 1).fill(0);
    let won = 0, bad = 0;
    for (let i = 0; i < SIM; i++) {
      const tk = E.buy(id, seedOf(i + 7e6));
      count[tk.tier + 1]++; won += tk.prize;
      if (E.score(tk).win !== tk.prize) bad++;
    }
    assert.equal(bad, 0, `${id}: every face reads to its prize`);
    // chi-square over the rows (rare rows pooled until expected >= 20): well under the 0.1% critical value
    const exp = [1 - st.pWin, ...st.rows.map(r => r.p)].map(p => p * SIM);
    let chi = 0, df = -1, o = 0, e = 0;
    exp.forEach((x, k) => { o += count[k]; e += x; if (e >= 20) { chi += (o - e) ** 2 / e; df++; o = e = 0; } });
    if (e > 0) { chi += (o - e) ** 2 / e; df++; }
    const crit = df + 3.1 * Math.sqrt(2 * df) + 2;           // about the 0.1% point for these df
    assert.ok(chi < crit, `${id}: chi-square ${chi.toFixed(1)} over ${df} df`);
    // return: within 4 standard errors of the exact figure
    const mean = st.rtp * t.price, varr = t.tiers.reduce((a, x) => a + x.prize ** 2 * x.weight / E.W, 0) - mean ** 2;
    const se = Math.sqrt(varr / SIM) / t.price, sim = won / (SIM * t.price);
    assert.ok(Math.abs(sim - st.rtp) < 4 * se, `${id}: simulated ${(sim * 100).toFixed(2)}% vs exact ${(st.rtp * 100).toFixed(2)}% (4 se = ${(4 * se * 100).toFixed(2)}%)`);
    const pw = (SIM - count[0]) / SIM;
    assert.ok(Math.abs(pw - st.pWin) < 4 * Math.sqrt(st.pWin * (1 - st.pWin) / SIM), `${id}: any prize ${pw}`);
  }
});

test('a damaged or altered saved ticket is refused', () => {
  const tk = E.buy('trio', 99, { tier: 3 });
  assert.ok(E.valid(tk));
  assert.ok(!E.valid({ ...tk, prize: tk.prize + 100 }), 'prize that the face does not show');
  assert.ok(!E.valid({ ...tk, theme: 'nope' }));
  assert.ok(!E.valid({ ...tk, zones: tk.zones.slice(1), open: tk.open.slice(1) }));
  assert.ok(!E.valid({ ...tk, price: 1 }));
  assert.ok(!E.valid(null));
});

test('money prints with full cents and thousands separators', () => {
  assert.equal(E.fmt(500000), '5,000.00');
  assert.equal(E.fmt(5), '0.05');
  assert.equal(E.fmt(2500000), '25,000.00');
});
