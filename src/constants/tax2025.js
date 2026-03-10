export const TAX_2025 = {
  incomeTaxBrackets: [
    { max: 11497, taux: 0 },
    { max: 29315, taux: 0.11 },
    { max: 83823, taux: 0.3 },
    { max: 180294, taux: 0.41 },
    { max: Number.POSITIVE_INFINITY, taux: 0.45 },
  ],
  salaryAbatementRate: 0.1,
  salaryAbatementCap: 14171,
  pfuRate: 0.3,
  socialContributionsOnDividendsRate: 0.172,
  csgDeductibleRate: 0.068,
  dividendTaxableShareOnScale: 0.6,
};

export const TAX_ASSUMPTION_MODES = {
  SIMPLIFIED: 'simplified',
  SAS_PRESIDENT: 'sas_president',
};

export const TAX_MODE_DESCRIPTIONS = {
  [TAX_ASSUMPTION_MODES.SIMPLIFIED]:
    'Modèle simplifié indicatif (arbitrage salaire/dividendes).',
  [TAX_ASSUMPTION_MODES.SAS_PRESIDENT]:
    'Président de SAS assimilé salarié (sans règles TNS spécifiques).',
};
