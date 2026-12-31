/**
 * Feedbox CORS Proxy + AI Summarizer — Cloudflare Worker
 * ────────────────────────────────────────────────────────
 * Two endpoints:
 *   GET  ?url=...        → CORS proxy for RSS feeds
 *   POST /summarize      → AI article summary (Claude Haiku or GPT-4o-mini)
 *
 * Secrets (set via `wrangler secret put` or Dashboard):
 *   ANTHROPIC_API_KEY    → for Claude Haiku summarization
 *   OPENAI_API_KEY       → for GPT-4o-mini summarization
 *   SUPABASE_URL, SUPABASE_ANON_KEY → verify the caller's Supabase session on POST routes
 *                          (fails closed; set ALLOW_UNAUTHENTICATED=true to disable, not recommended)
 *
 * Free tier: 100,000 requests/day, 10ms CPU/request — plenty for RSS.
 *
 * Deploy:
 *   1. npx wrangler login
 *   2. npx wrangler secret put ANTHROPIC_API_KEY
 *   3. npx wrangler secret put OPENAI_API_KEY   (optional, for GPT-4o-mini)
 *   4. npx wrangler deploy
 *   OR paste into Cloudflare Dashboard → Workers → Create Worker
 *
 * After deploy, set VITE_PROXY_URL=https://feedbox-proxy.<your-subdomain>.workers.dev
 * in your GitHub repo secrets and .env.local
 */

import { isPrivateHost, authenticate, authenticateCached, consumeQuota, fetchPublic, isAllowedContent, rateLimited } from "./security.js";

const ALLOWED_ORIGIN = "https://rss.brainbits.us"; // your app domain
const ALLOWED_ORIGINS = [ALLOWED_ORIGIN, "http://localhost:5173", "http://localhost:4173"];
const MAX_PROXY_BYTES = 10 * 1024 * 1024;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const url = new URL(request.url);

    // ── CORS preflight ───────────────────────────────────────
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders(origin) });
    }

    // ── AI routes require a signed-in Feedbox user ───────────
    if (request.method === "POST" && ["/summarize", "/ask", "/tags"].includes(url.pathname)) {
      let auth = await authenticate(request, env);
      // Checked before the quota so a burst does not use up the day's allowance.
      if (auth.ok && rateLimited(request.headers.get("Authorization"))) {
        auth = { ok: false, status: 429, error: "Too many requests. Try again in a minute." };
      }
      if (auth.ok) auth = await consumeQuota(request, env, fetch, url.pathname === "/summarize");
      if (!auth.ok) {
        return new Response(JSON.stringify({ error: auth.error }), {
          status: auth.status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
        });
      }
    }

    // ── Route: POST /summarize ───────────────────────────────
    if (request.method === "POST" && url.pathname === "/summarize") {
      return handleSummarize(request, env, origin);
    }

    // ── Route: POST /ask ────────────────────────────────────
    if (request.method === "POST" && url.pathname === "/ask") {
      return handleAsk(request, env, origin);
    }

    // ── Route: POST /tags ───────────────────────────────────
    if (request.method === "POST" && url.pathname === "/tags") {
      return handleTags(request, env, origin);
    }

    // ── Route: GET ?url= (CORS proxy) ───────────────────────
    if (request.method === "GET") {
      // The proxy is only for signed-in users of the app.
      if (!ALLOWED_ORIGINS.includes(origin)) {
        return new Response("Forbidden", { status: 403 });
      }
      const auth = await authenticateCached(request, env);
      if (!auth.ok) {
        return new Response(auth.error, { status: auth.status, headers: corsHeaders(origin) });
      }
      return handleProxy(request, env, origin, url);
    }

    return new Response("Method not allowed", { status: 405, headers: corsHeaders(origin) });
  },
};

