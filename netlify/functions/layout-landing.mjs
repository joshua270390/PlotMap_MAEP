import { verifyAdmin } from "../lib/admin-session.mjs";
import { verifyEmployeeToken } from "./employee-auth.mjs";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
const slugPattern = /^[a-z0-9_]{2,80}$/;
const config = () => ({
  url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
  key: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "").trim(),
  table: process.env.LAYOUT_LANDING_TABLE || "layout_landing_pages",
  mediaBucket: process.env.LANDING_MEDIA_BUCKET || "landing-media",
  employeesTable: process.env.EMPLOYEES_TABLE || "employees",
  employeeSecret: process.env.EMPLOYEE_SESSION_SECRET || "",
});

async function databaseRequest(cfg, method, table, query = "", body, prefer) {
  const headers = {
    apikey: cfg.key,
    Authorization: "Bearer " + cfg.key,
    Accept: "application/json",
  };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    headers.Prefer = prefer || "return=representation";
  }
  try {
    const response = await fetch(
      cfg.url + "/rest/v1/" + encodeURIComponent(table) + (query ? "?" + query : ""),
      {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      },
    );
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch {}
    if (response.ok) return { ok: true, status: response.status, data };
    const error = [data?.code, data?.message, data?.details, data?.hint].filter(Boolean).join(" | ");
    console.error("[layout-landing] Supabase request failed:", response.status, error);
    return { ok: false, status: response.status, error: error || "Database request failed" };
  } catch (error) {
    console.error("[layout-landing] Supabase request error:", error);
    return { ok: false, status: 0, error: error?.message || "Network error" };
  }
}

