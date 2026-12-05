# Velavan Nagar plot map (React + Vite, deploys on Vercel)

- `src/` React app (map, enquiry form). `src/data.js` plot/road data, `src/config.js` company, phone, rate.
- `api/enquiry.js` saves an enquiry (looks up `plots.id` from the plot number, then inserts into `bookings`).
- `api/plots.js` returns live plot status so Booked/Sold show on the map for every visitor.

## Deploy
1. Push to GitHub, then Vercel > Add New > Project > import. Preset is detected as **Vite**.
2. Environment Variables: `SUPABASE_URL`, `SUPABASE_KEY` (anon key), `PROJECT_ID=1`, `DEBUG=false`. Redeploy after changing them.

## Local
1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL`, `SUPABASE_KEY`, `PROJECT_ID` (restart after editing).
3. `npm run dev`. A small dev shim (`dev-api.js`) serves `/api/enquiry` and `/api/plots` locally. `npx vercel dev` also works.

## If the form shows HTTP 404
The `/api` route is missing where the page is running. On Vercel, open `https://YOUR-SITE/api/plots` in the browser. It must return JSON (`{"ok":true,...}`). A 404 page means Vercel did not deploy the `api/` folder: the project **Root Directory** (Settings > General) must be the folder that contains `api/`, `src/` and `package.json`, not its parent.

## Notes
- Admin panel (button at the bottom of the map, PIN in `src/config.js`, default 1234): edit plot number, area and number position, add/edit/delete dimension labels, set the rate, export/import/reset. These edits are saved **in that browser only** (same as the old version); use Export/Import to move them. Plot status is not edited here: it comes from the Supabase `plots` table (Available / Booked / Sold) and the map updates within about a minute.
- The enquiry sends the plot number shown on the map, so a renamed plot must have the same `plot_number` in the database.
- Price rows are hidden while `RATE` in `src/config.js` is 0.
- Enquiry protection: same-site check, honeypot, validation, best-effort rate limit per instance. Errors are in Vercel > Logs.


## Employee map-editor accounts

1. Run `supabase/employee-accounts.sql` once in the Supabase SQL Editor.
2. In Netlify environment variables, configure:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (recommended; never expose this in client-side code)
   - `ADMIN_PIN` (existing Admin PIN)
   - `EMPLOYEE_SESSION_SECRET` (a private random secret; generate one with `openssl rand -base64 48`)
   - Optional: `EMPLOYEES_TABLE=employees`
3. Trigger a new Netlify deploy after setting the variables.

Admins create employee accounts from Dashboard → Users. Employees sign in with their username and password and are restricted to Plot lists and map editing. Employee passwords are stored as scrypt hashes; employee sessions expire after 12 hours. Employee map-status changes are limited to Available and Reserved; Booked/Sold and all booking/customer APIs remain Admin-only.

**Map edit persistence note:** existing plot geometry, labels, colours and rate edits are still saved in the browser's local storage, as before. An employee's geometry/label edits therefore remain on that browser unless exported/imported; this change does not introduce shared cross-device map-edit storage.


## Sri Meenakshi Garden (Phase 1 and Phase 2)

Two projects share the same workflow and design as Velavan Nagar, Saraswathi Garden and Shanmuga Avenue:

| Project | Route | `project_id` | Geometry | Plots |
| --- | --- | --- | --- | --- |
| Sri Meenakshi Garden - Phase 1 | `/meenakshi_garden_phase1` | 4 | `src/meenakshiPhase1Geometry.js` | 42 |
| Sri Meenakshi Garden - Phase 2 | `/meenakshi_garden_phase2` | 5 | `src/meenakshiPhase2Geometry.js` | 49 |


## Grace City

Same workflow and design as the projects above; only the plot map geometry is new.

| Project | Route | `project_id` | Geometry | Plots |
| --- | --- | --- | --- | --- |
| Grace City | `/grace_city` | 6 | `src/graceCityGeometry.js` | 177 |

1. Run `supabase/grace-city-plots.sql` once in the Supabase SQL Editor. It replaces project 6's plot rows with the 177 on the map, and stops without changing anything if id 6 is another project or project 6 already has bookings.
2. Deploy. The map is at `/grace_city/layout`.

