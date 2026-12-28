// Customer portal API: login with mobile number + password, then read only
// the customer's own plots, EMI plans and receipts.
import { json, config, db, normalizeIndianMobile, verifyPassword, hashPassword, issueCustomerToken, verifyCustomerToken } from "../lib/emi-db.mjs";

const attempts = new Map();   // simple per-instance throttle on wrong passwords

export default async function handler(request) {
  const c = config();
  if (!c.url || !c.key || !c.secret) return json({ ok: false, error: "Customer login is not configured on the server." }, 500);
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || (request.method === "GET" ? "me" : "");

  if (request.method === "POST" && action === "login") {
    let body; try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
    const phone = normalizeIndianMobile(body?.phone), password = String(body?.password || "");
    if (!phone || !password) return json({ ok: false, error: "Enter your mobile number and password." }, 400);
    const a = attempts.get(phone) || { n: 0, t: 0 };
    if (a.n >= 8 && Date.now() - a.t < 15 * 60 * 1000) return json({ ok: false, error: "Too many attempts. Try again in 15 minutes or call us." }, 429);
    const found = await db(c, "GET", "customer_accounts", new URLSearchParams({ select: "phone,name,password_salt,password_hash,active", phone: "eq." + phone, limit: "1" }).toString());
    if (!found.ok) return json({ ok: false, error: "Login is not available right now." }, 502);
    const acc = found.data?.[0];
    if (!acc || acc.active === false || !verifyPassword(password, acc.password_salt, acc.password_hash)) {
      attempts.set(phone, { n: a.n + 1, t: Date.now() });
      return json({ ok: false, error: "Mobile number or password is wrong." }, 401);
    }
    attempts.delete(phone);
    await db(c, "PATCH", "customer_accounts", new URLSearchParams({ phone: "eq." + phone }).toString(), { last_login: new Date().toISOString() });
    return json({ ok: true, token: issueCustomerToken(phone, c.secret), name: acc.name, phone });
  }

  const claims = verifyCustomerToken(request.headers.get("x-customer-token"), c.secret);
  if (!claims) return json({ ok: false, error: "Please log in again." }, 401);
  const phone = claims.sub;
  const acc = await db(c, "GET", "customer_accounts", new URLSearchParams({ select: "phone,name,active,password_salt,password_hash", phone: "eq." + phone, limit: "1" }).toString());
  if (!acc.ok || !acc.data?.length || acc.data[0].active === false) return json({ ok: false, error: "This login is not active. Please call us." }, 401);

  if (request.method === "POST" && action === "change-password") {
    let body; try { body = await request.json(); } catch { return json({ ok: false, error: "Invalid request." }, 400); }
    const oldPw = String(body?.old_password || ""), newPw = String(body?.new_password || "");
    if (!verifyPassword(oldPw, acc.data[0].password_salt, acc.data[0].password_hash)) return json({ ok: false, error: "Current password is wrong." }, 401);
    if (newPw.length < 6) return json({ ok: false, error: "New password needs at least 6 characters." }, 422);
    const h = hashPassword(newPw);
    const r = await db(c, "PATCH", "customer_accounts", new URLSearchParams({ phone: "eq." + phone }).toString(), { password_salt: h.salt, password_hash: h.hash });
    return r.ok ? json({ ok: true }) : json({ ok: false, error: "Could not change the password." }, 502);
  }

  if (request.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);
  // My plots: EMI plans for this mobile number, plus sold/booked bookings without a plan yet.
  const [plans, bookings] = await Promise.all([
    db(c, "GET", "emi_plans", new URLSearchParams({ select: "*", phone: "eq." + phone, order: "id" }).toString()),
    db(c, "GET", c.bookings, new URLSearchParams({ select: "id,project_id,plot_id,customer_name,phone,status", status: "in.(Booked,Sold)", limit: "2000" }).toString()),
  ]);
  if (!plans.ok) return json({ ok: false, error: "Could not load your plots." }, 502);
  const myBookings = (bookings.data || []).filter(b => normalizeIndianMobile(b.phone) === phone);
  const planPlots = p => [...new Set([p.plot_id, ...(Array.isArray(p.plot_ids) ? p.plot_ids : [])].map(String))];
  const plotIds = [...new Set([...plans.data.flatMap(planPlots), ...myBookings.map(b => String(b.plot_id))])].filter(Boolean);
  const planIds = plans.data.map(p => p.id);
  const [plots, payments] = await Promise.all([
    plotIds.length ? db(c, "GET", c.plots, new URLSearchParams({ select: "id,project_id,plot_number,area_sqft,status", id: "in.(" + plotIds.join(",") + ")" }).toString()) : { ok: true, data: [] },
    planIds.length ? db(c, "GET", "emi_payments", new URLSearchParams({ select: "id,plan_id,amount,paid_on,mode,reference,receipt_no", plan_id: "in.(" + planIds.join(",") + ")", order: "paid_on,id" }).toString()) : { ok: true, data: [] },
  ]);
  const plotById = new Map((plots.data || []).map(p => [String(p.id), p]));
  const items = plans.data.map(p => ({ ...p, plot: plotById.get(String(p.plot_id)) || null, plots: planPlots(p).map(id => plotById.get(id)).filter(Boolean), payments: (payments.data || []).filter(x => x.plan_id === p.id) }));
  myBookings.filter(b => !plans.data.some(p => planPlots(p).includes(String(b.plot_id))))
    .forEach(b => items.push({ id: null, project_id: b.project_id, plot_id: b.plot_id, customer_name: b.customer_name, phone, status: b.status, plot: plotById.get(String(b.plot_id)) || null, payments: [] }));
  return json({ ok: true, name: acc.data[0].name || items[0]?.customer_name || "", phone, items });
}
