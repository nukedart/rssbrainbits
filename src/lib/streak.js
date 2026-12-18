// Consecutive local-calendar days with at least one highlight.
// A streak stays alive until a full day is missed, so before today's first
// highlight it still counts up to yesterday.
const dayKey = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function highlightStreak(timestamps, now = new Date()) {
  const days = new Set(timestamps.map(t => dayKey(new Date(t))));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const doneToday = days.has(dayKey(cursor));
  if (!doneToday) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(dayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { streak, doneToday };
}
