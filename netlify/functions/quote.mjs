// Customer quotation link /q/<token>: read the quotation and record the customer's response
// (opened, plots picked, payment option, site visit, EMI details request, accepted). No sign-in: the token is the key.
import { json, config, db } from "../lib/emi-db.mjs";
import { quoteTotals } from "../../src/quoteCalc.js";

const okToken = t => /^[A-Za-z0-9_-]{20,40}$/.test(String(t || ""));
const PUBLIC = "id,quote_no,status,customer_name,project_name,data,discount_status,revision,customer_response,accepted_at,created_at,updated_at,viewed_at,view_count";

async function load(c, token) {
  const r = await db(c, "GET", "quotations", new URLSearchParams({ select: PUBLIC, token: "eq." + token, limit: "1" }).toString());
  return r.ok ? r.data?.[0] || null : undefined;
}
// What the customer may see: no internal history, no staff names; phone masked.
function publicView(row) {
  const d = row.data || {};
  const blocked = row.discount_status === "pending";
  return {
    quote_no: row.quote_no, status: row.status, revision: row.revision, created_at: row.created_at, updated_at: row.updated_at,
    customer: { name: d.customer?.name || row.customer_name, address: d.customer?.address || "" },
    data: { ...d, customer: undefined }, totals: quoteTotals(d), response: row.customer_response || {}, accepted_at: row.accepted_at, waiting: blocked,
  };
}

export default async function handler(request) {
  const c = config();
  if (!c.url || !c.key) return json({ ok: false, error: "Not available right now." }, 500);
  const url = new URL(request.url);
  if (request.method === "GET") {
    const token = url.searchParams.get("t");
    if (!okToken(token)) return json({ ok: false, error: "This quotation link is not valid." }, 404);
    const row = await load(c, token);
    if (row === undefined) return json({ ok: false, error: "Could not open the quotation. Please try again." }, 502);
    if (!row) return json({ ok: false, error: "This quotation link is not valid." }, 404);
    if (row.discount_status === "pending") return json({ ok: false, error: "This quotation is being finalised. Please check again shortly." }, 409);
    // Count the visit (staff preview with ?preview=1 is not counted).
    if (url.searchParams.get("preview") !== "1")
      await db(c, "PATCH", "quotations", new URLSearchParams({ id: "eq." + row.id }).toString(), { viewed_at: new Date().toISOString(), view_count: (row.view_count || 0) + 1 });
    return json({ ok: true, quotation: publicView(row) });
  }
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  if (!okToken(body?.t)) return json({ ok: false, error: "This quotation link is not valid." }, 404);
  const row = await load(c, body.t);
  if (!row) return json({ ok: false, error: "This quotation link is not valid." }, 404);
  if (row.discount_status === "pending") return json({ ok: false, error: "This quotation is being finalised." }, 409);
  const now = new Date().toISOString();
  const ids = new Set((row.data?.plots || []).map(p => String(p.id)));
  const months = new Set([0, ...(row.data?.emiMonths || [])].map(Number));
  const res = { ...(row.customer_response || {}) };
  const events = [...(res.events || [])];
  const act = String(body.action || "");
  if (Array.isArray(body.plots)) res.plots = body.plots.map(String).filter(id => ids.has(id)).slice(0, 50);
  if (body.payment != null && months.has(Number(body.payment))) res.payment = Number(body.payment);
  const patch = {};
  if (act === "visit") {
    const date = String(body.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ ok: false, error: "Pick a date for the site visit." }, 422);
    res.siteVisit = { date, time: String(body.time || "").slice(0, 20), at: now }; events.push({ at: now, event: "site visit " + date });
  } else if (act === "emi") {
    res.emiRequest = { at: now, months: res.payment || null }; events.push({ at: now, event: "asked for EMI details" });
  } else if (act === "accept") {
    if (["Rejected", "Converted"].includes(row.status)) return json({ ok: false, error: "This quotation can no longer be accepted. Please call us." }, 409);
    res.accepted = { at: now, plots: res.plots || [...ids], payment: res.payment ?? 0 }; events.push({ at: now, event: "accepted" });
    patch.status = row.status === "Converted" ? row.status : "Accepted"; patch.accepted_at = now;
  } else if (act !== "choose") return json({ ok: false, error: "Unknown action." }, 400);
  res.events = events.slice(-40);
  const r = await db(c, "PATCH", "quotations", new URLSearchParams({ id: "eq." + row.id }).toString(), { ...patch, customer_response: res });
  if (!r.ok) return json({ ok: false, error: "Could not save. Please try again." }, 502);
  return json({ ok: true, quotation: publicView({ ...row, ...patch, customer_response: res }) });
}
