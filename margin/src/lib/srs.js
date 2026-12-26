// Review schedule. Same rules as Feedbox's ReviewPage, so both apps can share one deck.
export const today = (now = new Date()) => now.toISOString().slice(0, 10);

export function addDays(day, n) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const isDue = (entry, day = today()) => !entry || (entry.next_review ?? day) <= day;

export function rate(entry, knew, day = today()) {
  const ease = knew ? Math.min(3, (entry?.ease ?? 2.5) + 0.1) : Math.max(1.3, (entry?.ease ?? 2.5) - 0.2);
  const interval = knew ? Math.max(1, Math.round((entry?.interval ?? 1) * ease)) : 1;
  return { ease, interval, next_review: addDays(day, interval) };
}
