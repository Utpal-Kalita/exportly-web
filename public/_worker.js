// site/config.mjs
var ORIGIN = "https://exportly.pages.dev";
var CONTACT = "utpaltech2003@gmail.com";
var REDIRECTS = {
  "/chatgpt-to-docx": "/chatgpt-to-word",
  // the same thing under another name
  "/chatgpt-to-ebook": "/ai-to-ebook",
  "/blog": "/guides",
  "/resources": "/guides"
};

// functions/_lib/http.js
var HttpError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
  });
}
function post(handler) {
  return async (request, env) => {
    if (request.method !== "POST") return json({ error: "Use POST." }, 405);
    const from = request.headers.get("sec-fetch-site");
    if (from && from !== "same-origin") return json({ error: "Use this from the Exportly page." }, 403);
    try {
      if (Number(request.headers.get("content-length")) > 1e4) throw new HttpError(413, "That request is too large.");
      let body;
      try {
        body = await request.json();
      } catch (err) {
        throw new HttpError(400, "Send JSON.");
      }
      return await handler(body || {}, env);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Something went wrong." }, 500);
    }
  };
}
function limited(most, handler) {
  let counts = /* @__PURE__ */ new Map();
  let since = 0;
  return (request, env) => {
    const from = request.headers.get("cf-connecting-ip");
    if (Date.now() - since > 6e4) {
      counts = /* @__PURE__ */ new Map();
      since = Date.now();
    }
    if (from) counts.set(from, (counts.get(from) || 0) + 1);
    return counts.get(from) > most ? json({ error: "That was a lot of requests. Wait a minute and try again." }, 429) : handler(request, env);
  };
}

// functions/_lib/feedback.js
var TOPICS = { question: "Question", problem: "Problem", feedback: "Feedback" };
var MAX_MESSAGE = 2e3;
async function sendFeedback({ topic, message, email, website }, env = {}) {
  if (website) return { sent: true };
  const text = typeof message === "string" ? message.trim() : "";
  const from = typeof email === "string" ? email.trim() : "";
  if (!text) throw new HttpError(400, "Write a message first.");
  if (text.length > MAX_MESSAGE) throw new HttpError(400, `The message can have up to ${MAX_MESSAGE} characters.`);
  if (from && !/^[^\s@<>,;:"]{1,64}@[^\s@<>,;:"]+\.[^\s@<>,;:".]{2,}$/.test(from)) throw new HttpError(400, "Check the email address.");
  const subject = `Exportly: ${Object.hasOwn(TOPICS, topic) ? TOPICS[topic] : TOPICS.feedback}`;
  if (!env.RESEND_API_KEY) throw new HttpError(503, "The form cannot send messages at the moment.");
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: "Exportly <onboarding@resend.dev>", to: [CONTACT], subject, text: `${text}

Reply to: ${from || "no address given"}`, ...from && { reply_to: from } }),
      signal: AbortSignal.timeout(1e4)
    });
  } catch (err) {
    throw new HttpError(502, "The message could not be sent.");
  }
  if (!response.ok) {
    console.error("Resend answered", response.status);
    throw new HttpError(502, "The message could not be sent.");
  }
  return { sent: true };
}

