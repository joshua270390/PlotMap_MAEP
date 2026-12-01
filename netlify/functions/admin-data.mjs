import { verifyAdmin } from "../lib/admin-session.mjs";
import { verifyEmployeeToken } from "./employee-auth.mjs";
const allowedStatuses = new Set(["Available", "Reserved", "Booked", "Sold"]);
function normalizeIndianMobile(value) {
  const input = String(value ?? "").trim();
  if (!input || !/^\+?[\d\s()-]+$/.test(input)) return "";
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}


const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders },
  });

function config() {
  return {
    pin: process.env.ADMIN_PIN || "",
    url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
    key: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "").trim(),
    projectId: String(parseInt(process.env.PROJECT_ID || "1", 10)),
    bookingsTable: process.env.BOOKINGS_TABLE || "bookings",
    plotsTable: process.env.PLOTS_TABLE || "plots",
    employeesTable: process.env.EMPLOYEES_TABLE || "employees",
  };
}

function keyDiagnostics(cfg) {
  try {
    const parts = cfg.key.split(".");
    const claims = parts.length === 3
      ? JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"))
      : {};
    return {
      supabaseHost: new URL(cfg.url).host,
      jwtRole: claims.role || "missing",
      jwtAudience: claims.aud || "missing",
      jwtIssuer: claims.iss || "missing",
      keyPrefix: cfg.key.slice(0, 3),
      keyLength: cfg.key.length,
    };
  } catch {
    return { supabaseHost: "unavailable", jwtRole: "unreadable", keyPrefix: cfg.key.slice(0, 3), keyLength: cfg.key.length };
  }
}