// ── Shared prompts ────────────────────────────────────────────
const PROMPTS = {
  keypoints: `Summarize the following article in 3–5 clear bullet points. Write in plain text only — no markdown, no asterisks, no bold. Each bullet must start with "•" and be a complete, insightful sentence.`,
  brief:     `Give a 1–2 sentence TL;DR of the following article. Write in plain text only — no markdown, no formatting.`,
  detailed:  `Summarize the following article in 6–8 detailed bullet points covering all key ideas, data, and conclusions. Write in plain text only. Each bullet must start with "•" and be a complete sentence.`,
};

// ── AI Summarizer ─────────────────────────────────────────────
async function handleSummarize(request, env, origin) {
  const headers = corsHeaders(origin);

  // Parse request body
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid JSON body" }),
      { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }

  const { text, title, style = "keypoints", provider = "anthropic" } = body;
  if (!text) {
    return new Response(
      JSON.stringify({ error: "Missing 'text' field" }),
      { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }

  if (provider === "openai") {
    return handleOpenAISummarize(env, origin, headers, text, title, style);
  }
  return handleAnthropicSummarize(env, origin, headers, text, title, style);
}

async function handleAnthropicSummarize(env, origin, headers, text, title, style) {
  if (!env.ANTHROPIC_API_KEY) {
    return new Response(
      JSON.stringify({ error: "ANTHROPIC_API_KEY not configured on worker" }),
      { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }

  const prompt = PROMPTS[style] || PROMPTS.keypoints;
  const maxTokens = style === "detailed" ? 1500 : 800;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: maxTokens,
        messages: [{
          role: "user",
          content: `You are a reading assistant. ${prompt}\n\nTitle: "${String(title || "Untitled").slice(0, 300)}"\n\nArticle:\n${String(text).slice(0, 6000)}`,
        }],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return new Response(
        JSON.stringify({ error: data.error?.message || "Anthropic API error" }),
        { status: 502, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    const summary = data.content?.[0]?.text || "Could not generate summary.";
    return new Response(
      JSON.stringify({ summary }),
      { status: 200, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `Anthropic summarization failed: ${err.message}` }),
      { status: 502, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }
}

async function handleOpenAISummarize(env, origin, headers, text, title, style) {
  if (!env.OPENAI_API_KEY) {
    return new Response(
      JSON.stringify({ error: "OPENAI_API_KEY not configured on worker" }),
      { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }

  const prompt = PROMPTS[style] || PROMPTS.keypoints;
  const maxTokens = style === "detailed" ? 1500 : 800;

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: "You are a reading assistant." },
          { role: "user", content: `${prompt}\n\nTitle: "${String(title || "Untitled").slice(0, 300)}"\n\nArticle:\n${String(text).slice(0, 6000)}` },
        ],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return new Response(
        JSON.stringify({ error: data.error?.message || "OpenAI API error" }),
        { status: 502, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    const summary = data.choices?.[0]?.message?.content || "Could not generate summary.";
    return new Response(
      JSON.stringify({ summary }),
      { status: 200, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: `OpenAI summarization failed: ${err.message}` }),
      { status: 502, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }
}

// ── Ask a question about an article ───────────────────────────
async function handleAsk(request, env, origin) {
  const headers = corsHeaders(origin);
  let body;
  try { body = await request.json(); } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } });
  }
  const { text, title, question } = body;
  if (!text || !question) {
    return new Response(JSON.stringify({ error: "Missing 'text' or 'question'" }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } });
  }
  if (!env.ANTHROPIC_API_KEY) {
    return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY not configured on worker" }), { status: 500, headers: { ...headers, "Content-Type": "application/json" } });
  }
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 300,
        messages: [{ role: "user", content: `Answer this question about the article concisely (2–4 sentences). Question: "${String(question).slice(0, 500)}"\n\nTitle: "${String(title || "Untitled").slice(0, 300)}"\n\nArticle:\n${String(text).slice(0, 6000)}` }],
      }),
    });
    const data = await response.json();
    if (!response.ok) return new Response(JSON.stringify({ error: data.error?.message || "Anthropic error" }), { status: 502, headers: { ...headers, "Content-Type": "application/json" } });
    return new Response(JSON.stringify({ answer: data.content?.[0]?.text || "No answer found." }), { status: 200, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: `Ask failed: ${err.message}` }), { status: 502, headers: { ...headers, "Content-Type": "application/json" } });
  }
}

