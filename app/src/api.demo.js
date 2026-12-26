// Sample data for `npm run app:demo`. Same functions as api.js, kept in memory only.
const ago = h => new Date(Date.now() - h * 3600000).toISOString();
const later = v => new Promise(r => setTimeout(() => r(structuredClone(v)), 60));
let nextId = 100;
const id = () => `demo-${nextId++}`;

const A = {
  notecard: ["Why the notecard outlasts every app", "Most saved articles are never opened again. Saving feels like learning, so we stop there. The pile grows, and with it a quiet sense of being behind.", "A box of cards makes you decide what each idea is for before you file it. There is only so much room on a card, and only one place to put it.", "## The small act of choosing", "That small act of choosing is the work. The note you write in your own words is what you will find useful later, because it already holds a reason.", "None of this needs paper. It needs a limit, a label, and a habit of coming back. Any tool that gives you those three will do.", "Start with one line from today. Write what it changes. Put it with the others like it, and look at the stack again in a week."],
  less: ["Reading less, keeping more", "The goal is a few passages you can still explain a month later. Everything else was a pleasant afternoon, which is also fine.", "Try choosing before you start. Ask what you hope to find, and stop when you have found it. An unfinished article is not a debt.", "What you keep should be small enough to carry. If a note needs the whole page around it to make sense, it is not finished yet."],
  review: ["A working guide to spaced review", "Return to an idea just as it starts to fade, and it stays longer. Too early teaches you nothing, and too late means starting over.", "The gaps grow as you go. A day, then a few days, then a few weeks. Each time you remember, you have earned a longer break.", "When you forget, nothing is wrong. Bring the card back tomorrow and let it start again.", "Five minutes is plenty. The people who keep this up for years do a little each morning and never try to clear the deck."],
  calm: ["What a calm interface removes", "Every badge asks for attention that the text should have had. One badge is a signal. Ten are weather.", "Remove one thing a week and see who notices. Most of the time it will be nobody, and the page will read a little better.", "Calm is not the same as empty. A calm screen still tells you where you are, what is new, and how to leave."],
  book: ["Keeping a commonplace book", "Copying a line by hand is a slow way to agree or argue with it. By the last word you know which.", "Readers have kept these books for centuries. They mixed recipes with sermons and prices with poems, and the mixing was the point.", "Give yours loose headings and let them drift. In a year the headings will tell you what you have been thinking about."],
  margin: ["How to argue with a margin", "A margin is a place to answer back. Underlining says a line matters. A note says why, or why not.", "Write the objection first. If the author answers it two pages on, you have learned something about both of you."],
  walk: ["The walk that finishes the paragraph", "Leave the desk with one sentence unfinished. Somewhere around the second corner the ending turns up.", "It helps to carry nothing. If the thought is still there when you get home, it was worth writing down."],
};
const url = k => `https://example.com/${k}`;
// Simple drawn pictures, standing in for the photos real feeds carry.
const pic = (bg, shapes) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="${bg}"/>${shapes}</svg>`)}`;
const PICS = {
  less: pic("#C6BDEB", '<rect x="96" y="104" width="128" height="22" rx="4" fill="#1D4A44"/><rect x="108" y="80" width="112" height="22" rx="4" fill="#FCFBF7"/><rect x="92" y="56" width="120" height="22" rx="4" fill="#C9553A"/><rect y="126" width="320" height="54" fill="#A99BE0"/>'),
  book: pic("#BFD8E8", '<path d="M160 58c-26-16-58-16-84-8v82c26-8 58-8 84 8 26-16 58-16 84-8V50c-26-8-58-8-84 8z" fill="#FCFBF7"/><path d="M160 58v82" stroke="#2B4B7E" stroke-width="4"/><path d="M96 74h44M96 92h44M96 110h30M180 74h44M180 92h36" stroke="#2B4B7E" stroke-width="5" stroke-linecap="round"/>'),
  walk: pic("#A8D5BA", '<circle cx="236" cy="52" r="24" fill="#F2C462"/><path d="M0 130c60-50 110-40 160-10s110 20 160-20v80H0z" fill="#1D4A44"/><path d="M120 180c20-30 60-30 50-60" stroke="#FCFBF7" stroke-width="10" fill="none" stroke-linecap="round"/>'),
};
const html = k => A[k].slice(1).map(p => p.startsWith("## ") ? `<h2>${p.slice(3)}</h2>` : `<p>${p}</p>`).join("");
const item = (k, h) => ({ title: A[k][0], url: url(k), description: A[k][1], fullText: A[k].slice(1).join("\n\n"), date: ago(h), author: "", image: PICS[k] || null });
const FEEDS = {
  "https://example.com/slow-desk.xml": { title: "The Slow Desk", items: [item("notecard", 1), item("walk", 200)] },
  "https://example.com/margin-notes.xml": { title: "Margin Notes", items: [item("less", 2), item("margin", 27)] },
  "https://example.com/field.xml": { title: "Field and Method", items: [item("review", 3)] },
  "https://example.com/small-tools.xml": { title: "Small Tools", items: [item("calm", 5)] },
  "https://example.com/long-view.xml": { title: "The Long View", items: [item("book", 26)] },
};
const feeds = Object.entries(FEEDS).map(([u, f]) => ({ id: id(), url: u, name: f.title, type: "rss" }));
const card = (k, passage, note, tags, color, h) => ({ id: id(), article_url: url(k), article_title: A[k][0], passage, note, tags, color, created_at: ago(h) });
const cards = [
  card("notecard", "A box of cards makes you decide what each idea is for before you file it.", "Filing is the first review. If I can’t name a theme, I haven’t understood it yet.", ["craft"], "blue", 1),
  card("notecard", "Saving feels like learning, so we stop there.", null, ["memory"], "yellow", 1),
  card("review", "Return to an idea just as it starts to fade, and it stays longer.", "Good rule for people too. Call when you start to wonder how they are.", ["memory"], "yellow", 30),
  card("calm", "Every badge asks for attention that the text should have had.", "Check the home screen for this. Four badges before breakfast.", ["attention"], "green", 40),
  card("margin", "Write the objection first.", "", ["craft/writing"], "blue", 50),
  card("walk", "It helps to carry nothing.", null, [], "purple", 90),
];
const notes = [
  { id: id(), title: "Ask Sam", body: "Ask Sam how the reading group picks its next book. Votes, or one person each month?", tags: ["reading"], created_at: ago(4), updated_at: ago(4) },
  { id: id(), title: "Attention", body: "Attention is what I pay. Interest is what comes back.", tags: ["attention"], created_at: ago(28), updated_at: ago(28) },
];
let saved = [{ url: url("walk"), title: A.walk[0], source: "The Slow Desk", saved_at: ago(100) }];
const readSet = new Set();

