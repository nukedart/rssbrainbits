// Plain-language text for a failed write. Plan-limit errors come from the database triggers.
export function writeErrorMessage(error) {
  const text = error?.message || "";
  if (text.startsWith("Free plan limit reached") || text.startsWith("Invalid feed URL")) return text;
  if (error?.code === "23505") return "You already have that one.";
  return "That change wasn't saved. Check your connection and try again.";
}
