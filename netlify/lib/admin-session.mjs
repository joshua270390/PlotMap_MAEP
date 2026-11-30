// Admin authorization is PIN-based. Multiple Admin devices are allowed;
// the optional single-device session lock is intentionally disabled for now.
export async function verifyAdmin(request) {
  const pin = process.env.ADMIN_PIN || "";
  return Boolean(pin && request.headers.get("x-admin-pin") === pin);
}

// Kept as a no-op so existing logout callers remain backward-compatible.
export async function releaseAdminSession(_request) {
  return;
}
