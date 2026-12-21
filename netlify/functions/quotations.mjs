// Quotations (Admin + Employees): list, save / revise, duplicate, status, discount approval, delete.
// Employees see and edit only their own quotations; a discount from an Employee waits for Admin approval.
import { randomBytes } from "node:crypto";
import { verifyAdmin } from "../lib/admin-session.mjs";
import { verifyEmployeeToken } from "./employee-auth.mjs";
import { json, config, db, normalizeIndianMobile } from "../lib/emi-db.mjs";
import { quoteTotals, quoteProblems, STATUSES } from "../../src/quoteCalc.js";

const notReady = r => r.status === 404 || /quotations|next_quote_no|does not exist|schema cache/i.test(r.error || "");
const setupError = () => json({ ok: false, error: "Quotations are not set up yet. Run supabase/migrations/20261221_quotations.sql in the Supabase SQL Editor." }, 503);
const LIST_FIELDS = "id,quote_no,token,status,customer_name,phone,project_key,project_name,data,total_amount,discount_amount,discount_status,revision,history,created_by,created_by_employee,viewed_at,view_count,customer_response,accepted_at,created_at,updated_at";

async function whoIs(request, c) {
  if (c.pin && request.headers.get("x-admin-pin") === c.pin && await verifyAdmin(request)) return { role: "admin", name: "admin", id: null };
  const claims = verifyEmployeeToken(request.headers.get("x-employee-token"), process.env.EMPLOYEE_SESSION_SECRET || "");
  if (!claims) return null;
  const e = await db(c, "GET", process.env.EMPLOYEES_TABLE || "employees", new URLSearchParams({ select: "id,username,active", id: "eq." + claims.sub, limit: "1" }).toString());
  const row = e.ok && e.data?.[0];
  return row && row.active !== false ? { role: "employee", name: row.username || claims.username || "employee", id: Number(row.id) } : null;
}

// Keep only the fields a quotation has, with sane types and lengths.
function clean(d = {}) {
  const s = (v, n = 200) => String(v ?? "").trim().slice(0, n);
  const n = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.round(x * 100) / 100 : 0; };
  const url = v => { const t = s(v, 500); return /^https?:\/\//i.test(t) ? t : ""; };
  return {
    customer: { name: s(d.customer?.name, 120), phone: normalizeIndianMobile(d.customer?.phone), address: s(d.customer?.address, 300) },
    project: { key: s(d.project?.key, 80), name: s(d.project?.name, 120), location: s(d.project?.location, 200), survey: s(d.project?.survey, 120), approval: s(d.project?.approval, 120), roadWidth: s(d.project?.roadWidth, 60) },
    plots: (Array.isArray(d.plots) ? d.plots : []).slice(0, 50).map(p => ({
      id: s(p.id, 20), label: s(p.label, 20), area: n(p.area), road: n(p.road), facing: s(p.facing, 20),
      dims: { n: s(p.dims?.n, 20), s: s(p.dims?.s, 20), e: s(p.dims?.e, 20), w: s(p.dims?.w, 20) },
    })),
    plotRate: n(d.plotRate), roadRate: n(d.roadRate), roadFree: d.roadFree !== false,
    charges: { registration: n(d.charges?.registration), documentation: n(d.charges?.documentation), development: n(d.charges?.development), other: n(d.charges?.other) },
    discount: n(d.discount), advance: n(d.advance),
    emiMonths: (Array.isArray(d.emiMonths) ? d.emiMonths : []).map(Number).filter(m => Number.isInteger(m) && m >= 1 && m <= 120).slice(0, 6),
    validTill: /^\d{4}-\d{2}-\d{2}$/.test(String(d.validTill || "")) ? d.validTill : "",
    links: { map: url(d.links?.map), video: url(d.links?.video), layout: url(d.links?.layout), photos: url(d.links?.photos) },
    contact: s(d.contact, 40),
    notes: s(d.notes, 1500),
  };
}

