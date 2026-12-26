// Turning article HTML into plain, safe blocks, and finding sentences and highlights in them.
export const squash = s => String(s || "").replace(/\s+/g, " ").trim();

const BLOCKS = "h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,img";

// Reads text out of an inert document. No article HTML is ever put on the page.
export function blocksFromHtml(html, title = "") {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out = [];
  const taken = new Set();
  for (const el of doc.body.querySelectorAll(BLOCKS)) {
    let p = el.parentElement, inside = false;
    while (p) { if (taken.has(p)) { inside = true; break; } p = p.parentElement; }
    if (el.tagName === "IMG") {
      const src = el.getAttribute("src") || "";
      if (/^https?:\/\//.test(src)) out.push({ type: "img", src, alt: squash(el.getAttribute("alt")) });
      continue;
    }
    if (inside) continue;
    if (el.tagName === "BLOCKQUOTE" && el.querySelector("p")) {
      taken.add(el);
      el.querySelectorAll("p").forEach(q => { const t = squash(q.textContent); if (t) out.push({ type: "quote", text: t }); });
      continue;
    }
    if (el.tagName === "LI" && el.querySelector("ul,ol")) continue;
    const text = squash(el.textContent);
    if (!text) continue;
    taken.add(el);
    const type = /^H\d$/.test(el.tagName) ? "head" : el.tagName === "LI" ? "item" : el.tagName === "BLOCKQUOTE" ? "quote" : "p";
    out.push({ type, text });
  }
  if (out[0]?.type === "head" && out[0].text.toLowerCase() === squash(title).toLowerCase()) out.shift();
  return out;
}

export function blocksFromText(text) {
  return String(text || "").split(/\n\s*\n|\r\n\r\n/).map(squash).filter(Boolean).map(t => ({ type: "p", text: t }));
}

const textLength = blocks => blocks.reduce((n, b) => n + (b.text?.length || 0), 0);

export function articleBlocks({ bodyHtml, bodyText, title }) {
  const fromHtml = blocksFromHtml(bodyHtml, title);
  // Pages built from bare <div>s lose text above; use the plain text when that happens.
  return textLength(fromHtml) >= squash(bodyText).length * 0.6 && textLength(fromHtml) ? fromHtml : blocksFromText(bodyText);
}

export function splitSentences(text) {
  let parts;
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    parts = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)].map(s => s.segment);
  } else {
    parts = text.match(/[^.!?]+[.!?]*["”’)]*\s*|[.!?]+\s*/g) || [text];
  }
  // Some voices cut out partway through a very long sentence, so those are split at a space.
  parts = parts.flatMap(p => (p.length > 320 ? p.match(/[\s\S]{1,260}(?:\s+|$)|\S+/g) : [p]));
  let at = 0;
  return parts.map(p => { const r = { start: at, end: at + p.trimEnd().length }; at += p.length; return r; }).filter(r => r.end > r.start);
}

// Flat list of every sentence in reading order.
export function indexSentences(blocks) {
  return blocks.flatMap((b, block) => (b.text ? splitSentences(b.text).map(r => ({ ...r, block, text: b.text.slice(r.start, r.end) })) : []));
}

// Where each highlight falls in a block. A passage across paragraphs is matched piece by piece.
export function highlightRanges(text, highlights) {
  const out = [];
  for (const h of highlights) {
    for (const piece of String(h.passage || "").split(/\n+/).map(squash).filter(Boolean)) {
      const start = text.indexOf(piece);
      if (start !== -1) { out.push({ start, end: start + piece.length, highlight: h }); continue; }
      if (text.length > 20 && piece.includes(text)) out.push({ start: 0, end: text.length, highlight: h });
    }
  }
  return out;
}

// Cuts a block into runs that each have one sentence, highlight and spoken-word state.
export function segmentBlock(text, sentences, marks, word) {
  const cuts = new Set([0, text.length]);
  const all = [...sentences, ...marks, ...(word ? [word] : [])];
  all.forEach(r => { cuts.add(r.start); cuts.add(Math.min(r.end, text.length)); });
  const pts = [...cuts].sort((a, b) => a - b);
  const has = (r, a) => r.start <= a && a < r.end;
  return pts.slice(0, -1).map((a, i) => ({
    text: text.slice(a, pts[i + 1]),
    sentence: sentences.find(s => has(s, a))?.index ?? -1,
    highlight: marks.find(m => has(m, a))?.highlight ?? null,
    word: !!word && has(word, a),
  }));
}

export const countMinutes = blocks => Math.max(1, Math.round(blocks.reduce((n, b) => n + (b.text ? b.text.split(" ").length : 0), 0) / 230));