// ── Suggest tags for an article ────────────────────────────────
async function handleTags(request, env, origin) {
  const headers = corsHeaders(origin);
  let body;
  try { body = await request.json(); } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } });
  }
  const { text, title } = body;
  if (!text) return new Response(JSON.stringify({ tags: [] }), { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
  if (!env.ANTHROPIC_API_KEY) return new Response(JSON.stringify({ tags: [] }), { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 60,
        messages: [{ role: "user", content: `Suggest 3–5 concise tags for this article. Tags must be lowercase, 1–3 words, specific topics. Return ONLY a comma-separated list of tags, nothing else.\n\nTitle: "${String(title || "").slice(0, 300)}"\n\nArticle:\n${String(text).slice(0, 2000)}` }],
      }),
    });
    const data = await response.json();
    if (!response.ok) return new Response(JSON.stringify({ tags: [] }), { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
    const raw = data.content?.[0]?.text || "";
    const tags = raw.split(",").map(t => t.trim().toLowerCase().replace(/^["'\s]+|["'\s]+$/g, "")).filter(t => t.length > 1 && t.length < 40).slice(0, 5);
    return new Response(JSON.stringify({ tags }), { status: 200, headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return new Response(JSON.stringify({ tags: [] }), { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
  }
}

// ── CORS Proxy ────────────────────────────────────────────────
async function handleProxy(request, env, origin, url) {
  const target = url.searchParams.get("url");

  if (!target) {
    return new Response("Missing ?url= parameter", { status: 400 });
  }

  // Validate target URL
  let targetUrl;
  try {
    targetUrl = new URL(target);
  } catch {
    return new Response("Invalid URL", { status: 400 });
  }

  // Only allow http/https
  if (!["http:", "https:"].includes(targetUrl.protocol)) {
    return new Response("Only http/https allowed", { status: 400 });
  }

  // Block private/internal IPs (SSRF protection)
  if (isPrivateHost(targetUrl.hostname)) {
    return new Response("Private addresses not allowed", { status: 400 });
  }

  // Fetch the target
  try {
    const response = await fetchPublic(targetUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; Feedbox/1.0; +https://rss.brainbits.us)",
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, */*",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(10000),
    });

    const contentType = response.headers.get("Content-Type") || "";
    if (Number(response.headers.get("Content-Length")) > MAX_PROXY_BYTES) {
      return new Response("Response too large", { status: 502, headers: corsHeaders(origin) });
    }
    const body = await response.text();
    if (body.length > MAX_PROXY_BYTES) {
      return new Response("Response too large", { status: 502, headers: corsHeaders(origin) });
    }

    if (!isAllowedContent(contentType, body)) {
      return new Response("Unsupported content type", { status: 415, headers: corsHeaders(origin) });
    }

    if (!body.trim()) {
      return new Response("Empty response from target", { status: 502 });
    }

    return new Response(body, {
      status: response.status,
      headers: {
        ...corsHeaders(origin),
        "Content-Type": contentType || "text/plain; charset=utf-8",
        "Cache-Control": response.ok ? "private, max-age=300" : "no-store",
        "X-Proxied-By": "feedbox-worker",
        // Proxied pages must never run as content of this origin.
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
      },
    });
  } catch (err) {
    const msg = err.name === "TimeoutError"
      ? "Target timed out after 10s"
      : `Fetch failed: ${err.message}`;
    return new Response(msg, {
      status: 502,
      headers: corsHeaders(origin),
    });
  }
}

// ── CORS headers ──────────────────────────────────────────────
function corsHeaders(origin) {
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