export default async function handler(request) {
  const c = config();
  if (!c.url || !c.key) return json({ ok: false, error: "Database access is not configured on the server." }, 500);
  const me = await whoIs(request, c);
  if (!me) return json({ ok: false, error: "Sign in with an Admin or Employee account." }, 401);
  const admin = me.role === "admin";
  const mine = row => admin || Number(row.created_by_employee) === me.id;
  const getOne = async id => {
    const r = await db(c, "GET", "quotations", new URLSearchParams({ select: LIST_FIELDS, id: "eq." + Number(id), limit: "1" }).toString());
    if (!r.ok) return { error: notReady(r) ? setupError() : json({ ok: false, error: "Could not load the quotation: " + r.error }, 502) };
    const row = r.data?.[0];
    if (!row || !mine(row)) return { error: json({ ok: false, error: "Quotation not found." }, 404) };
    return { row };
  };

  if (request.method === "GET") {
    // Light check for the "quotation accepted" pop-up: only the latest accepted quotations.
    if (new URL(request.url).searchParams.get("view") === "accepted") {
      const q = new URLSearchParams({ select: "id,quote_no,token,customer_name,phone,project_name,total_amount,data,customer_response,accepted_at", accepted_at: "not.is.null", order: "accepted_at.desc", limit: "30" });
      if (!admin) q.set("created_by_employee", "eq." + me.id);
      const r = await db(c, "GET", "quotations", q.toString());
      if (!r.ok) return notReady(r) ? setupError() : json({ ok: false, error: "Could not check quotations." }, 502);
      return json({ ok: true, accepted: r.data });
    }
    const q = new URLSearchParams({ select: LIST_FIELDS, order: "id.desc", limit: "2000" });
    if (!admin) q.set("created_by_employee", "eq." + me.id);
    const [list, people] = await Promise.all([
      db(c, "GET", "quotations", q.toString()),
      db(c, "GET", c.bookings, new URLSearchParams({ select: "customer_name,phone", order: "id.desc", limit: "3000" }).toString()),
    ]);
    if (!list.ok) return notReady(list) ? setupError() : json({ ok: false, error: "Could not load quotations: " + list.error }, 502);
    // Customers already in Bookings, for auto-fill (newest first, one per mobile number).
    const seen = new Set(), customers = [];
    (people.ok ? people.data : []).forEach(b => { const p = normalizeIndianMobile(b.phone); if (p && !seen.has(p) && b.customer_name) { seen.add(p); customers.push({ name: b.customer_name, phone: p }); } });
    return json({ ok: true, role: me.role, user: me.name, quotations: list.data, customers });
  }
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const action = String(body?.action || "");

  if (action === "save") {
    const data = clean(body.data);
    const problems = quoteProblems(data);
    if (problems.length) return json({ ok: false, error: problems[0], problems }, 422);
    const t = quoteTotals(data);
    const status = STATUSES.includes(body.status) ? body.status : "Draft";
    const now = new Date().toISOString();
    if (body.id) {
      const { row, error } = await getOne(body.id); if (error) return error;
      const changedDiscount = Number(row.discount_amount) !== t.discount;
      const discount_status = t.discount <= 0 ? "none" : admin ? "approved" : (changedDiscount || row.discount_status !== "approved") ? "pending" : "approved";
      const revise = Boolean(body.revise);
      const history = [...(Array.isArray(row.history) ? row.history : [])];
      if (revise) history.push({ at: now, by: me.name, revision: row.revision, data: row.data, total: row.total_amount });
      const patch = {
        data, customer_name: data.customer.name, phone: data.customer.phone, project_key: data.project.key, project_name: data.project.name,
        total_amount: t.total, discount_amount: t.discount, discount_status, status: body.status ? status : row.status,
        revision: revise ? row.revision + 1 : row.revision, history: history.slice(-30), updated_at: now,
      };
      const r = await db(c, "PATCH", "quotations", new URLSearchParams({ id: "eq." + row.id }).toString(), patch);
      if (!r.ok) return json({ ok: false, error: "Could not save the quotation: " + r.error }, 502);
      return json({ ok: true, quotation: r.data?.[0] });
    }
    const no = await db(c, "POST", "rpc/next_quote_no", "", {});
    if (!no.ok || !no.data) return notReady(no) ? setupError() : json({ ok: false, error: "Could not create a quotation number." }, 502);
    const rec = {
      quote_no: no.data, token: randomBytes(18).toString("base64url"), status,
      customer_name: data.customer.name, phone: data.customer.phone, project_key: data.project.key, project_name: data.project.name,
      data, total_amount: t.total, discount_amount: t.discount, discount_status: t.discount <= 0 ? "none" : admin ? "approved" : "pending",
      created_by: me.name, created_by_employee: me.id, history: [{ at: now, by: me.name, event: "created" }],
    };
    const r = await db(c, "POST", "quotations", "", rec);
    if (!r.ok) return notReady(r) ? setupError() : json({ ok: false, error: "Could not save the quotation: " + r.error }, 502);
    return json({ ok: true, quotation: r.data?.[0] });
  }

  if (action === "duplicate") {
    const { row, error } = await getOne(body.id); if (error) return error;
    const no = await db(c, "POST", "rpc/next_quote_no", "", {});
    if (!no.ok || !no.data) return json({ ok: false, error: "Could not create a quotation number." }, 502);
    const now = new Date().toISOString();
    const rec = {
      quote_no: no.data, token: randomBytes(18).toString("base64url"), status: "Draft",
      customer_name: row.customer_name, phone: row.phone, project_key: row.project_key, project_name: row.project_name,
      data: row.data, total_amount: row.total_amount, discount_amount: row.discount_amount,
      discount_status: Number(row.discount_amount) > 0 ? (admin ? "approved" : "pending") : "none",
      created_by: me.name, created_by_employee: me.id, history: [{ at: now, by: me.name, event: "copied from " + row.quote_no }],
    };
    const r = await db(c, "POST", "quotations", "", rec);
    return r.ok ? json({ ok: true, quotation: r.data?.[0] }) : json({ ok: false, error: "Could not copy the quotation: " + r.error }, 502);
  }

  if (action === "status") {
    if (!STATUSES.includes(body.status)) return json({ ok: false, error: "Unknown status." }, 422);
    const { row, error } = await getOne(body.id); if (error) return error;
    if (body.status === "Sent" && row.discount_status === "pending") return json({ ok: false, error: "The discount on this quotation is waiting for Admin approval." }, 409);
    const history = [...(row.history || []), { at: new Date().toISOString(), by: me.name, event: "status " + row.status + " → " + body.status }].slice(-60);
    const r = await db(c, "PATCH", "quotations", new URLSearchParams({ id: "eq." + row.id }).toString(), { status: body.status, history, updated_at: new Date().toISOString() });
    return r.ok ? json({ ok: true, quotation: r.data?.[0] }) : json({ ok: false, error: "Could not change the status." }, 502);
  }

  if (action === "approve-discount") {
    if (!admin) return json({ ok: false, error: "Only the Admin can approve a discount." }, 403);
    const { row, error } = await getOne(body.id); if (error) return error;
    const history = [...(row.history || []), { at: new Date().toISOString(), by: me.name, event: "discount approved" }].slice(-60);
    const r = await db(c, "PATCH", "quotations", new URLSearchParams({ id: "eq." + row.id }).toString(), { discount_status: "approved", history });
    return r.ok ? json({ ok: true, quotation: r.data?.[0] }) : json({ ok: false, error: "Could not approve the discount." }, 502);
  }

  if (action === "delete") {
    if (!admin) return json({ ok: false, error: "Only the Admin can delete a quotation." }, 403);
    const r = await db(c, "DELETE", "quotations", new URLSearchParams({ id: "eq." + Number(body.id) }).toString());
    return r.ok ? json({ ok: true }) : json({ ok: false, error: "Could not delete the quotation." }, 502);
  }
  return json({ ok: false, error: "Unknown action." }, 400);
}
