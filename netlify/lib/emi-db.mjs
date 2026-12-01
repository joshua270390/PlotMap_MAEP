// Shared helpers for the EMI & receipts module (admin emi.mjs and customer customer.mjs).
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from "node:crypto";

export const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export const config = () => ({
  pin: process.env.ADMIN_PIN || "",
  url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
  key: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "").trim(),
  secret: process.env.CUSTOMER_SESSION_SECRET || process.env.EMPLOYEE_SESSION_SECRET || "",
  bookings: process.env.BOOKINGS_TABLE || "bookings",
  plots: process.env.PLOTS_TABLE || "plots",
});

export async function db(c, method, table, query = "", body, extraHeaders = {}) {
  const headers = { apikey: c.key, Authorization: "Bearer " + c.key, Accept: "application/json", ...extraHeaders };
  if (body !== undefined) { headers["Content-Type"] = "application/json"; headers.Prefer = [headers.Prefer, "return=representation"].filter(Boolean).join(","); }
  try {
    const r = await fetch(c.url + "/rest/v1/" + table + (query ? "?" + query : ""), {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    const raw = await r.text(); let data = null; try { data = raw ? JSON.parse(raw) : null; } catch {}
    return r.ok ? { ok: true, status: r.status, data } : { ok: false, status: r.status, error: data?.message || data?.details || "Database request failed" };
  } catch (e) { return { ok: false, status: 0, error: e?.message || "Network error" }; }
}

export function normalizeIndianMobile(value) {
  const input = String(value ?? "").trim();
  if (!input || !/^\+?[\d\s()-]+$/.test(input)) return "";
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

export const hashPassword = (password, salt = randomBytes(16).toString("hex")) => ({ salt, hash: scryptSync(password, salt, 64).toString("hex") });
export const verifyPassword = (password, salt, hash) => {
  try {
    const actual = scryptSync(password, salt, 64), expected = Buffer.from(hash, "hex");
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  } catch { return false; }
};
// Easy to read out on WhatsApp: no 0/O, 1/l/I.
export const newPassword = () => {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789"; const bytes = randomBytes(8);
  return Array.from(bytes, b => chars[b % chars.length]).join("");
};

const b64 = v => Buffer.from(JSON.stringify(v)).toString("base64url");
export const issueCustomerToken = (phone, secret, days = 30) => {
  const payload = b64({ sub: phone, role: "customer", exp: Math.floor(Date.now() / 1000) + days * 86400 });
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
};
export function verifyCustomerToken(token, secret) {
  if (!token || !secret) return null;
  const [payload, sig] = String(token).split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", secret).update(payload).digest();
  let actual; try { actual = Buffer.from(sig, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return claims.role === "customer" && claims.exp > Math.floor(Date.now() / 1000) ? claims : null;
  } catch { return null; }
}

export const money = v => Math.round(Number(v) * 100) / 100;
export const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) && !Number.isNaN(Date.parse(v));