async function canManage(request, cfg) {
  const adminAuthorized = Boolean(process.env.ADMIN_PIN)
    && request.headers.get("x-admin-pin") === process.env.ADMIN_PIN
    && await verifyAdmin(request);
  if (adminAuthorized) return true;

  const claims = verifyEmployeeToken(
    request.headers.get("x-employee-token"),
    cfg.employeeSecret,
  );
  if (!claims) return false;

  const employee = await databaseRequest(
    cfg,
    "GET",
    cfg.employeesTable,
    new URLSearchParams({
      select: "id,active",
      id: "eq." + String(claims.sub),
      limit: "1",
    }).toString(),
  );
  return Boolean(employee.ok && employee.data?.length && employee.data[0].active !== false);
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
const VIDEO_MAX = 50 * 1024 * 1024;
let bucketAllowsVideo = false;

export default async function handler(request) {
  const cfg = config();
  if (!["GET", "POST", "PATCH", "DELETE"].includes(request.method))
    return json({ ok: false, error: "Method not allowed" }, 405);

  if (!cfg.url || !cfg.key)
    return json({ ok: false, error: "Landing page database is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Netlify environment variables." }, 500);

  const url = new URL(request.url);
  const slug = String(url.searchParams.get("slug") || "").trim();

  if (request.method === "GET") {
    const adminList = url.searchParams.get("all") === "1";
    if (adminList && !(await canManage(request, cfg)))
      return json({ ok: false, error: "Sign in with an authorized Admin or Employee account." }, 401);
    if (!adminList && !slugPattern.test(slug))
      return json({ ok: false, error: "A valid project slug is required." }, 400);

    const query = new URLSearchParams({ select: "slug,content,updated_at", order: "slug.asc" });
    if (!adminList) {
      query.set("slug", "eq." + slug);
      query.set("limit", "1");
    }
    const result = await databaseRequest(cfg, "GET", cfg.table, query.toString());
    if (!result.ok) {
      const missingTable = result.status === 404 || /relation .* does not exist|table .* not found/i.test(result.error);
      return json({
        ok: false,
        error: missingTable
          ? "The layout_landing_pages table is missing. Run supabase/migrations/20261122_layout_landing_pages.sql in the Supabase SQL Editor."
          : "Could not load landing page content from Supabase. Check the table and Netlify environment variables.",
      }, 502);
    }
    return json(adminList
      ? { ok: true, pages: result.data || [] }
      : { ok: true, page: (result.data || [])[0] || null });
  }

  if (!(await canManage(request, cfg)))
    return json({ ok: false, error: "Please sign in again." }, 401);

  let body = {};
  if (request.method !== "DELETE" || request.headers.get("content-type")?.includes("application/json")) {
    try { body = await request.json(); } catch {
      if (request.method !== "DELETE") return json({ ok: false, error: "Invalid request body." }, 400);
    }
  }
  // Page builder images: hand back a one-time signed upload URL into the public
  // landing-media bucket, plus the public URL to store in the page.
  if (request.method === "POST" && url.searchParams.get("action") === "upload") {
    const type = String(body?.type || "");
    const size = Number(body?.size || 0);
    const isVideo = VIDEO_TYPES.includes(type);
    if (!IMAGE_TYPES.includes(type) && !isVideo)
      return json({ ok: false, error: "Upload a PNG, JPG, WEBP or GIF image, or an MP4 / WEBM / MOV video." }, 422);
    if (!(size > 0 && size <= (isVideo ? VIDEO_MAX : 8 * 1024 * 1024)))
      return json({ ok: false, error: isVideo ? "Video must be under 50 MB. Long videos: upload to YouTube and paste the link." : "Image must be under 8 MB." }, 422);
    const folder = slugPattern.test(String(body?.slug || "")) ? body.slug : "shared";
    const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }[type];
    const path = folder + "/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + "." + ext;
    try {
      const auth = { apikey: cfg.key, Authorization: "Bearer " + cfg.key, "Content-Type": "application/json" };
      const sign = () => fetch(cfg.url + "/storage/v1/object/upload/sign/" + encodeURIComponent(cfg.mediaBucket) + "/" + path, {
        method: "POST", headers: auth, body: "{}", signal: AbortSignal.timeout(15000),
      });
      // The bucket was first made for images only (8 MB). Before a video, allow videos up to 50 MB (once per warm function).
      if (isVideo && !bucketAllowsVideo) {
        const upd = await fetch(cfg.url + "/storage/v1/bucket/" + encodeURIComponent(cfg.mediaBucket), {
          method: "PUT", headers: auth, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ public: true, file_size_limit: VIDEO_MAX, allowed_mime_types: IMAGE_TYPES.concat(VIDEO_TYPES) }),
        }).catch(() => null);
        if (upd?.ok) bucketAllowsVideo = true;
      }
      let signed = await sign();
      let data = await signed.json().catch(() => ({}));
      // First upload ever: create the public image bucket, then sign again.
      // ("Bucket not found" / "The related resource does not exist", depending on the Supabase version.)
      if (!signed.ok) {
        const made = await fetch(cfg.url + "/storage/v1/bucket", {
          method: "POST", headers: auth, signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ id: cfg.mediaBucket, name: cfg.mediaBucket, public: true, file_size_limit: VIDEO_MAX, allowed_mime_types: IMAGE_TYPES.concat(VIDEO_TYPES) }),
        }).catch(() => null);
        if (made && !made.ok) { const m = await made.json().catch(() => ({})); data.bucketError = m?.message || m?.error || ("HTTP " + made.status); }
        signed = await sign();
        const again = await signed.json().catch(() => ({}));
        data = { ...again, bucketError: data.bucketError };
      }
      // Supabase answers { url: "/object/upload/sign/<bucket>/<path>?token=…" } (older versions: { token }).
      const token = data.token || (String(data.url || "").match(/[?&]token=([^&]+)/) || [])[1];
      if (!signed.ok || !token) {
        const missing = /bucket/i.test(String(data?.message || data?.error || ""));
        return json({ ok: false, error: missing
          ? "Image storage is not set up yet. Run supabase/migrations/20261202_landing_media.sql in the Supabase SQL Editor."
          : "Could not prepare the image upload. " + String(data?.message || data?.error || "").slice(0, 120) + (data?.bucketError ? " (bucket: " + String(data.bucketError).slice(0, 80) + ")" : "") }, 502);
      }
      return json({
        ok: true,
        uploadUrl: cfg.url + "/storage/v1/object/upload/sign/" + encodeURIComponent(cfg.mediaBucket) + "/" + path + "?token=" + (data.token ? encodeURIComponent(data.token) : token),
        publicUrl: cfg.url + "/storage/v1/object/public/" + encodeURIComponent(cfg.mediaBucket) + "/" + path,
      });
    } catch {
      return json({ ok: false, error: "Could not reach image storage. Please retry." }, 502);
    }
  }

  const targetSlug = String(body?.slug || slug || "").trim();
  if (!slugPattern.test(targetSlug))
    return json({ ok: false, error: "Select a valid project." }, 422);

  if (request.method === "DELETE") {
    const removed = await databaseRequest(
      cfg,
      "DELETE",
      cfg.table,
      new URLSearchParams({ slug: "eq." + targetSlug }).toString(),
    );
    if (!removed.ok) return json({ ok: false, error: "Could not delete landing page content from Supabase." }, 502);
    return json({ ok: true, slug: targetSlug });
  }

  if (!body?.content || typeof body.content !== "object" || Array.isArray(body.content))
    return json({ ok: false, error: "Landing page content is required." }, 422);

  const saved = await databaseRequest(
    cfg,
    "POST",
    cfg.table,
    "on_conflict=slug",
    { slug: targetSlug, content: body.content, updated_at: new Date().toISOString() },
    "resolution=merge-duplicates,return=representation",
  );
  if (!saved.ok) return json({ ok: false, error: "Could not save landing page content. Check the table and permissions in Supabase." }, 502);
  return json({ ok: true, page: Array.isArray(saved.data) ? saved.data[0] : saved.data });
}
