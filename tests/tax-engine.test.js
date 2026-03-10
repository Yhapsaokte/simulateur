import test from 'node:test';
import assert from 'node:assert/strict';
import { calcIR } from '../src/tax/ir.js';
import { engine } from '../src/tax/engine.js';
import { findMixOptimal, solveTarget } from '../src/tax/scenarios.js';
import { TAX_2025 } from '../src/constants/tax2025.js';

const baseParams = {
  resultat: 80973,
  bruts11: 29244,
  autresIR: 0,
  nbParts: 2,
  txPat: 0.3866,
  txSal: 0.2185,
  txIS_r: 0.15,
  txIS_n: 0.25,
  plafIS: 42500,
  bar: TAX_2025.incomeTaxBrackets,
  brutMax: 90000,
};

const simpleParams = {
  resultat: 20000,
  bruts11: 0,
  autresIR: 0,
  nbParts: 1,
  txPat: 0,
  txSal: 0,
  txIS_r: 0,
  txIS_n: 0,
  plafIS: 42500,
  bar: [{ max: Number.POSITIVE_INFINITY, taux: 0 }],
  brutMax: 20000,
};

test('IR tranche basse = 0', () => {
  assert.equal(calcIR(10000, 1, TAX_2025.incomeTaxBrackets), 0);
});

test('IR continu aux seuils (pas de trou)', () => {
  const b = TAX_2025.incomeTaxBrackets;
  const atThreshold = calcIR(29315, 1, b);
  const justAfter = calcIR(29316, 1, b);
  assert.ok(Math.abs((justAfter - atThreshold) - 0.3) < 1e-9);
});

test('salaire = 0', () => {
  const r = engine({ ...baseParams, salaireBrut: 0, divDistribue: 0 });
  assert.equal(r.salNet, 0);
});

test('dividendes = 0', () => {
  const r = engine({ ...baseParams, salaireBrut: 20000, divDistribue: 0 });
  assert.equal(r.fiscDiv, 0);
  assert.equal(r.optDiv, '—');
});

test('résultat = 0', () => {
  const r = engine({ ...baseParams, resultat: 0, salaireBrut: 1000, divDistribue: 500 });
  assert.equal(r.IS, 0);
  assert.equal(r.divMax, 0);
});

test('résultat négatif robuste', () => {
  const r = engine({ ...baseParams, resultat: -10000, salaireBrut: 0, divDistribue: 1000 });
  assert.equal(r.benef, 0);
  assert.equal(r.divD, 0);
});

test('PFU/barème comparé', () => {
  const r = engine({ ...baseParams, salaireBrut: 12000, divDistribue: 10000 });
  assert.ok(['PFU', 'BARÈME'].includes(r.optDiv));
  assert.equal(r.fiscDiv, Math.min(r.pfu, r.barTotal));
});

test('findMixOptimal - cas simple salaire seul/dividendes seuls/mixte cohérent', () => {
  const res = findMixOptimal(simpleParams);
  assert.ok(res.bestNet);
  assert.ok(res.bestEntrep);
  assert.equal(Math.round(res.bestNet.netPoche), simpleParams.resultat);
  assert.ok(res.bestNet.brut >= 0);
  assert.ok(res.bestNet.divD >= 0);
});

test('findMixOptimal - raffinement trouve un optimum entre anciens ratios fixes', () => {
  const p = { ...baseParams, resultat: 50321, brutMax: 43123 };
  const res = findMixOptimal(p);

  const testRatios = [0, 0.25, 0.5, 0.75, 1];
  let bestFixed = -Infinity;
  for (let brut = 0; brut <= p.brutMax; brut += 200) {
    const r0 = engine({ ...p, salaireBrut: brut, divDistribue: 0 });
    for (const t of testRatios) {
      const r = engine({ ...p, salaireBrut: brut, divDistribue: r0.divMax * t });
      if (r.netPoche > bestFixed) bestFixed = r.netPoche;
    }
  }

  assert.ok(res.bestNet.netPoche >= bestFixed - 1e-6);
});

test('findMixOptimal - robuste sur entrées extrêmes', () => {
  const r = findMixOptimal({ ...baseParams, brutMax: Number.NaN, resultat: -1 });
  assert.ok(r.bestNet);
  assert.ok(r.bestEntrep);
});

test('solveTarget atteint la cible quand possible', () => {
  const r = solveTarget({ ...baseParams, brutMax: 30000 }, 15000);
  assert.ok(r);
  assert.equal(r.targetReached, true);
  assert.ok(r.scenarios.length > 0);
  assert.ok(r.all.every((x) => x.netPoche >= 15000 - 1e-6));
});

test('solveTarget renvoie la solution la plus proche si cible non atteignable', () => {
  const r = solveTarget({ ...baseParams, brutMax: 10000 }, 1_000_000);
  assert.ok(r);
  assert.equal(r.targetReached, false);
  assert.equal(r.all.length, 0);
  assert.ok(r.bestClosest);
});

test('solveTarget gère brutMax faible / résultat nul', () => {
  const r = solveTarget({ ...baseParams, resultat: 0, brutMax: 0 }, 1000);
  assert.ok(r);
  assert.equal(r.targetReached, false);
});
