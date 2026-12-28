// Admin API for EMI & receipts: plans per sold/booked plot, payments with
// receipt numbers, and customer logins (mobile number + password).
import { verifyAdmin } from "../lib/admin-session.mjs";
import { json, config, db, normalizeIndianMobile, hashPassword, newPassword, money, isDate } from "../lib/emi-db.mjs";

const MODES = new Set(["UPI", "Cash", "Bank", "Cheque"]);
const notReady = r => r.status === 404 || /emi_plans|emi_payments|customer_accounts|next_receipt_no|does not exist|schema cache/i.test(r.error || "");
const groupsError = () => json({ ok: false, error: "Combined plans and payment proofs need one database update. Run supabase/migrations/20261228_emi_groups_proofs.sql in the Supabase SQL Editor, then try again." }, 503);
const needsGroups = r => /plot_ids|proof_path|proof_name|proof_type|column/i.test(r.error || "");

// Payment proofs (screenshots / PDFs) live in a private Supabase Storage bucket.
const BUCKET = "emi-proofs";
const PROOF_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const PROOF_MAX = 4 * 1024 * 1024;
function readProof(p) {
  if (!p || !p.data) return { none: true };
  const ext = PROOF_TYPES[String(p.type || "")];
  if (!ext) return { error: "Proof must be a JPG, PNG, WEBP photo or a PDF." };
  let buf; try { buf = Buffer.from(String(p.data), "base64"); } catch { return { error: "Could not read the proof file." }; }
  if (!buf.length) return { error: "The proof file is empty." };
  if (buf.length > PROOF_MAX) return { error: "Proof file must be under 4 MB." };
  const name = String(p.name || "proof." + ext).replace(/[^\w.\- ]+/g, "_").slice(-80) || "proof." + ext;
  return { buf, type: p.type, ext, name };
}
async function storage(c, method, path, body, headers = {}) {
  try {
    const r = await fetch(c.url + "/storage/v1/" + path, { method, headers: { apikey: c.key, Authorization: "Bearer " + c.key, ...headers }, body, signal: AbortSignal.timeout(20000) });
    const raw = await r.text(); let data = null; try { data = raw ? JSON.parse(raw) : null; } catch {}
    return { ok: r.ok, status: r.status, data, error: data?.message || data?.error || raw || "Storage request failed" };
  } catch (e) { return { ok: false, status: 0, error: e?.message || "Network error" }; }
}
// Uploads the proof for a payment and records it on the payment row.
async function saveProof(c, payment, proof) {
  const path = "plan-" + payment.plan_id + "/" + String(payment.receipt_no || payment.id).replace(/[^\w-]+/g, "-") + "-" + Date.now() + "." + proof.ext;
  const put = () => storage(c, "POST", "object/" + BUCKET + "/" + path, proof.buf, { "Content-Type": proof.type, "x-upsert": "true" });
  let up = await put();
  if (!up.ok && /bucket not found|not found/i.test(up.error)) {
    await storage(c, "POST", "bucket", JSON.stringify({ id: BUCKET, name: BUCKET, public: false }), { "Content-Type": "application/json" });
    up = await put();
  }
  if (!up.ok) return { error: "Could not upload the proof (" + up.status + "): " + up.error };
  const r = await db(c, "PATCH", "emi_payments", new URLSearchParams({ id: "eq." + payment.id }).toString(), { proof_path: path, proof_name: proof.name, proof_type: proof.type });
  if (!r.ok) { await storage(c, "DELETE", "object/" + BUCKET + "/" + path); return { error: needsGroups(r) ? "Proof not saved: run supabase/migrations/20261228_emi_groups_proofs.sql in Supabase first." : "Could not save the proof: " + r.error }; }
  return { payment: r.data?.[0], path };
}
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
    const planId = body.id ? Number(body.id) : 0;
    const plotIds = [...new Set([body.plot_id, ...(Array.isArray(body.plot_ids) ? body.plot_ids : [])].map(Number).filter(n => Number.isInteger(n) && n > 0))];
    const plan = {
      project_id: Number(body.project_id), plot_id: Number(body.plot_id), booking_id: body.booking_id ? Number(body.booking_id) : null,
      customer_name: String(body.customer_name || "").trim().slice(0, 120), phone,
      total_amount: money(body.total_amount), advance_amount: money(body.advance_amount || 0), emi_amount: money(body.emi_amount),
      months: Number(body.months), first_due: String(body.first_due || ""), notes: String(body.notes || "").slice(0, 500), updated_at: new Date().toISOString(),
    };
    // Optional: total area and registration charges (shown on the receipt).
    for (const k of ["total_area_sqft", "registration_amount"]) {
      if (body[k] === "" || body[k] == null) continue;
      const v = money(body[k]);
      if (!(v >= 0)) return json({ ok: false, error: k === "total_area_sqft" ? "Total area must be a number." : "Registration charges must be a number." }, 422);
      plan[k] = v;
    }
    if (!plan.project_id || !plan.plot_id) return json({ ok: false, error: "Select a plot." }, 422);
    if (!plan.customer_name) return json({ ok: false, error: "Customer name is required." }, 422);
    if (!phone) return json({ ok: false, error: "Enter a valid 10-digit mobile number." }, 422);
    if (!(plan.total_amount > 0) || !(plan.emi_amount > 0) || plan.advance_amount < 0 || plan.advance_amount >= plan.total_amount)
      return json({ ok: false, error: "Check the amounts: total and EMI must be above 0, advance below the total." }, 422);
    if (!Number.isInteger(plan.months) || plan.months < 1 || plan.months > 360) return json({ ok: false, error: "Months must be between 1 and 360." }, 422);
    if (!isDate(plan.first_due)) return json({ ok: false, error: "Pick the first EMI due date." }, 422);
    // A combined plan (one customer, several plots) must not overlap another plan.
    const others = await db(c, "GET", "emi_plans", new URLSearchParams({ select: "*", project_id: "eq." + plan.project_id, limit: "5000" }).toString());
    if (!others.ok) return notReady(others) ? setupError() : json({ ok: false, error: "Could not check existing plans: " + others.error }, 502);
    const current = planId ? others.data.find(p => Number(p.id) === planId) : null;
    if (planId && !current) return json({ ok: false, error: "This EMI plan was not found. Refresh the page." }, 404);
    if (current) plan.plot_id = Number(current.plot_id); // the plan stays on its first plot
    if (!plotIds.includes(plan.plot_id)) plotIds.unshift(plan.plot_id);
    const clash = others.data.find(p => Number(p.id) !== Number(current?.id ?? -1)
      && [p.plot_id, ...(Array.isArray(p.plot_ids) ? p.plot_ids : [])].map(Number).some(id => plotIds.includes(id)));
    if (clash) return json({ ok: false, error: "One of these plots already has its own EMI plan (" + clash.customer_name + "). Delete that plan first, or open it to add the plots there." }, 409);
    if (plotIds.length > 1 || (current && Array.isArray(current.plot_ids) && current.plot_ids.length)) plan.plot_ids = plotIds;
    const r = current
      ? await db(c, "PATCH", "emi_plans", new URLSearchParams({ id: "eq." + current.id }).toString(), plan)
      : await db(c, "POST", "emi_plans", "on_conflict=project_id,plot_id", plan, { Prefer: "resolution=merge-duplicates" });
    if (!r.ok) return notReady(r) ? setupError()
      : /total_area_sqft|registration_amount/i.test(r.error || "") ? json({ ok: false, error: "Total area and registration charges need one database update. Run supabase/migrations/20261228_emi_area_registration.sql in the Supabase SQL Editor, then save again." }, 503)
      : needsGroups(r) ? groupsError() : json({ ok: false, error: "Could not save the EMI plan: " + r.error }, 502);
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
    const proof = readProof(body.proof);
    if (proof.error) return json({ ok: false, error: proof.error }, 422);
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
    let saved = r.data?.[0], proofError = "";
    if (!proof.none && saved) { const pr = await saveProof(c, saved, proof); if (pr.error) proofError = pr.error; else saved = pr.payment || saved; }
    return json({ ok: true, payment: saved, proofError });
  }

  if (action === "upload-proof") {
    const proof = readProof(body.proof);
    if (proof.none) return json({ ok: false, error: "Choose the proof file." }, 422);
    if (proof.error) return json({ ok: false, error: proof.error }, 422);
    const pay = await db(c, "GET", "emi_payments", new URLSearchParams({ select: "*", id: "eq." + Number(body.payment_id), limit: "1" }).toString());
    if (!pay.ok || !pay.data?.length) return json({ ok: false, error: "Payment not found." }, 404);
    const old = pay.data[0].proof_path;
    const pr = await saveProof(c, pay.data[0], proof);
    if (pr.error) return json({ ok: false, error: pr.error }, 502);
    if (old && old !== pr.path) await storage(c, "DELETE", "object/" + BUCKET + "/" + old);
    return json({ ok: true, payment: pr.payment });
  }

  if (action === "proof-url") {
    const pay = await db(c, "GET", "emi_payments", new URLSearchParams({ select: "*", id: "eq." + Number(body.payment_id), limit: "1" }).toString());
    const path = pay.ok && pay.data?.[0]?.proof_path;
    if (!path) return json({ ok: false, error: "No proof uploaded for this payment." }, 404);
    const s2 = await storage(c, "POST", "object/sign/" + BUCKET + "/" + path, JSON.stringify({ expiresIn: 600 }), { "Content-Type": "application/json" });
    const signed = s2.data?.signedURL || s2.data?.signedUrl;
    if (!s2.ok || !signed) return json({ ok: false, error: "Could not open the proof (" + s2.status + ")." }, 502);
    return json({ ok: true, url: c.url + "/storage/v1" + (signed.startsWith("/") ? "" : "/") + signed });
  }

  if (action === "delete-payment") {
    const old = await db(c, "GET", "emi_payments", new URLSearchParams({ select: "*", id: "eq." + Number(body.id), limit: "1" }).toString());
    const r = await db(c, "DELETE", "emi_payments", new URLSearchParams({ id: "eq." + Number(body.id) }).toString());
    if (r.ok && old.ok && old.data?.[0]?.proof_path) await storage(c, "DELETE", "object/" + BUCKET + "/" + old.data[0].proof_path);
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