// src/document/chart.js
var DRAWN = ["bar", "line", "area", "pie"];
var words = (value) => typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ") : "";
var NUMBER = new Intl.NumberFormat("en", { maximumFractionDigits: 6 });
var amount = (value, { prefix, suffix }) => value === null ? "" : `${value < 0 ? "−" : ""}${prefix}${NUMBER.format(Math.abs(value))}${suffix}`;
function readChart(content) {
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch (err) {
      return null;
    }
  }
  const { chartType, xKey, series, data, meta } = content || {};
  if (typeof chartType !== "string" || typeof xKey !== "string" || !Array.isArray(series) || !Array.isArray(data)) return null;
  if (!series.length || series.length > 12 || !data.length || data.length > 1e3 || [...series, ...data].some((entry) => !entry || typeof entry !== "object")) return null;
  const read = series.map(({ dataKey, label, valuePrefix, valueSuffix }) => ({
    label: words(label) || words(dataKey),
    prefix: words(valuePrefix),
    suffix: words(valueSuffix),
    values: data.map((row) => typeof row[dataKey] === "number" && Number.isFinite(row[dataKey]) ? row[dataKey] : null)
  }));
  if (read.some(({ values }) => values.every((value) => value === null))) return null;
  const type = chartType.toLowerCase();
  const round = type !== "pie" || read.length === 1 && read[0].values.every((value) => value === null || value >= 0) && read[0].values.some((value) => value > 0) && data.length <= 12;
  return { type, description: words(meta && (meta.title || meta.description)), labels: data.map((row) => words(row[xKey])), series: read, drawn: DRAWN.includes(type) && round };
}
function chartTable(chart) {
  const row = (cells) => `| ${cells.map((cell) => cell.replace(/\\/g, "\\\\").replace(/\|/g, "\\|")).join(" | ")} |`;
  const lines = [row(["", ...chart.series.map(({ label }) => label)]), row(["---", ...chart.series.map(() => "---:")])];
  chart.labels.forEach((label, i) => lines.push(row([label, ...chart.series.map((entry) => amount(entry.values[i], entry))])));
  return `${chart.description ? `*${chart.description.replace(/([\\*_`[\]])/g, "\\$1")}*

` : ""}${lines.join("\n")}`;
}
function chartSource(content) {
  const chart = readChart(content);
  if (!chart) return null;
  if (!chart.drawn) return chartTable(chart);
  const text = JSON.stringify(typeof content === "string" ? JSON.parse(content) : content);
  const fence = "`".repeat(Math.max(3, ...(text.match(/`+/g) || []).map((run) => run.length + 1)));
  return `${fence}chart
${text}
${fence}`;
}

// src/import/chatgpt.js
function stripMarkers(text) {
  return text.replace(/ ?\ue200([^\ue200\ue201]*)\ue201/g, (whole, body) => {
    const [kind, first = ""] = body.split("");
    if (kind === "image_group") return `

${NO_PICTURES}

`;
    let label = kind === "url" ? first : "";
    if (kind === "entity") {
      try {
        label = String(JSON.parse(first)[1] || "");
      } catch (err) {
        label = "";
      }
    }
    return label && (whole[0] === " " ? " " : "") + label;
  }).replace(/[\ue200-\ue202]/g, "");
}
function cleanText(text) {
  return stripMarkers(String(text || "")).replace(/\r\n/g, "\n");
}
var NO_CHART = "[Chart not included: ChatGPT did not hand over its data.]";
var NO_IMAGE = "[Image not included: ChatGPT does not hand it over with the conversation.]";
var NO_PICTURES = "[Pictures from the web not included: ChatGPT does not hand over their addresses.]";
var hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch (err) {
    return "";
  }
};
function picture(found, words2) {
  const { thumbnail_url: small, content_url: full, url, image_search_query: query, title } = found && found.image_result || found || {};
  const address = [small, full].find((entry) => /^https:\/\/[^\s"<>()]+$/.test(entry));
  if (!address) return null;
  const site = hostOf(url);
  const plain = String(words2 || query || found && found.image_search_query || title || "").replace(/[[\]<>"\\*_`\s]+/g, " ").trim();
  return `![${[plain, site && `(${site})`].filter(Boolean).join(" ")}](${address}${address.includes("#") ? "" : "#photo"})`;
}
function placePictures(text, metadata) {
  const results = metadata.model_dil_v2?.appData?.opGenui?.componentResults || {};
  const signs = Array.from(text);
  const tags = (Array.isArray(metadata.genui_components) ? metadata.genui_components : []).filter((entry) => entry && Number.isInteger(entry.start_index)).sort((a, b) => b.start_index - a.start_index);
  for (const { start_index: from, end_index: to, component_resolution_id: id, safe_urls: safe } of tags) {
    const tag = signs.slice(from, to).join("");
    if (!/^<[A-Z]\w*\b[\s\S]*>$/.test(tag)) continue;
    if (/^<Chart\b/.test(tag)) {
      const source = chartSource((/\bcontent=\{(\{[\s\S]*\})\}/.exec(tag) || [])[1]);
      signs.splice(from, to - from, `

${source || NO_CHART}

`);
      continue;
    }
    const query = (/\bquery="([^"]*)"/.exec(tag) || [])[1];
    const addresses = (Array.isArray(safe) ? safe : []).map((entry) => entry && entry.url).filter((url) => typeof url === "string");
    const copies = addresses.filter((url) => hostOf(url) === "images.openai.com");
    const shown = results[id]?.state?.images;
    const found = (Array.isArray(shown) ? shown : []).map((entry) => picture(entry, query)).filter(Boolean);
    if (!found.length) found.push(picture({ thumbnail_url: copies[copies.length - 1], url: addresses.find((url) => !copies.includes(url)) }, query));
    if (found[0]) signs.splice(from, to - from, `
${found.join("\n\n")}
`);
  }
  let out = signs.join("");
  for (const entry of Array.isArray(metadata.content_references) ? metadata.content_references : []) {
    if (!entry || entry.type !== "image_group" || !entry.matched_text) continue;
    const found = (Array.isArray(entry.images) ? entry.images : []).map((image) => picture(image)).filter(Boolean);
    if (found.length) out = out.replace(entry.matched_text, () => `

${found.join("\n\n")}

`);
  }
  return out;
}
function messageText(message) {
  const content = message && message.content || {};
  if (Array.isArray(content.parts)) {
    if (content.parts.length === 1 && typeof content.parts[0] === "string") return placePictures(content.parts[0], message.metadata || {});
    return content.parts.map((part) => {
      if (typeof part === "string") return part;
      if (!part || typeof part !== "object") return "";
      if (part.content_type === "image_asset_pointer") return NO_IMAGE;
      if (typeof part.text === "string") return part.text;
      return `[Content not included: ${String(part.content_type || "unknown type").replace(/_/g, " ")}.]`;
    }).filter(Boolean).join("\n\n");
  }
  return typeof content.text === "string" ? content.text : "";
}
function readMessage(message) {
  const role = message && message.author && message.author.role;
  const metadata = message && message.metadata || {};
  if (!role || role === "system" || metadata.is_visually_hidden_from_conversation) return {};
  const type = message.content && message.content.content_type;
  if (role === "tool") {
    const parts = message.content && message.content.parts || [];
    const images = parts.filter((part) => part && part.content_type === "image_asset_pointer").length;
    return images ? { role: "assistant", text: Array(images).fill(NO_IMAGE).join("\n\n") } : { skipped: true };
  }
  if (type === "thoughts" || type === "reasoning_recap") return { skipped: true };
  if (role === "assistant" && message.recipient && message.recipient !== "all") {
    const canvas = /^canmore\.create/.test(message.recipient) && readCanvas(messageText(message));
    return canvas ? { role, text: canvas } : { skipped: true };
  }
  const files = role === "user" ? (metadata.attachments || []).map((file) => file && file.name).filter((name) => typeof name === "string") : [];
  const text = [...files.map((name) => `[Attached file, not included: ${name}]`), cleanText(messageText(message)).trim()].filter(Boolean).join("\n\n");
  return { role: role === "user" ? "user" : "assistant", text };
}
function readCanvas(text) {
  try {
    const { name, type, content } = JSON.parse(text);
    if (typeof content !== "string") return null;
    const code = /^code\/([\w+#-]+)/.exec(type || "");
    const fence = "`".repeat(Math.max(3, ...(content.match(/`+/g) || []).map((run) => run.length + 1)));
    return `## ${name || "Canvas"}

${code ? `${fence}${code[1]}
${content}
${fence}` : content}`;
  } catch (err) {
    return null;
  }
}
function collect(messages, tidy = (text) => text) {
  const turns = [];
  let skipped = 0;
  for (const message of messages) {
    const read = readMessage(message);
    if (read.skipped) skipped++;
    const widgets = message?.metadata?.genui_components?.length;
    const text = read.text && (widgets ? stripWidgets : tidy)(read.text).trim();
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === read.role) last.text += "\n\n" + text;
    else turns.push({ role: read.role, text });
  }
  const notices = skipped ? ["ChatGPT’s working steps (searches, code runs, reasoning) are not part of the document."] : [];
  return { turns, notices };
}
var SILENT = /^(?:Icon|Spacer|Button|Divider|Link)$/;
function stripWidgets(text) {
  const protectedLinks = [];
  const hasWidgets = /<(box|row|col|column|stack|badge|card|widget|section|grid|text)\b/.test(text);
  let working = String(text).replace(/<(https?:\/\/[^>\s]+)>|(?<!`)`[^`\n]+`(?!`)/g, (whole) => {
    protectedLinks.push(whole);
    return "\0LINK" + (protectedLinks.length - 1) + "\0";
  });
  const lines = working.split("\n");
  let fence = null;
  const out = lines.map((line) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      if (marker && line.trim().indexOf(fence) === 0) fence = null;
      return line;
    }
    if (marker) {
      fence = marker[1];
      return line;
    }
    if (!hasWidgets && !line.includes("<")) return line;
    return line.replace(/<Link\b[^>]*title="([^"]*)"[^>]*\/>/g, "$1").replace(/<AsyncImage\b[^>]*>/g, (tag) => {
      const read = (name) => (new RegExp(`\\b${name}="([^"]*)"`).exec(tag) || ["", ""])[1];
      return read("src") ? `
![${read("alt")}](${read("src")})
` : `
${NO_IMAGE}
`;
    }).replace(/<(divider|br)\b[^>]*\/?>/g, "\n").replace(/<\/?(box|row|col|column|stack|badge|text|title|card|widget|section|grid)\b[^>]*>/g, "\n").replace(/<([A-Z]\w*)(?:\s[^<>]*)?\/>/g, (tag, kind) => SILENT.test(kind) ? "" : `
${/chart|graph|plot/i.test(kind) ? NO_CHART : "[Part of this answer not included: ChatGPT draws it on its own page.]"}
`).replace(/<[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?\/>/g, "").replace(/<\/?[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?>/g, "").split("\n").map((piece) => piece.replace(/[ \t]{2,}/g, " ").trim()).join("\n");
  }).join("\n");
  working = out.replace(/\n{3,}/g, "\n\n");
  return working.replace(/\u0000LINK(\d+)\u0000/g, (whole, index) => protectedLinks[Number(index)]);
}
function docFromPostShare(json2, sourceUrl) {
  const post2 = json2 && json2.post || {};
  const { turns, notices } = collect((post2.attachments || []).flatMap((attachment) => attachment && attachment.messages || []), stripWidgets);
  const title = cleanText(post2.text || post2.og_title || "Shared ChatGPT answer").trim() || "Shared ChatGPT answer";
  return { title: betterTitle(title, turns), source: sourceUrl || `https://chatgpt.com/s/${post2.id || ""}`, messages: turns, notices };
}
function betterTitle(title, turns) {
  if (!/^(?:check out this chat|shared chatgpt answer|chatgpt( conversation)?|new chat)[.!]?$/i.test(title)) return title;
  const heading = turns.filter((turn) => turn.role === "assistant").map((turn) => /^#{1,3}\s+(.{3,120}?)\s*#*$/m.exec(turn.text)).find(Boolean);
  return heading && !/[$\\]/.test(heading[1]) ? heading[1].replace(/[*_`]/g, "") : title;
}
function docFromShare(json2, sourceUrl) {
  const mapping = json2 && json2.mapping || {};
  const order = [];
  const seen = /* @__PURE__ */ new Set();
  const walk = (nodeId) => {
    const node = mapping[nodeId];
    if (!node || seen.has(nodeId)) return;
    seen.add(nodeId);
    order.push(node);
    (node.children || []).slice(-1).forEach(walk);
  };
  if (json2.current_node && mapping[json2.current_node]) {
    const chain = [];
    let cursor = json2.current_node;
    while (cursor && mapping[cursor] && !seen.has(cursor)) {
      chain.unshift(mapping[cursor]);
      seen.add(cursor);
      cursor = mapping[cursor].parent;
    }
    chain.forEach((node) => order.push(node));
  } else {
    walk("client-created-root");
    if (!order.length) Object.keys(mapping).filter((id) => !mapping[mapping[id].parent]).forEach(walk);
  }
  const { turns, notices } = collect(order.map((node) => node.message));
  const title = cleanText(json2.title || "ChatGPT conversation").trim() || "ChatGPT conversation";
  return { title: betterTitle(title, turns), source: sourceUrl, messages: turns, notices };
}

// src/import/gemini.js
var NOT_FOUND = 5;
function readReply(text) {
  for (const line of text.split("\n")) {
    if (!line.startsWith("[[")) continue;
    const reply = JSON.parse(line).find((entry) => Array.isArray(entry) && entry[0] === "wrb.fr");
    if (!reply) continue;
    if (typeof reply[2] === "string") return { share: (JSON.parse(reply[2]) || [])[0] };
    return { error: Array.isArray(reply[5]) ? reply[5][0] : 0 };
  }
  return { error: 0 };
}
var PLACEHOLDER = /^[ \t]*https?:\/\/googleusercontent\.com\/(\w+)\/\d+[ \t]*$/gm;
var clean = (text) => text.replace(/\r\n/g, "\n").replace(PLACEHOLDER, (all, kind) => /image/.test(kind) ? "[Image not included: Gemini does not hand it over with the conversation.]" : "[Part of this answer is not included: Gemini does not hand it over with the conversation.]").replace(/\[cite_start\]|[ \t]?\[cite: ?[\d, ]+\]/g, "").trim();
function docFromGemini(share, source) {
  const messages = [];
  let attached = false;
  for (const turn of Array.isArray(share) && share[1] || []) {
    const [, , asked, answered] = Array.isArray(turn) ? turn : [];
    const question = asked && asked[0] && asked[0][0];
    if (asked && asked[0] && asked[0].slice(1).some((extra) => Array.isArray(extra) && extra.length)) attached = true;
    if (typeof question === "string" && question.trim()) messages.push({ role: "user", text: question.trim() });
    const candidates = answered && Array.isArray(answered[0]) && answered[0] || [];
    const chosen = candidates.find((candidate) => candidate && candidate[0] === answered[3]) || candidates[0];
    const answer = chosen && chosen[1] && chosen[1][0];
    if (typeof answer === "string" && clean(answer)) messages.push({ role: "assistant", text: clean(answer) });
  }
  const title = share && share[2] && share[2][1];
  return {
    title: typeof title === "string" && title.trim() || "Gemini conversation",
    source,
    assistant: "Gemini",
    messages,
    notices: attached ? ["Files you gave to Gemini are not in the shared link, so they are not in the document."] : []
  };
}

// src/import/link.js
function addressIn(text) {
  const found = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']*/i.exec(String(text || ""));
  if (!found) return "";
  const address = found[0].replace(/[).,;:!?\]]+$/, "");
  return /^https?:/i.test(address) ? address : `https://${address}`;
}

// functions/_lib/import.js
var ALLOWED_HOSTS = /* @__PURE__ */ new Set(["chatgpt.com", "www.chatgpt.com", "chat.openai.com"]);
function classifyLink(raw) {
  let url;
  try {
    url = new URL(addressIn(raw));
  } catch (err) {
    return { kind: "garbage" };
  }
  if (url.hostname === "share.gemini.google") {
    const short = url.pathname.match(/^\/([A-Za-z0-9_-]{6,40})\/?$/);
    return short ? { kind: "gemini-short", id: short[1] } : { kind: "garbage" };
  }
  if (url.hostname === "gemini.google.com" || url.hostname === "g.co") {
    const share2 = url.pathname.match(/\/share\/([0-9a-f]{8,64})\/?$/);
    if (share2) return { kind: "gemini", id: share2[1] };
    return { kind: /\/(?:app|gem\/[^/]+)\/[0-9a-f]+/.test(url.pathname) ? "gemini-private" : "garbage" };
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) return { kind: "garbage" };
  const share = url.pathname.match(/\/share\/([A-Za-z0-9-]{8,})/);
  if (share) return { kind: "share", id: share[1] };
  if (/^(?:\/g\/[^/]+)?\/c\/[A-Za-z0-9-]{8,}/.test(url.pathname)) return { kind: "private" };
  const post2 = url.pathname.match(/^\/s\/(t_[A-Za-z0-9]+)/);
  if (post2) return { kind: "postshare", id: post2[1] };
  return { kind: "garbage" };
}
async function fetchJson(path) {
  let response;
  try {
    response = await fetch("https://chatgpt.com/backend-api/share/" + path, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: "application/json"
      },
      signal: AbortSignal.timeout(2e4)
    });
  } catch (err) {
    throw new HttpError(502, "ChatGPT did not answer. Try again, or paste the text instead.");
  }
  if (response.status === 404) throw new HttpError(404, "This share link no longer works. It may have been deleted. Create a new link in ChatGPT, or paste the text instead.");
  if (!response.ok) throw new HttpError(502, `ChatGPT refused that link (${response.status}). Try again later, or paste the text instead.`);
  try {
    return await response.json();
  } catch (err) {
    throw new HttpError(502, "ChatGPT sent something unreadable for that link. Paste the text instead.");
  }
}
var GONE = "This share link no longer works. It may have been deleted. Create a new link in Gemini, or paste the text instead.";
async function askGemini(url, options) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(2e4) });
  } catch (err) {
    throw new HttpError(502, "Gemini did not answer. Try again, or paste the text instead.");
  }
}
async function followShort(id) {
  const response = await askGemini(`https://share.gemini.google/${id}`, { redirect: "manual" });
  const found = classifyLink(response.headers.get("location"));
  if (found.kind !== "gemini") throw new HttpError(404, GONE);
  return found.id;
}
async function readGemini(id) {
  const call = JSON.stringify([[["ujx1Bf", JSON.stringify([null, id, [4]]), null, "generic"]]]);
  const response = await askGemini("https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=ujx1Bf&rt=c", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: new URLSearchParams({ "f.req": call }).toString()
  });
  if (!response.ok) throw new HttpError(502, `Gemini refused that link (${response.status}). Try again later, or paste the text instead.`);
  let reply;
  try {
    reply = readReply(await response.text());
  } catch (err) {
    throw new HttpError(502, "Gemini sent something unreadable for that link. Paste the text instead.");
  }
  if (reply.error === NOT_FOUND) throw new HttpError(404, GONE);
  if (!reply.share) throw new HttpError(502, "Gemini did not hand over that conversation. Try again later, or paste the text instead.");
  return docFromGemini(reply.share, `https://gemini.google.com/share/${id}`);
}
async function importLink(raw) {
  const found = classifyLink(raw);
  if (found.kind === "gemini-private") {
    throw new HttpError(400, "That's a private conversation link. In Gemini choose Share conversation and copy that link, or paste the text instead.");
  }
  if (found.kind.startsWith("gemini")) {
    const shared = await readGemini(found.kind === "gemini-short" ? await followShort(found.id) : found.id);
    if (!shared.messages.length) throw new HttpError(422, "That conversation has no readable messages. Paste the text instead.");
    return shared;
  }
  if (found.kind === "private") {
    throw new HttpError(400, "That's a private conversation link. In ChatGPT choose Share and copy that link, or paste the text instead.");
  }
  if (found.kind === "garbage") {
    throw new HttpError(400, "That doesn't look like a share link from ChatGPT or Gemini. It should start with chatgpt.com/share/, chatgpt.com/s/, gemini.google.com/share/ or share.gemini.google/.");
  }
  const link = found.kind === "share" ? `https://chatgpt.com/share/${found.id}` : `https://chatgpt.com/s/${found.id}`;
  const doc = found.kind === "share" ? docFromShare(await fetchJson(found.id), link) : docFromPostShare(await fetchJson("post/" + found.id), link);
  if (!doc.messages.length) throw new HttpError(422, "That conversation has no readable messages. Paste the text instead.");
  return doc;
}

// src/images.js
var LIMITS = { bytes: 8 * 1024 * 1024, pixels: 5e7, count: 80, total: 60 * 1024 * 1024 };
function checkImageUrl(raw) {
  let url;
  try {
    url = new URL(String(raw));
  } catch (err) {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" || url.port || url.username || url.password || String(raw).length > 4096) return null;
  if (!/^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host)) return null;
  if (/(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/.test(host)) return null;
  if (/(?:^|\.)(?:nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/.test(host)) return null;
  return url;
}
function inspectImage(bytes) {
  if (bytes.length < 26) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (from, length) => String.fromCharCode(...bytes.subarray(from, from + length));
  let found = null;
  if (view.getUint32(0) === 2303741511) found = { type: "image/png", width: view.getUint32(16), height: view.getUint32(20) };
  else if (/^GIF8[79]a$/.test(ascii(0, 6))) found = { type: "image/gif", width: view.getUint16(6, true), height: view.getUint16(8, true) };
  else if (view.getUint16(0) === 65496) {
    for (let at = 2; at + 9 < bytes.length; ) {
      if (bytes[at] !== 255) break;
      const marker = bytes[at + 1];
      if (marker === 255) {
        at++;
        continue;
      }
      if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) {
        found = { type: "image/jpeg", width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
        break;
      }
      at += 2 + view.getUint16(at + 2);
    }
  } else if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP" && bytes.length >= 30) {
    const kind = ascii(12, 4);
    const u24 = (at) => bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16;
    if (kind === "VP8X") found = { width: u24(24) + 1, height: u24(27) + 1 };
    else if (kind === "VP8 ") found = { width: view.getUint16(26, true) & 16383, height: view.getUint16(28, true) & 16383 };
    else if (kind === "VP8L") {
      const bits = view.getUint32(21, true);
      found = { width: (bits & 16383) + 1, height: (bits >>> 14 & 16383) + 1 };
    }
    if (found) found.type = "image/webp";
  }
  return found && found.width && found.height && found.width * found.height <= LIMITS.pixels ? found : null;
}
async function readLimited(response, limit = LIMITS.bytes) {
  if (Number(response.headers.get("content-length")) > limit) return null;
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// functions/worker.js
var ROUTES = {
  "/api/import": limited(20, post(async ({ url }) => json(await importLink(url)))),
  "/api/feedback": limited(5, post(async (body, env) => json(await sendFeedback(body, env)))),
  "/api/image": limited(300, post(async ({ url }) => fetchImage(url)))
};
async function fetchImage(raw) {
  let target = raw;
  for (let hop = 0; hop < 4; hop++) {
    const url = checkImageUrl(target);
    if (!url) throw new HttpError(400, "Its address is not a public web address.");
    let response;
    try {
      response = await fetch(url, { redirect: "manual", headers: { accept: "image/png,image/jpeg,image/gif,image/webp" }, signal: AbortSignal.timeout(1e4) });
    } catch (err) {
      throw new HttpError(502, "Its website did not answer.");
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      try {
        target = new URL(response.headers.get("location"), url).href;
      } catch (err) {
        break;
      }
      continue;
    }
    if (!response.ok) throw new HttpError(502, `Its website answered with error ${response.status}.`);
    const bytes = await readLimited(response);
    if (!bytes) throw new HttpError(413, "It is larger than 8 MB.");
    const image = inspectImage(bytes);
    if (!image) throw new HttpError(415, "It is not a PNG, JPEG, GIF or WebP picture.");
    return new Response(bytes, { headers: { "content-type": image.type, "cache-control": "no-store", "x-content-type-options": "nosniff", "content-disposition": "attachment" } });
  }
  throw new HttpError(502, "Its website redirected too often.");
}
var HEADERS = {
  "content-security-policy": "frame-ancestors 'self'",
  "x-frame-options": "SAMEORIGIN",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "strict-transport-security": "max-age=31536000"
};
var LASTING = [
  [/^\/assets\/app\/.+-[A-Z0-9]{8}\.js$|\.woff2$/, "public, max-age=31536000, immutable"],
  [/^\/assets\/doc\//, "public, max-age=604800"],
  // document fonts, needed again when the connection is gone
  [/^\/(assets\/site\/.+|favicon)\.(webp|png|jpg|svg|ico)$/, "public, max-age=86400"]
];
var worker_default = {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url);
    if (ROUTES[pathname]) return ROUTES[pathname](request, env);
    const moved = REDIRECTS[pathname.replace(/(?<=.)\/$/, "")];
    if (moved) return new Response(null, { status: 301, headers: { location: moved + search } });
    const page = !/\.\w+$/.test(pathname);
    const asMarkdown = page && request.method === "GET" && /\btext\/markdown\b/.test(request.headers.get("accept") || "");
    let response = asMarkdown ? await env.ASSETS.fetch(new Request(new URL(`${pathname === "/" ? "/index" : pathname.replace(/\/$/, "")}.md`, request.url))) : null;
    if (!response?.ok) response = await env.ASSETS.fetch(request);
    const sent = new Response(response.body, response);
    if (page) sent.headers.append("vary", "Accept");
    if (response.ok && (pathname.endsWith(".md") || asMarkdown)) {
      sent.headers.set("content-type", "text/markdown; charset=utf-8");
      if (pathname.endsWith(".md") && pathname !== "/skill.md") sent.headers.set("link", `<${ORIGIN}${pathname.replace(/(index)?\.md$/, "")}>; rel="canonical"`);
    }
    if (pathname === "/.well-known/ai-catalog.json") {
      sent.headers.set("content-type", "application/ai-catalog+json");
      sent.headers.set("access-control-allow-origin", "*");
    }
    for (const [name, value] of Object.entries(HEADERS)) sent.headers.set(name, value);
    const lasting = response.ok && LASTING.find(([files]) => files.test(pathname));
    if (lasting) sent.headers.set("cache-control", lasting[1]);
    return sent;
  }
};
export {
  worker_default as default
};