export const isDemo = true;
export const getUser = async () => ({ id: "demo", email: "sample@example.com", app_metadata: { plan: "pro" } });
export const onAuthChange = () => ({ data: { subscription: { unsubscribe() {} } } });
const none = async () => {};
export { none as signInWithGitHub, none as signInWithGoogle, none as signInWithMagicLink, none as signOut, none as addToHistory, none as upsertHighlightReview, none as setReadingProgress };
export const getFeeds = () => later(feeds);
export const addFeed = async (_, f) => ({ id: id(), ...f });
export const deleteFeed = none;
export const getReadUrls = async () => new Set(readSet);
export const markRead = async (_, u) => { readSet.add(u); };
export const markUnread = async (_, u) => { readSet.delete(u); };
export const markAllRead = async (_, urls) => { urls.forEach(u => readSet.add(u)); };
export const getReadLater = () => later(saved);
export const addReadLater = none;
export const removeReadLater = none;
export const getAllHighlights = () => later(cards);
export const addHighlight = async (_, h) => ({ id: id(), created_at: ago(0), ...h });
export const updateHighlight = none;
export const deleteHighlight = none;
export const getHighlightReviews = () => later([{ highlight_id: cards[5].id, ease: 2.6, interval: 6, next_review: "2999-01-01" }]);
export const getAllProgress = async () => ({ [url("notecard")]: 45, [url("review")]: 20 });
export const fetchRSSFeed = async u => { if (!FEEDS[u]) throw new Error("not a feed"); return later(FEEDS[u]); };
export const discoverFeed = async () => { throw new Error("This preview uses sample data, so it can't add real feeds."); };
export const fetchArticleContent = async u => {
  const k = Object.keys(A).find(x => url(x) === u);
  return later({ title: A[k][0], url: u, bodyText: A[k].slice(1).join("\n\n"), bodyHtml: html(k), image: null });
};
export const getNotes = () => later(notes);
export const addNote = async (_, n) => ({ id: id(), created_at: ago(0), updated_at: ago(0), ...n });
export const updateNote = async (nid, patch) => ({ ...notes.find(n => n.id === nid), id: nid, ...patch, updated_at: ago(0) });
export const deleteNote = none;
export const isMissingTable = () => false;
