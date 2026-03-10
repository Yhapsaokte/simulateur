import { TAX_2025 } from '../constants/tax2025.js';
import { calcIR } from './ir.js';
import { calcIS } from './is.js';

const safe = (n) => (Number.isFinite(n) ? n : 0);
const n0 = (n) => Math.max(0, safe(n));

export function makeTaxAssumptions(mode = 'simplified', overrides = {}) {
  return {
    mode,
    ...TAX_2025,
    ...overrides,
  };
}

export function engine(input, assumptions = makeTaxAssumptions()) {
  const {
    salaireBrut,
    divDistribue,
    resultat,
    bruts11,
    autresIR,
    nbParts,
    txPat,
    txSal,
    txIS_r,
    txIS_n,
    plafIS,
    bar,
  } = input;

  const brut = n0(salaireBrut);
  const txP = n0(txPat);
  const txS = n0(txSal);
  const r = safe(resultat);

  const chP = brut * txP;
  const chS = brut * txS;
  const salNet = brut * (1 - txS);

  const benef = Math.max(0, r - brut - chP);
  const IS = calcIS(benef, txIS_r, txIS_n, plafIS);
  const divMax = Math.max(0, benef - IS);
  const divD = Math.min(Math.max(0, safe(divDistribue)), divMax);
  const resv = divMax - divD;

  const totalSalNet = n0(bruts11) * (1 - txS) + salNet;
  const abatt = Math.min(totalSalNet * assumptions.salaryAbatementRate, assumptions.salaryAbatementCap);
  const baseIR = Math.max(0, totalSalNet - abatt + safe(autresIR));
  const irSal = calcIR(baseIR, nbParts, bar ?? assumptions.incomeTaxBrackets);

  const pfu = divD * assumptions.pfuRate;
  const csgDed = divD * assumptions.csgDeductibleRate;
  const irAvecDiv = calcIR(
    Math.max(0, baseIR + divD * assumptions.dividendTaxableShareOnScale - csgDed),
    nbParts,
    bar ?? assumptions.incomeTaxBrackets,
  );

  const barTotal = Math.max(0, irAvecDiv - irSal) + divD * assumptions.socialContributionsOnDividendsRate;
  const optDiv = divD === 0 ? '—' : barTotal < pfu ? 'BARÈME' : 'PFU';
  const fiscDiv = divD === 0 ? 0 : Math.min(pfu, barTotal);
  const econDiv = divD > 0 ? Math.abs(pfu - barTotal) : 0;

  const totEntrep = IS + chP + chS;
  const totPerso = irSal + fiscDiv;
  const totImpo = totEntrep + totPerso;
  const percu = salNet + divD;
  const netPoche = percu - irSal - fiscDiv;
  const coutTot = brut * (1 + txP) + IS + divD;
  const tauxEff = coutTot > 0 ? totImpo / coutTot : 0;

  return {
    chP,
    chS,
    salNet,
    benef,
    IS,
    divMax,
    divD,
    resv,
    irSal,
    baseIR,
    abatt,
    pfu,
    barTotal,
    fiscDiv,
    optDiv,
    econDiv,
    totEntrep,
    totPerso,
    totImpo,
    percu,
    netPoche,
    tauxEff,
  };
}
