import { engine } from './engine.js';

export const SC_TAUX = [0, 0.25, 0.5, 0.75, 1];

const n0 = (n) => (Number.isFinite(n) ? Math.max(0, n) : 0);
const finiteOr = (n, fallback = 0) => (Number.isFinite(n) ? n : fallback);

function evaluatePoint(bp, brut, div, assumptions) {
  const r = engine({ ...bp, salaireBrut: brut, divDistribue: div }, assumptions);
  return {
    brut,
    divD: Math.round(r.divD),
    divTaux: r.divMax > 0 ? r.divD / r.divMax : 0,
    ...r,
  };
}

function isBetter(a, b, key, asc = false) {
  if (!b) return true;
  const av = finiteOr(a?.[key], asc ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
  const bv = finiteOr(b?.[key], asc ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
  return asc ? av < bv : av > bv;
}

function coarseGrid(max, step) {
  const vals = [];
  const s = Math.max(1, Math.floor(n0(step)));
  for (let x = 0; x <= max; x += s) vals.push(x);
  if (vals[vals.length - 1] !== max) vals.push(max);
  return vals;
}

function localRefinement(bp, candidate, assumptions, objectiveKey, asc, brutStepFine = 50, divStepFine = 50) {
  if (!candidate) return null;

  const brutMax = n0(bp.brutMax);
  const brutStart = Math.max(0, candidate.brut - 400);
  const brutEnd = Math.min(brutMax, candidate.brut + 400);
  let best = candidate;

  for (let brut = brutStart; brut <= brutEnd; brut += brutStepFine) {
    const r0 = engine({ ...bp, salaireBrut: brut, divDistribue: 0 }, assumptions);
    const maxDiv = n0(r0.divMax);
    const divStart = Math.max(0, n0(candidate.divD) - 800);
    const divEnd = Math.min(maxDiv, n0(candidate.divD) + 800);

    for (let div = divStart; div <= divEnd; div += divStepFine) {
      const c = evaluatePoint(bp, brut, div, assumptions);
      if (isBetter(c, best, objectiveKey, asc)) best = c;
    }

    // Bornes importantes pour ne pas manquer un optimum au bord.
    const c0 = evaluatePoint(bp, brut, 0, assumptions);
    const cMax = evaluatePoint(bp, brut, maxDiv, assumptions);
    if (isBetter(c0, best, objectiveKey, asc)) best = c0;
    if (isBetter(cMax, best, objectiveKey, asc)) best = cMax;
  }

  return best;
}

export function genCourbe(bp, divTaux, step = 400, assumptions) {
  const pts = [];
  const brutMax = n0(bp.brutMax);
  const safeStep = Math.max(1, Math.floor(n0(step)));

  for (let brut = 0; brut <= brutMax; brut += safeStep) {
    const r0 = engine({ ...bp, salaireBrut: brut, divDistribue: 0 }, assumptions);
    const r = engine({ ...bp, salaireBrut: brut, divDistribue: r0.divMax * divTaux }, assumptions);
    pts.push({
      brut,
      net: Math.round(r.netPoche),
      impo: Math.round(r.totImpo),
      entr: Math.round(r.totEntrep),
      pers: Math.round(r.totPerso),
      resv: Math.round(r.resv),
      IS: Math.round(r.IS),
      salN: Math.round(r.salNet),
    });
  }

  if (pts.length && pts[pts.length - 1].brut !== brutMax) {
    const r0 = engine({ ...bp, salaireBrut: brutMax, divDistribue: 0 }, assumptions);
    const r = engine({ ...bp, salaireBrut: brutMax, divDistribue: r0.divMax * divTaux }, assumptions);
    pts.push({
      brut: brutMax,
      net: Math.round(r.netPoche),
      impo: Math.round(r.totImpo),
      entr: Math.round(r.totEntrep),
      pers: Math.round(r.totPerso),
      resv: Math.round(r.resv),
      IS: Math.round(r.IS),
      salN: Math.round(r.salNet),
    });
  }

  return pts;
}

export function findMixOptimal(bp, assumptions) {
  const brutMax = n0(bp.brutMax);
  if (brutMax <= 0) {
    const fallback = evaluatePoint(bp, 0, 0, assumptions);
    return { bestNet: fallback, bestEntrep: fallback };
  }

  // Phase 1: balayage global grossier sur (brut, dividende) avec dividendes variables continus.
  const brutCandidates = coarseGrid(brutMax, 300);
  let bestNet = null;
  let bestEntrep = null;

  for (const brut of brutCandidates) {
    const r0 = engine({ ...bp, salaireBrut: brut, divDistribue: 0 }, assumptions);
    const maxDiv = n0(r0.divMax);
    const divCandidates = coarseGrid(maxDiv, 300);

    for (const div of divCandidates) {
      const c = evaluatePoint(bp, brut, div, assumptions);
      if (isBetter(c, bestNet, 'netPoche', false)) bestNet = c;
      if (isBetter(c, bestEntrep, 'totEntrep', true)) bestEntrep = c;
    }
  }

  // Phase 2: raffinage local autour des meilleurs candidats.
  bestNet = localRefinement(bp, bestNet, assumptions, 'netPoche', false, 50, 50);
  bestEntrep = localRefinement(bp, bestEntrep, assumptions, 'totEntrep', true, 50, 50);

  return { bestNet, bestEntrep };
}

function optimizeDivForTargetAtBrut(bp, brut, targetNet, assumptions) {
  const r0 = evaluatePoint(bp, brut, 0, assumptions);
  const rMax = evaluatePoint(bp, brut, r0.divMax, assumptions);

  const reachedAtZero = r0.netPoche >= targetNet;
  const reachedAtMax = rMax.netPoche >= targetNet;

  let bestReached = null;
  let bestClosest = r0;

  const consider = (candidate) => {
    if (!candidate) return;
    const delta = Math.abs(candidate.netPoche - targetNet);
    const bestDelta = Math.abs(bestClosest.netPoche - targetNet);
    if (delta < bestDelta || (delta === bestDelta && candidate.totImpo < bestClosest.totImpo)) {
      bestClosest = candidate;
    }
    if (candidate.netPoche >= targetNet) {
      if (!bestReached || candidate.totImpo < bestReached.totImpo) bestReached = candidate;
    }
  };

  consider(r0);
  consider(rMax);

  if (!(reachedAtZero || reachedAtMax)) {
    const coarse = coarseGrid(r0.divMax, 200);
    for (const div of coarse) consider(evaluatePoint(bp, brut, div, assumptions));
    return { reached: bestReached, closest: bestClosest };
  }

  // Vérifie la monotonie locale du net en fonction du dividende avant dichotomie.
  const probes = [0, 0.25, 0.5, 0.75, 1].map((t) => evaluatePoint(bp, brut, r0.divMax * t, assumptions));
  let monotonic = true;
  for (let i = 1; i < probes.length; i += 1) {
    if (probes[i].netPoche + 1e-9 < probes[i - 1].netPoche) {
      monotonic = false;
      break;
    }
  }

  if (monotonic) {
    let lo = 0;
    let hi = r0.divMax;
    for (let k = 0; k < 32; k += 1) {
      const mid = (lo + hi) / 2;
      const cMid = evaluatePoint(bp, brut, mid, assumptions);
      consider(cMid);
      if (cMid.netPoche >= targetNet) hi = mid;
      else lo = mid;
    }

    const refined = evaluatePoint(bp, brut, hi, assumptions);
    consider(refined);
    return { reached: bestReached, closest: bestClosest };
  }

  // Fallback robuste si non monotone: grille fine + mini-raffinage local.
  for (const div of coarseGrid(r0.divMax, 100)) consider(evaluatePoint(bp, brut, div, assumptions));
  const center = Math.max(0, bestClosest.divD - 300);
  const end = Math.min(r0.divMax, bestClosest.divD + 300);
  for (let div = center; div <= end; div += 20) consider(evaluatePoint(bp, brut, div, assumptions));

  return { reached: bestReached, closest: bestClosest };
}

export function solveTarget(bp, targetNet, assumptions) {
  const tNet = finiteOr(targetNet, 0);
  const brutMax = n0(bp.brutMax);

  const reachedSolutions = [];
  const closestSolutions = [];

  for (const brut of coarseGrid(brutMax, 200)) {
    const { reached, closest } = optimizeDivForTargetAtBrut(bp, brut, tNet, assumptions);
    if (reached) reachedSolutions.push(reached);
    if (closest) closestSolutions.push(closest);
  }

  if (!reachedSolutions.length) {
    if (!closestSolutions.length) return null;
    const closest = closestSolutions.reduce((b, x) => {
      const dx = Math.abs(x.netPoche - tNet);
      const db = Math.abs(b.netPoche - tNet);
      if (dx < db) return x;
      if (dx === db && x.totImpo < b.totImpo) return x;
      return b;
    });
    return { all: [], scenarios: [], bestClosest: closest, targetReached: false };
  }

  const best = (arr, key, asc = true) =>
    arr.reduce((b, x) => (asc ? x[key] < b[key] : x[key] > b[key]) ? x : b);

  const seen = new Set();
  const scenarios = [];
  for (const { key, asc, label } of [
    { key:'totImpo',   asc:true,  label:'⚖ Min imposition totale' },
    { key:'totEntrep', asc:true,  label:'🏢 Min charges entreprise' },
    { key:'totPerso',  asc:true,  label:'👤 Min impôt personnel' },
    { key:'resv',      asc:false, label:'🏦 Max réserves société' },
    { key:'brut',      asc:true,  label:'💰 Max dividende (min salaire)' },
    { key:'divD',      asc:true,  label:'💼 Salaire pur (0 dividende)' },
  ]) {
    const s = best(reachedSolutions, key, asc);
    const uid = `${s.brut}-${Math.round(s.divD)}`;
    if (!seen.has(uid)) { seen.add(uid); scenarios.push({ ...s, _label: label }); }
  }

  return { all: reachedSolutions, scenarios, targetReached: true };
}
