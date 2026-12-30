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
  return async (request) => {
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
      return await handler(body || {});
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: "Something went wrong." }, 500);
    }
  };
}

// src/import/chatgpt.js
function stripMarkers(text) {
  return text.replace(/ ?\ue200([^\ue200\ue201]*)\ue201/g, (whole, body) => {
    const [kind, first = ""] = body.split("");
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
var NO_IMAGE = "[Image not included: ChatGPT does not hand it over with the conversation.]";
function messageText(message) {
  const content = message && message.content || {};
  if (Array.isArray(content.parts)) {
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
    const text = read.text && tidy(read.text).trim();
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === read.role) last.text += "\n\n" + text;
    else turns.push({ role: read.role, text });
  }
  const notices = skipped ? ["ChatGPT’s working steps (searches, code runs, reasoning) are not part of the document."] : [];
  return { turns, notices };
}
function stripWidgets(text) {
  const protectedLinks = [];
  const hasWidgets = /<(box|row|col|column|stack|badge|card|widget|section)\b/.test(text);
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
    }).replace(/<(divider|br)\b[^>]*\/?>/g, "\n").replace(/<\/?(box|row|col|column|stack|badge|text|title|card|widget|section)\b[^>]*>/g, "\n").replace(/<[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?\/>/g, "").replace(/<\/?[A-Za-z][A-Za-z0-9]*(\s[^<>]*)?>/g, "").split("\n").map((piece) => piece.replace(/[ \t]{2,}/g, " ").trim()).join("\n");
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

// functions/_lib/import.js
var ALLOWED_HOSTS = /* @__PURE__ */ new Set(["chatgpt.com", "www.chatgpt.com", "chat.openai.com"]);
function classifyLink(raw) {
  const text = String(raw || "").trim();
  if (!text) return { kind: "garbage" };
  let url;
  try {
    url = new URL(text);
  } catch (err) {
    const share2 = text.match(/share\/([A-Za-z0-9-]{8,})/);
    if (share2) return { kind: "share", id: share2[1] };
    if (/\/c\/[A-Za-z0-9-]{8,}/.test(text)) return { kind: "private" };
    const post3 = text.match(/\/s\/(t_[A-Za-z0-9]+)/);
    if (post3) return { kind: "postshare", id: post3[1] };
    return { kind: "garbage" };
  }
  if (!ALLOWED_HOSTS.has(url.hostname)) return { kind: "garbage" };
  const share = url.pathname.match(/\/share\/([A-Za-z0-9-]{8,})/);
  if (share) return { kind: "share", id: share[1] };
  if (/^\/c\/[A-Za-z0-9-]{8,}/.test(url.pathname)) return { kind: "private" };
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
async function importLink(raw) {
  const found = classifyLink(raw);
  if (found.kind === "private") {
    throw new HttpError(400, "That's a private conversation link. In ChatGPT choose Share and copy that link, or paste the text instead.");
  }
  if (found.kind === "garbage") {
    throw new HttpError(400, "That doesn't look like a ChatGPT share link. It should start with chatgpt.com/share/ or chatgpt.com/s/.");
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
  "/api/import": post(async ({ url }) => json(await importLink(url))),
  "/api/image": post(async ({ url }) => fetchImage(url))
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
var worker_default = {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (ROUTES[pathname]) return ROUTES[pathname](request);
    const response = await env.ASSETS.fetch(request);
    if (!response.ok || !pathname.startsWith("/assets/doc/")) return response;
    const kept = new Response(response.body, response);
    kept.headers.set("cache-control", "public, max-age=604800");
    return kept;
  }
};
export {
  worker_default as default
};
