const PROJECTS = [
  {
    id: "velavan-nagar",
    slug: "velavan_nagar",
    name: "Velavan Nagar",
    layout: "Kurayur layout",
    location: "Madurai, Tamil Nadu",
    description: "Open the Velavan Nagar interactive plot layout and view plot details.",
    mapKey: "velavan_nagar",
    mapReady: true,
  },
  {
    id: "saraswathi-garden",
    slug: "saraswathi_garden",
    name: "Saraswathi Garden",
    layout: "Saraswathi Garden layout",
    location: "Madurai, Tamil Nadu",
    description: "Open the Saraswathi Garden interactive plot layout and view plot details.",
    mapKey: "saraswathi_garden",
    mapReady: true,
  },
  {
    id: "shanmuga-avenue",
    slug: "shanmuga_avenue",
    name: "Shanmuga Avenue",
    layout: "Arasanur layout",
    location: "Sivagangai, Tamil Nadu",
    description: "Open the Shanmuga Avenue interactive plot layout and view plot details.",
    mapKey: "shanmuga_avenue",
    mapReady: true,
  },
  {
    id: "meenakshi-garden-phase1",
    slug: "meenakshi_garden_phase1",
    name: "Sri Meenakshi Garden - Phase 1",
    layout: "Poonchuthi layout",
    location: "Poonchuthi, Melur, Madurai",
    description: "Open the Sri Meenakshi Garden Phase 1 interactive plot layout and view plot details.",
    mapKey: "meenakshi_garden_phase1",
    mapReady: true,
  },
  {
    id: "meenakshi-garden-phase2",
    slug: "meenakshi_garden_phase2",
    name: "Sri Meenakshi Garden - Phase 2",
    layout: "Poonchuthi layout",
    location: "Poonchuthi, Melur, Madurai",
    description: "Open the Sri Meenakshi Garden Phase 2 interactive plot layout and view plot details.",
    mapKey: "meenakshi_garden_phase2",
    mapReady: true,
  },
  {
    id: "grace-city",
    slug: "grace_city",
    name: "Grace City",
    layout: "Chennampatti layout",
    location: "Kallikudi – Chennampatti, Madurai",
    description: "Open the Grace City interactive plot layout and view plot details.",
    mapKey: "grace_city",
    mapReady: true,
  },
  {
    id: "sivagangai-farm-land",
    slug: "sivagangai_farm_land",
    name: "Sivagangai Farm Land",
    layout: "Valuthani layout",
    location: "Valuthani (R), Sivaganga",
    description: "Open the Sivagangai Farm Land interactive plot layout and view plot details.",
    mapKey: "sivagangai_farm_land",
    mapReady: true,
  },
  {
    id: "poonchuthi-farm-land",
    slug: "poonchuthi_farm_land",
    name: "Poonchuthi Farm Land",
    layout: "Poonchuthi layout",
    location: "Poonchuthi, Melur, Madurai",
    description: "Open the Poonchuthi Farm Land interactive plot layout and view plot details.",
    mapKey: "poonchuthi_farm_land",
    mapReady: true,
  },
];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
const config = () => ({
  url: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
  key: (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "").trim(),
  table: process.env.CUSTOM_PROJECTS_TABLE || "custom_projects",
});
export default async function handler(request) {
  if (request.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);
  const c = config();
  if (!c.url || !c.key) return json({ ok: true, projects: PROJECTS, warning: "Custom projects are unavailable until the Supabase Create Plots setup is configured. Existing projects remain available." });
  try {
    const query = new URLSearchParams({ select: "id,project_id,slug,name,description,location,route,source_file_name,geometry,created_at,updated_at", order: "created_at.asc" });
    const response = await fetch(c.url + "/rest/v1/" + encodeURIComponent(c.table) + "?" + query, {
      headers: { apikey: c.key, Authorization: "Bearer " + c.key, Accept: "application/json" },
      signal: AbortSignal.timeout(12000),
    });
    const rows = await response.json().catch(() => []);
    if (!response.ok) {
      console.error("[projects] Custom project lookup failed:", response.status);
      return json({ ok: true, projects: PROJECTS, warning: "Custom projects could not be loaded. Existing built-in projects remain available; check the Create Plots SQL setup." });
    }
    const custom = (Array.isArray(rows) ? rows : []).map(row => ({
      ...row, id: "custom-" + row.id, customProjectId: row.id,
      slug: row.slug, mapKey: row.geometry?.key || row.slug, mapReady: true,
      layout: row.name + " layout", geometry: row.geometry, route: row.route,
    }));
    // A built-in map with the same slug replaces an older Create Plots project of that name.
    // Newly created projects are listed after the built-in ones, oldest first.
    return json({ ok: true, projects: [...PROJECTS, ...custom.filter(item => !PROJECTS.some(project => project.slug === item.slug))] });
  } catch (error) {
    console.error("[projects] Lookup failed:", error?.message || error);
    return json({ ok: true, projects: PROJECTS, warning: "Custom projects could not be loaded. Existing built-in projects remain available; check the Supabase connection." });
  }
}
