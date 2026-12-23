/** Median of a numeric array (null for empty). */
export function median(values) {
  if (!values || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Token-weighted throughput over a TPS sample window: sum(output tokens) /
 * sum(stream seconds). Weights by sample `o` (output tokens) and `ms` (stream
 * ms) so long generations count proportionally. Only used when every sample
 * in the window carries valid `o`/`ms`; a transitional window mixing legacy
 * samples (only `{ v, t }` from before upgrade) falls back to the median of
 * `v` speeds so legacy steps are never silently dropped from the figure.
 */
export function tokenWeightedRate(samples) {
  if (!Array.isArray(samples) || samples.length === 0) return null;
  const allWeighted = samples.every(
    (sample) => sample
      && typeof sample.o === 'number' && Number.isFinite(sample.o) && sample.o > 0
      && typeof sample.ms === 'number' && Number.isFinite(sample.ms) && sample.ms > 0,
  );
  if (allWeighted) {
    const totalOut = samples.reduce((sum, sample) => sum + sample.o, 0);
    const totalMs = samples.reduce((sum, sample) => sum + sample.ms, 0);
    const rate = totalOut / (totalMs / 1000);
    if (Number.isFinite(rate) && rate > 0) return rate;
  }
  const speeds = samples
    .map((sample) => (sample ? sample.v : null))
    .filter((value) => typeof value === 'number' && Number.isFinite(value));
  return median(speeds);
}
