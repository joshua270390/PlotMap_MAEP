// Admin API for EMI & receipts: plans per sold/booked plot, payments with
// receipt numbers, and customer logins (mobile number + password).
import { verifyAdmin } from "../lib/admin-session.mjs";
import { json, config, db, normalizeIndianMobile, hashPassword, newPassword, money, isDate } from "../lib/emi-db.mjs";

const MODES = new Set(["UPI", "Cash", "Bank", "Cheque"]);
const notReady = r => r.status === 404 || /emi_plans|emi_payments|customer_accounts|next_receipt_no|does not exist|schema cache/i.test(r.error || "");
const setupError = () => json({ ok: false, error: "EMI module is not set up yet. Run supabase/migrations/20261201_emi_module.sql in the Supabase SQL Editor." }, 503);

export default async function handler(request) {
  const c = config();
  if (!c.url || !c.key) return json({ ok: false, error: "Database access is not configured on the server." }, 500);
  if (!c.pin || request.headers.get("x-admin-pin") !== c.pin || !(await verifyAdmin(request)))
    return json({ ok: false, error: "Admin sign-in required." }, 401);

  if (request.method === "GET") {
    // Everything the EMI page needs in one call.
    const [bookings, plots, plans, payments, accounts] = await Promise.all([
      db(c, "GET", c.bookings, new URLSearchParams({ select: "id,project_id,plot_id,customer_name,phone,status", status: "in.(Booked,Sold)", order: "id.desc", limit: "5000" }).toString()),
      db(c, "GET", c.plots, new URLSearchParams({ select: "id,project_id,plot_number,area_sqft,status", limit: "10000" }).toString()),
      db(c, "GET", "emi_plans", new URLSearchParams({ select: "*", order: "id.desc", limit: "5000" }).toString()),
      db(c, "GET", "emi_payments", new URLSearchParams({ select: "*", order: "paid_on.desc,id.desc", limit: "20000" }).toString()),
      db(c, "GET", "customer_accounts", new URLSearchParams({ select: "phone,name,active,last_login,created_at", limit: "5000" }).toString()),
    ]);
    if ([plans, payments, accounts].some(r => !r.ok && notReady(r))) return setupError();
    const bad = [bookings, plots, plans, payments, accounts].find(r => !r.ok);
    if (bad) return json({ ok: false, error: "Could not load EMI data (" + bad.status + "): " + bad.error }, 502);
    return json({ ok: true, bookings: bookings.data, plots: plots.data, plans: plans.data, payments: payments.data, accounts: accounts.data });
  }
  if (request.method !== "POST") return json({ ok: false, error: "Method not allowed" }, 405);
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
  const action = String(body?.action || "");

  if (action === "save-plan") {
    const phone = normalizeIndianMobile(body.phone);
    const plan = {
      project_id: Number(body.project_id), plot_id: Number(body.plot_id), booking_id: body.booking_id ? Number(body.booking_id) : null,
      customer_name: String(body.customer_name || "").trim().slice(0, 120), phone,
      total_amount: money(body.total_amount), advance_amount: money(body.advance_amount || 0), emi_amount: money(body.emi_amount),
      months: Number(body.months), first_due: String(body.first_due || ""), notes: String(body.notes || "").slice(0, 500), updated_at: new Date().toISOString(),
    };
    if (!plan.project_id || !plan.plot_id) return json({ ok: false, error: "Select a plot." }, 422);
    if (!plan.customer_name) return json({ ok: false, error: "Customer name is required." }, 422);
    if (!phone) return json({ ok: false, error: "Enter a valid 10-digit mobile number." }, 422);
    if (!(plan.total_amount > 0) || !(plan.emi_amount > 0) || plan.advance_amount < 0 || plan.advance_amount >= plan.total_amount)
      return json({ ok: false, error: "Check the amounts: total and EMI must be above 0, advance below the total." }, 422);
    if (!Number.isInteger(plan.months) || plan.months < 1 || plan.months > 360) return json({ ok: false, error: "Months must be between 1 and 360." }, 422);
    if (!isDate(plan.first_due)) return json({ ok: false, error: "Pick the first EMI due date." }, 422);
    const r = await db(c, "POST", "emi_plans", "on_conflict=project_id,plot_id", plan, { Prefer: "resolution=merge-duplicates" });
    if (!r.ok) return notReady(r) ? setupError() : json({ ok: false, error: "Could not save the EMI plan: " + r.error }, 502);
    return json({ ok: true, plan: r.data?.[0] });
  }

  if (action === "delete-plan") {
    const id = Number(body.id);
    const used = await db(c, "GET", "emi_payments", new URLSearchParams({ select: "id", plan_id: "eq." + id, limit: "1" }).toString());
    if (used.ok && used.data?.length) return json({ ok: false, error: "This plan has payments, so it cannot be deleted." }, 409);
    const r = await db(c, "DELETE", "emi_plans", new URLSearchParams({ id: "eq." + id }).toString());
    return r.ok ? json({ ok: true }) : json({ ok: false, error: "Could not delete the plan." }, 502);
  }

  if (action === "add-payment") {
    const payment = {
      plan_id: Number(body.plan_id), amount: money(body.amount), paid_on: String(body.paid_on || ""),
      mode: String(body.mode || ""), reference: String(body.reference || "").trim().slice(0, 80), note: String(body.note || "").trim().slice(0, 300),
    };
    if (!payment.plan_id) return json({ ok: false, error: "Select an EMI plan." }, 422);
    if (!(payment.amount > 0)) return json({ ok: false, error: "Enter the amount received." }, 422);
    if (!isDate(payment.paid_on)) return json({ ok: false, error: "Pick the payment date." }, 422);
    if (!MODES.has(payment.mode)) return json({ ok: false, error: "Choose UPI, Cash, Bank or Cheque." }, 422);
    const plan = await db(c, "GET", "emi_plans", new URLSearchParams({ select: "id", id: "eq." + payment.plan_id, limit: "1" }).toString());
    if (!plan.ok) return notReady(plan) ? setupError() : json({ ok: false, error: "Could not find the plan." }, 502);
    if (!plan.data?.length) return json({ ok: false, error: "EMI plan not found." }, 404);
    const no = await db(c, "POST", "rpc/next_receipt_no", "", { p_paid_on: payment.paid_on });
    if (!no.ok || !no.data) return notReady(no) ? setupError() : json({ ok: false, error: "Could not create a receipt number." }, 502);
    const r = await db(c, "POST", "emi_payments", "", { ...payment, receipt_no: no.data });
    if (!r.ok) return json({ ok: false, error: "Could not save the payment: " + r.error }, 502);
    return json({ ok: true, payment: r.data?.[0] });
  }

  if (action === "delete-payment") {
    const r = await db(c, "DELETE", "emi_payments", new URLSearchParams({ id: "eq." + Number(body.id) }).toString());
    return r.ok ? json({ ok: true }) : json({ ok: false, error: "Could not delete the payment." }, 502);
  }

  if (action === "create-login") {
    // Creates the customer's login, or sets a new password if it already exists.
    const phone = normalizeIndianMobile(body.phone);
    if (!phone) return json({ ok: false, error: "Enter a valid 10-digit mobile number." }, 422);
    const password = newPassword(); const h = hashPassword(password);
    const r = await db(c, "POST", "customer_accounts", "on_conflict=phone",
      { phone, name: String(body.name || "").trim().slice(0, 120), password_salt: h.salt, password_hash: h.hash, active: true },
      { Prefer: "resolution=merge-duplicates" });
    if (!r.ok) return notReady(r) ? setupError() : json({ ok: false, error: "Could not create the login: " + r.error }, 502);
    return json({ ok: true, phone, password });
  }

  if (action === "set-active") {
    const phone = normalizeIndianMobile(body.phone);
    const r = await db(c, "PATCH", "customer_accounts", new URLSearchParams({ phone: "eq." + phone }).toString(), { active: Boolean(body.active) });
    return r.ok ? json({ ok: true }) : json({ ok: false, error: "Could not update the login." }, 502);
  }

  return json({ ok: false, error: "Unknown action." }, 400);
}
