import { isIP } from "node:net";

const WINDOW = 60_000;
const MAX_IP = 8;
const MAX_GLOBAL = 100;
const LIMIT_KEYS = 2048;
const buckets = new Map<string, { count: number; expiry: number }>();
let global = { count: 0, expiry: 0 };

/** Trust CF-Connecting-IP only at the Cloudflare ingress. Missing/invalid
 * headers share a conservative bucket; never trust X-Forwarded-For. */
export function allowChatRequest(headers: Headers, now = Date.now()): boolean {
  const raw = (headers.get("cf-connecting-ip") || "").trim();
  const key = isIP(raw) ? raw : "unknown";
  if (global.expiry <= now) global = { count: 0, expiry: now + WINDOW };
  if (global.count >= MAX_GLOBAL) return false;
  for (const [ip, bucket] of buckets) if (bucket.expiry <= now) buckets.delete(ip);
  let bucket = buckets.get(key);
  if (!bucket) {
    if (buckets.size >= LIMIT_KEYS) return false;
    bucket = { count: 0, expiry: now + WINDOW };
    buckets.set(key, bucket);
  }
  if (bucket.count >= MAX_IP) return false;
  bucket.count++;
  global.count++;
  return true;
}

export async function readChatBody(req: Request): Promise<unknown> {
  const max = 32_768;
  if (Number(req.headers.get("content-length")) > max) throw new Error("chat_body_limit");
  if (!req.body) throw new Error("chat_body_invalid");
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > max) throw new Error("chat_body_limit");
      text += decoder.decode(value, {stream: true});
    }
    text += decoder.decode();
    return JSON.parse(text);
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
