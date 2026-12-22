// Customer quotation link /q/<token>: read-only view of the quotation (no sign-in: the token is the key).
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
    customer: { name: d.customer?.name || row.customer_name, phone: d.customer?.phone || "", address: d.customer?.address || "" },
    data: { ...d, customer: undefined }, totals: quoteTotals(d), waiting: blocked,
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
  return json({ ok: false, error: "Method not allowed" }, 405);
}
