import React from "react";

/**
 * Shows when an analysis was requested. Restored analyses can be days old,
 * so the date comes from the stored analysis, never from the current clock.
 */
export function AnalysisDate({ requestDate, timeZone }: { requestDate: unknown; timeZone?: string }) {
  if (typeof requestDate !== "string") return null;
  const date = new Date(requestDate);
  if (Number.isNaN(date.getTime())) return null;
  const text = new Intl.DateTimeFormat("de-AT", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
  return (
    <div className="text-muted-foreground font-normal" data-testid="analysis-date">
      Stand: <time dateTime={requestDate}>{text} Uhr</time>
    </div>
  );
}
