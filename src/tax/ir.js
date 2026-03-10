const clampNonNegative = (n) => (Number.isFinite(n) ? Math.max(0, n) : 0);

export function normalizeBrackets(brackets = []) {
  const sorted = [...brackets]
    .filter((b) => Number.isFinite(b?.max) || b?.max === Number.POSITIVE_INFINITY)
    .map((b) => ({ max: b.max, taux: clampNonNegative(b.taux) }))
    .sort((a, b) => a.max - b.max);

  if (!sorted.length || sorted[sorted.length - 1].max !== Number.POSITIVE_INFINITY) {
    sorted.push({ max: Number.POSITIVE_INFINITY, taux: sorted.at(-1)?.taux ?? 0 });
  }

  return sorted;
}

export function calcIR(base, nbParts, brackets) {
  const safeBase = clampNonNegative(base);
  const safeParts = Number.isFinite(nbParts) && nbParts > 0 ? nbParts : 1;
  if (safeBase === 0) return 0;

  const bar = normalizeBrackets(brackets);
  const rpp = safeBase / safeParts;

  let impParPart = 0;
  let prevMax = 0;

  for (const { max, taux } of bar) {
    if (rpp <= prevMax) break;
    const upper = Math.min(rpp, max);
    const taxableSlice = Math.max(0, upper - prevMax);
    impParPart += taxableSlice * clampNonNegative(taux);
    prevMax = max;
  }

  return impParPart * safeParts;
}