Notes:
- Plot IDs are the plan numbers. The ten suffixed plots use inventory IDs 174–183 and show their plan number through `plotLabels`: 174 = 4A, 175 = 12A, 176 = 12B, 177 = 12C, 178 = 21A, 179 = 54A, 180 = 62A, 181 = 95A, 182 = 95B, 183 = 134-B. Their `plots.plot_number` is the inventory ID.
- Plot areas are 0 on the map until the Sq.ft. list is added (set `P` column 5 in the geometry, or per plot in Admin). `plots.area_sqft` holds 1200 as a placeholder because the table requires a value above 0.
- Dimension labels (`LB`) are the metre values printed on the layout plan.
- Look: white plots, black roads, trees around the boundary and moving cars. These are opt-in per geometry (`mapClass: 'grace-map'`, `showTrees`, `cars`), so the other projects are unchanged.


## Sivagangai Farm Land

Same workflow and Grace City look; only the plot map geometry is new.

| Project | Route | `project_id` | Geometry | Plots |
| --- | --- | --- | --- | --- |
| Sivagangai Farm Land | `/sivagangai_farm_land` | 50 | `src/sivagangaiFarmGeometry.js` | 16 |

1. Run `supabase/sivagangai-farm-land-plots.sql` once in the Supabase SQL Editor. It creates project 50 and its 16 plot rows, and stops without changing anything if id 50 is another project or already has bookings.
2. Deploy. Landing page `/sivagangai_farm_land`, map `/sivagangai_farm_land/layout`.

Notes:
- Traced from the supplied layout image (S.No. 152/1: plots 9, 10, 12, 13, 15, 16 · 152/2: 11, 14 · 152/3: 1–8). Existing roads on the west and north-east/east sides, two 12 ft internal roads.
- Plot areas and dimensions are not in the geometry (the image was too small to read them reliably). Add dimensions with the dimension Excel upload; areas per plot in Admin.

## Poonchuthi Farm Land

| Project | Route | `project_id` | Geometry | Plots |
| --- | --- | --- | --- | --- |
| Poonchuthi Farm Land | `/poonchuthi_farm_land` | 51 | `src/poonchuthiFarmGeometry.js` | 6 |

1. Run `supabase/poonchuthi-farm-land-plots.sql` once. It removes the older Create Plots project on the same route (only if it has no bookings), then creates project 51 with plots 1–6 and their plan sq.ft.
2. Deploy. Landing page `/poonchuthi_farm_land`, map `/poonchuthi_farm_land/layout`.

Notes: traced from the plan "Plots 1–6 – individual dimensions (feet)". Plot areas are the plan's sq.ft and `LB` holds the plan's side lengths in feet. The projects API hides any Create Plots project whose slug matches a built-in map.

## Dimension Excel upload (Admin Studio)

Admin Edit → **Dimension → Upload dimension Excel** (`.xlsx`, `.xls` or `.csv`). The sheet needs a plot-number column and **North, South, East, West** columns (header row can be anywhere near the top). Each value is placed just inside that side of the plot: North/South horizontal, East/West vertical. Only the plots in the sheet change: their old labels are replaced, every other dimension stays. Saved like any other Admin edit (shared map edits, Undo works). **Restore plan dimensions** brings back plan labels removed earlier, on plots that have no uploaded values. **Download blank template** gives a CSV with every plot number of the current map. Plot numbers not on the map are listed after the upload.

## 3D view

Maps whose geometry sets `show3D: true` (Grace City) get a yellow **3D** button. It opens a full-screen three.js view built from the same geometry: plots with live status colours, roads, parks, trees, street lights and moving cars; camera presets, Availability/Design colouring, Day/Golden hour/Night, Live. Tapping a plot opens the usual plot details. three.js and the Excel reader load only when used.

## Plot numbers (read before changing maps, bookings or imports)

Every plot has two numbers:

- **Inventory number** – the plot's id in the map geometry (`P` rows) and `plots.plot_number` in Supabase. Bookings, status, customer details, Excel imports and admin pins use this.
- **Label** – the number painted on the map (`geometry.plotLabels[id]`, or the id). On renumbered maps (Elite Avenue, Abijeet Avenue, Grace City 4A…) a label can equal *another* plot's inventory number.

Always convert with `src/plotKeys.js` (`valueForPlot`, `idForInventoryNumber`, `idForLabel`, `mapPointFromScreen`) – never look data up by label first, and add the viewBox origin when turning a click into map coordinates.

Checks: `npm test` (runs before every build, so a broken rule blocks the Netlify deploy) and `tests/e2e_maps.py` (browser checks on every map; runs on every pull request via `.github/workflows/map-checks.yml`).
