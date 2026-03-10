const n0 = (n) => (Number.isFinite(n) ? Math.max(0, n) : 0);

export function calcIS(benefice, tauxReduit, tauxNormal, plafondReduit) {
  const b = n0(benefice);
  const tr = n0(tauxReduit);
  const tn = n0(tauxNormal);
  const plaf = n0(plafondReduit);
  if (b === 0) return 0;

  return Math.min(b, plaf) * tr + Math.max(0, b - plaf) * tn;
}