async function db(cfg, method, table, query = "", body) {
  const url = cfg.url + "/rest/v1/" + encodeURIComponent(table) + (query ? "?" + query : "");
  const headers = { apikey: cfg.key, Authorization: "Bearer " + cfg.key, Accept: "application/json" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    headers.Prefer = method === "PATCH" || method === "POST" ? "return=representation" : "return=minimal";
  }
  try {
    const response = await fetch(url, {
      method, headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch {}
    return response.ok
      ? { ok: true, status: response.status, data }
      : { ok: false, status: response.status, error: data?.message || data?.details || "Database request failed" };
  } catch (error) {
    return { ok: false, status: 0, error: error?.message || "Network error" };
  }
}

export default async function handler(request) {
  const cfg = config();
  const url = new URL(request.url);
  const method = request.method;
  if (!["GET", "POST", "PATCH", "DELETE"].includes(method))
    return json({ ok: false, error: "Method not allowed" }, 405, { Allow: "GET, POST, PATCH, DELETE" });

  const adminAuthorized = Boolean(cfg.pin) && request.headers.get("x-admin-pin") === cfg.pin && await verifyAdmin(request);
  const employeeClaims = verifyEmployeeToken(request.headers.get("x-employee-token"), process.env.EMPLOYEE_SESSION_SECRET || "");
  let employeeAuthorized = false;
  if (employeeClaims) {
    const employeeCheck = await db(cfg, "GET", cfg.employeesTable, new URLSearchParams({ select: "id,active", id: "eq." + employeeClaims.sub, limit: "1" }).toString());
    employeeAuthorized = Boolean(employeeCheck.ok && employeeCheck.data?.length && employeeCheck.data[0].active !== false);
  }
  if (!adminAuthorized && !employeeAuthorized) return json({ ok: false, error: "Sign in with an authorized Admin or Employee account." }, 401);
  if (employeeAuthorized && !["GET", "POST", "PATCH", "DELETE"].includes(method)) return json({ ok: false, error: "This action is not available to Employees." }, 403);
  if (!cfg.url || !cfg.key) {
    console.error("[admin-data] Missing Supabase URL/key environment variables.");
    return json({ ok: false, error: "Dashboard database access is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (recommended), or SUPABASE_KEY with suitable RLS permissions." }, 500);
  }

  if (method === "GET") {
    const view = url.searchParams.get("view") || "bookings";
    const requestedProjectId = url.searchParams.get("project_id") || cfg.projectId;
    const allProjects = requestedProjectId === "all";
    const activeProjectId = /^\d+$/.test(requestedProjectId) ? requestedProjectId : cfg.projectId;
    const projectFilter = allProjects ? {} : { project_id: "eq." + activeProjectId };
    if (view === "plots") {
      const q = new URLSearchParams({ select: "*", ...projectFilter, limit: "2000" });
      const bq = new URLSearchParams({ select: "id,plot_id,status", ...projectFilter, order: "id.desc", limit: "2000" });
      const [result, bookings] = await Promise.all([
        db(cfg, "GET", cfg.plotsTable, q.toString()),
        db(cfg, "GET", cfg.bookingsTable, bq.toString()),
      ]);
      if (!result.ok || !bookings.ok) {
        console.error("[admin-data] Plot list fetch failed:", result.status, result.error, bookings.status, bookings.error, JSON.stringify(keyDiagnostics(cfg)));
        return json({ ok: false, error: "Could not fetch plot list from Supabase." }, 502);
      }
      // The plots table is the authoritative inventory status. Booking rows may
      // contain multiple Reserved customers for the same unit.
      return json({ ok: true, plots: result.data || [] });
    }
    if (view !== "bookings") return json({ ok: false, error: "Unknown dashboard view." }, 400);

    const q = new URLSearchParams({ select: "*", ...projectFilter, limit: "2000", order: "id.desc" });
    const bookings = await db(cfg, "GET", cfg.bookingsTable, q.toString());
    if (!bookings.ok) {
      console.error("[admin-data] Booking fetch failed:", bookings.status, bookings.error, JSON.stringify(keyDiagnostics(cfg)));
      return json({ ok: false, error: "Supabase bookings query failed (" + bookings.status + "): " + bookings.error }, 502);
    }
    const plotsQuery = new URLSearchParams({ select: "*", ...projectFilter, limit: "2000" });
    const plots = await db(cfg, "GET", cfg.plotsTable, plotsQuery.toString());
    if (!plots.ok) {
      console.error("[admin-data] Plot lookup failed:", plots.status, plots.error);
      return json({ ok: true, bookings: bookings.data || [], plots: [], warning: "Bookings loaded, but plot unit numbers could not be loaded (" + plots.status + "): " + plots.error });
    }
    // Inventory status must come from plots.status, not from whichever booking
    // happens to be newest. Multiple Reserved booking rows are valid.
    return json({ ok: true, bookings: bookings.data || [], plots: plots.data || [] });
  }

  let body;
  try { body = await request.json(); } catch { body = null; }
  if (!body || typeof body !== "object") return json({ ok: false, error: "Invalid request body." }, 400);
  if (body.project_id != null) {
    const requestedProjectId = String(body.project_id).trim();
    if (!/^\d+$/.test(requestedProjectId)) return json({ ok: false, error: "A valid project ID is required." }, 422);
    cfg.projectId = requestedProjectId;
  }
  // Admin Editor -> "Upload customer plot status": one Excel sheet of
  // Plot No / Customer Name / Customer Number / Status rows for one project.
  // Creates or updates the customer's booking row and syncs plots.status, so the
  // Bookings page and the plot map both change. A plot already Booked/Sold for a
  // different customer is never overwritten.
  if (method === "POST" && body.action === "import-customers") {
    if (!adminAuthorized) return json({ ok: false, error: "Only the Admin can upload customer plot status." }, 403);
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
    if (!rows.length) return json({ ok: false, error: "The sheet has no customer rows." }, 422);
    const projectFilter = new URLSearchParams({ project_id: "eq." + cfg.projectId, limit: "10000" });
    const [plotLookup, bookingLookup] = await Promise.all([
      db(cfg, "GET", cfg.plotsTable, new URLSearchParams({ select: "*", ...Object.fromEntries(projectFilter) }).toString()),
      db(cfg, "GET", cfg.bookingsTable, new URLSearchParams({ select: "*", ...Object.fromEntries(projectFilter) }).toString()),
    ]);
    if (!plotLookup.ok) return json({ ok: false, error: "Could not load this project's plots (" + plotLookup.status + ")." }, 502);
    if (!bookingLookup.ok) return json({ ok: false, error: "Could not load this project's bookings (" + bookingLookup.status + ")." }, 502);
    const plots = plotLookup.data || [];
    const bookings = bookingLookup.data || [];
    const key = value => { let k = String(value ?? "").trim().toLowerCase().replace(/^plot[\s-]*/, "").replace(/\s+/g, ""); if (/^\d+$/.test(k)) k = String(Number(k)); return k; };
    const phoneOf = row => normalizeIndianMobile(row.phone ?? row.phone_number ?? row.mobile ?? row.mobile_number ?? "");
    const statusOf = value => { const v = String(value ?? "").trim().toLowerCase(); return v === "sold" || v === "sold out" ? "Sold" : v === "booked" ? "Booked" : v === "reserved" ? "Reserved" : v === "available" ? "Available" : ""; };
    // Plan every row in memory first, then write in a few batched requests:
    // a sync Netlify function has ~10 s, so one request per row timed out on big sheets.
    const done = [], skipped = [];
    const inserts = [], patches = [], plotNext = new Map();   // plot.id -> { status, rows }
    for (const [index, row] of rows.entries()) {
      const label = String(row.display_plot_number ?? row.plot_number ?? "").trim();
      const rowNo = Number(row.row) || index + 2;
      const skip = reason => skipped.push({ row: rowNo, plot: label, reason });
      const status = statusOf(row.status);
      const name = String(row.customer_name ?? "").trim().slice(0, 120);
      const phone = phoneOf(row);
      if (!status) { skip("Status must be Sold, Booked, Reserved or Available."); continue; }
      const matches = plots.filter(p => [p.plot_number, p.unit_number, p.plot_no, p.unit_no].some(v => key(v) === key(row.plot_number)));
      if (!matches.length) { skip("Plot not found in this project."); continue; }
      if (matches.length > 1) { skip("More than one plot has this number."); continue; }
      const plot = matches[0];
      if (status !== "Available" && !name) { skip("Customer name is empty."); continue; }
      if (status !== "Available" && !phone) { skip("Customer number must be a 10-digit Indian mobile number."); continue; }
      const forPlot = bookings.filter(b => String(b.plot_id) === String(plot.id));
      const mine = phone ? forPlot.find(b => normalizeIndianMobile(b.phone) === phone) : null;
      const holder = forPlot.find(b => ["Booked", "Sold"].includes(String(b.status)));
      if (status !== "Available" && holder && holder !== mine) { skip("Already " + holder.status + " for " + (holder.customer_name || "another customer") + "."); continue; }
      let next = status;
      if (status === "Available") {
        if (mine) { patches.push({ id: mine.id, fields: { status: "Available" } }); mine.status = "Available"; }
        if (forPlot.some(b => b !== mine && ["Booked", "Sold"].includes(String(b.status)))) { skip("Plot is Booked/Sold for another customer; left as it is."); continue; }
        next = forPlot.some(b => b !== mine && String(b.status) === "Reserved") ? "Reserved" : "Available";
      } else if (mine) {
        patches.push({ id: mine.id, fields: { status, customer_name: name } }); mine.status = status; mine.customer_name = name;
      } else {
        const rec = { project_id: Number(cfg.projectId), customer_name: name, phone, plot_id: Number(plot.id), status };
        inserts.push({ rec, rowNo, label }); bookings.push({ ...rec, id: "new" + inserts.length });
      }
      if (next !== String(plot.status || "Available")) {
        if (!plotNext.has(plot.id)) plotNext.set(plot.id, { status: next, rows: [] });
        const entry = plotNext.get(plot.id); entry.status = next; entry.rows.push({ rowNo, label });
        plot.status = next;
      }
      done.push({ row: rowNo, plot: label, status: next });
    }
    const failRows = (list, reason) => list.forEach(r => {
      const i = done.findIndex(d => d.row === r.rowNo); if (i >= 0) done.splice(i, 1);
      skipped.push({ row: r.rowNo, plot: r.label, reason });
    });
    // 1) new bookings: one request (in chunks of 200)
    for (let i = 0; i < inserts.length; i += 200) {
      const chunk = inserts.slice(i, i + 200);
      const r = await db(cfg, "POST", cfg.bookingsTable, "", chunk.map(c => c.rec));
      if (!r.ok) { console.error("[admin-data] Bulk booking insert failed:", r.status, r.error); failRows(chunk, "Could not add the booking. Check the bookings table."); }
    }
    // 2) changed bookings: a few at a time in parallel
    for (let i = 0; i < patches.length; i += 10) {
      await Promise.all(patches.slice(i, i + 10).map(p => db(cfg, "PATCH", cfg.bookingsTable, new URLSearchParams({ id: "eq." + p.id, project_id: "eq." + cfg.projectId }).toString(), p.fields)));
    }
    // 3) plot statuses: one request per target status
    const byStatus = new Map();
    plotNext.forEach((v, id) => { if (!byStatus.has(v.status)) byStatus.set(v.status, []); byStatus.get(v.status).push({ id, rows: v.rows }); });
    for (const [st, list] of byStatus) {
      for (let i = 0; i < list.length; i += 150) {
        const chunk = list.slice(i, i + 150);
        const r = await db(cfg, "PATCH", cfg.plotsTable, new URLSearchParams({ project_id: "eq." + cfg.projectId, id: "in.(" + chunk.map(c => c.id).join(",") + ")" }).toString(), { status: st });
        if (!r.ok) { console.error("[admin-data] Bulk plot status update failed:", r.status, r.error); failRows(chunk.flatMap(c => c.rows), "Booking saved, but the plot status could not be updated."); }
      }
    }
    return json({ ok: true, updated: done, skipped });
  }

  if (method === "POST") {
    const customerName = String(body.customer_name ?? "").trim();
    const phone = normalizeIndianMobile(body.phone);
    const plotId = String(body.plot_id ?? "").trim();
    const status = String(body.status ?? "");
    if (!customerName || customerName.length > 120) return json({ ok: false, error: "Enter a valid customer name." }, 422);
    if (!phone) return json({ ok: false, error: "Enter a valid 10-digit Indian mobile number starting with 6–9." }, 422);
    if (!/^\d+$/.test(plotId)) return json({ ok: false, error: "Select a valid plot." }, 422);
    if (!allowedStatuses.has(status)) return json({ ok: false, error: "Select a valid status." }, 422);

    const lookup = await db(cfg, "GET", cfg.plotsTable,
      new URLSearchParams({ select: "id,project_id,status", id: "eq." + plotId, project_id: "eq." + cfg.projectId, limit: "1" }).toString());
    if (!lookup.ok || !Array.isArray(lookup.data) || !lookup.data.length)
      return json({ ok: false, error: "The selected unit does not belong to this project." }, 422);
    const inventoryStatus = String(lookup.data[0].status || "Available");
    if (["Booked", "Sold"].includes(inventoryStatus))
      return json({ ok: false, error: "This unit is already Booked or Sold and cannot accept another customer." }, 409);
    // Admins and Employees may add a customer directly with any of the four
    // statuses. Booked/Sold closes the inventory unit immediately.
    const effectivePlotStatus = ["Booked", "Sold"].includes(status)
      ? status
      : inventoryStatus === "Reserved" || status === "Reserved" ? "Reserved" : "Available";

    const inserted = await db(cfg, "POST", cfg.bookingsTable, "", {
      project_id: Number(cfg.projectId), customer_name: customerName, phone, plot_id: Number(plotId), status,
    });
    if (!inserted.ok || !Array.isArray(inserted.data) || !inserted.data.length) {
      console.error("[admin-data] Manual customer insert failed:", inserted.status, inserted.error, JSON.stringify(keyDiagnostics(cfg)));
      return json({ ok: false, error: "Could not add customer. Check bookings table columns and database permissions." }, 502);
    }

    const plotUpdate = await db(cfg, "PATCH", cfg.plotsTable,
      new URLSearchParams({ id: "eq." + plotId, project_id: "eq." + cfg.projectId }).toString(), { status: effectivePlotStatus });
    if (!plotUpdate.ok) console.error("[admin-data] Plot status sync failed after manual customer insert:", plotUpdate.status, plotUpdate.error);
    return json({
      ok: true, booking: inserted.data[0], plotStatusSynced: plotUpdate.ok,
      warning: plotUpdate.ok ? undefined : "Customer added, but plot status could not be synced. Check plot permissions/columns.",
    }, 201);
  }

  const id = String(body.id ?? "").trim();
  if (!/^\d+$/.test(id)) return json({ ok: false, error: "A valid booking ID is required." }, 422);
  const filter = new URLSearchParams({ id: "eq." + id, project_id: "eq." + cfg.projectId });

  if (method === "DELETE") {
    const removed = await db(cfg, "DELETE", cfg.bookingsTable, filter.toString());
    if (!removed.ok) {
      console.error("[admin-data] Booking delete failed:", removed.status, removed.error);
      return json({ ok: false, error: "Could not delete booking from Supabase." }, 502);
    }
    return json({ ok: true });
  }

  const customerName = String(body.customer_name ?? "").trim();
  const phone = normalizeIndianMobile(body.phone);
  const plotId = String(body.plot_id ?? "").trim();
  const status = String(body.status ?? "");
  if (!customerName || customerName.length > 120) return json({ ok: false, error: "Enter a valid customer name." }, 422);
  if (!phone) return json({ ok: false, error: "Enter a valid 10-digit Indian mobile number starting with 6–9." }, 422);
  if (!/^\d+$/.test(plotId)) return json({ ok: false, error: "Select a valid plot." }, 422);
  if (!allowedStatuses.has(status)) return json({ ok: false, error: "Select a valid status." }, 422);

  const lookup = await db(cfg, "GET", cfg.plotsTable,
    new URLSearchParams({ select: "id,project_id,status", id: "eq." + plotId, project_id: "eq." + cfg.projectId, limit: "1" }).toString());
  if (!lookup.ok || !Array.isArray(lookup.data) || !lookup.data.length)
    return json({ ok: false, error: "The selected unit does not belong to this project." }, 422);

  const targetPlotStatus = String(lookup.data[0].status || "Available");
  if (["Booked", "Sold"].includes(status)) {
    const currentBooking = await db(cfg, "GET", cfg.bookingsTable,
      new URLSearchParams({ select: "id,status,plot_id", id: "eq." + id, project_id: "eq." + cfg.projectId, limit: "1" }).toString());
    if (!currentBooking.ok) return json({ ok: false, error: "Could not verify the selected customer booking." }, 502);
    if (!Array.isArray(currentBooking.data) || !currentBooking.data.length)
      return json({ ok: false, error: "Booking was not found." }, 404);
    if (String(currentBooking.data[0].plot_id) !== String(plotId))
      return json({ ok: false, error: "Select the same unit as this customer's existing booking." }, 422);

    // Admins can promote a customer from Available or Reserved directly to
    // Booked/Sold. Only block it when a different customer already owns the
    // unit as Booked/Sold; the customer does not need to be Reserved first.
    const otherBookings = await db(cfg, "GET", cfg.bookingsTable,
      new URLSearchParams({ select: "id,status", project_id: "eq." + cfg.projectId, plot_id: "eq." + plotId, id: "neq." + id }).toString());
    if (!otherBookings.ok)
      return json({ ok: false, error: "Could not verify other bookings for this unit. Please try again." }, 502);
    const anotherClosedBooking = (otherBookings.data || []).some(row =>
      ["Booked", "Sold"].includes(String(row.status || "").trim()));
    if (anotherClosedBooking)
      return json({ ok: false, error: "Another customer's booking for this unit is already Booked or Sold." }, 409);
  }
  const updated = await db(cfg, "PATCH", cfg.bookingsTable, filter.toString(), {
    customer_name: customerName, phone, plot_id: Number(plotId), status,
  });
  if (!updated.ok) {
    console.error("[admin-data] Booking update failed:", updated.status, updated.error);
    return json({ ok: false, error: "Could not update booking. Check the bookings table columns." }, 502);
  }
  if (!Array.isArray(updated.data) || !updated.data.length)
    return json({ ok: false, error: "Booking was not found." }, 404);

  // Changing one booking must never overwrite other Reserved customers' rows.
  // A Booked/Sold booking closes the unit; a Reserved/Available edit does not
  // reopen it if another booking for this unit is already Booked/Sold.
  const others = await db(cfg, "GET", cfg.bookingsTable,
    new URLSearchParams({ select: "id,status", project_id: "eq." + cfg.projectId, plot_id: "eq." + plotId, id: "neq." + id }).toString());
  const otherClosed = others.ok && (others.data || []).some(row => ["Booked", "Sold"].includes(String(row.status)));
  const nextPlotStatus = ["Booked", "Sold"].includes(status) ? status : otherClosed ? targetPlotStatus : status;
  const plotUpdate = await db(cfg, "PATCH", cfg.plotsTable,
    new URLSearchParams({ id: "eq." + plotId, project_id: "eq." + cfg.projectId }).toString(), { status: nextPlotStatus });
  if (!plotUpdate.ok) {
    console.error("[admin-data] Plot status sync failed:", plotUpdate.status, plotUpdate.error, "plotId:", plotId, "status:", status);
  }
  return json({
    ok: true, booking: updated.data[0], plotStatusSynced: plotUpdate.ok,
    warning: plotUpdate.ok ? undefined : "Booking saved, but plot status could not be synced. Check plot permissions/columns.",
  });
}
