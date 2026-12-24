/**
 * Older analyses are no longer shown: their stored text and charts would sit
 * next to live Windy maps and contradict them.
 */
export const ANALYSIS_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** An analysis without a readable request date cannot be trusted as current. */
export function isAnalysisExpired(analysisJson: unknown, now = Date.now()): boolean {
  const requestDate = (analysisJson as { meta?: { requestDate?: unknown } } | null)?.meta?.requestDate;
  const requested = typeof requestDate === "string" ? Date.parse(requestDate) : NaN;
  return Number.isNaN(requested) || now - requested > ANALYSIS_MAX_AGE_MS;
}
