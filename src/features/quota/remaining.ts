/** Percentages in quota UI always describe available capacity. Unknown stays unknown. */
export function normalizeRemainingPercent(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : null;
}

export function remainingFromUsedPercent(used: number | null | undefined): number | null {
  const normalized = normalizeRemainingPercent(used);
  return normalized === null ? null : 100 - normalized;
}

export function remainingFromCounts(used: number, limit: number): number | null {
  if (!Number.isFinite(used) || !Number.isFinite(limit)) return null;
  if (limit <= 0) return used > 0 ? 0 : null;
  return normalizeRemainingPercent(((limit - used) / limit) * 100);
}
