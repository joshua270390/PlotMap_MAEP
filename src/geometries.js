// All built-in plot maps (shared by the plot map, the 3D view and the Quotations module).
import { P as V_P, G as V_G, LB as V_LB, DM as V_DM } from './data.js';
import { P as S_P, G as S_G, LB as S_LB, DM as S_DM, bounds as S_BOUNDS, plotAreaLabels as S_PLOT_AREA_LABELS, roadLabels as S_ROAD_LABELS, dimensionLabels as S_DIMENSION_LABELS } from './saraswathiGeometry.js';
import { P as SH_P, G as SH_G, LB as SH_LB, DM as SH_DM, bounds as SH_BOUNDS, plotAreaLabels as SH_PLOT_AREA_LABELS, roadLabels as SH_ROAD_LABELS, dimensionLabels as SH_DIMENSION_LABELS } from './shanmugaGeometry.js';
import { P as M1_P, G as M1_G, LB as M1_LB, DM as M1_DM, bounds as M1_BOUNDS, plotAreaLabels as M1_PLOT_AREA_LABELS, roadLabels as M1_ROAD_LABELS, dimensionLabels as M1_DIMENSION_LABELS } from './meenakshiPhase1Geometry.js';
import { P as M2_P, G as M2_G, LB as M2_LB, DM as M2_DM, bounds as M2_BOUNDS, plotAreaLabels as M2_PLOT_AREA_LABELS, roadLabels as M2_ROAD_LABELS, dimensionLabels as M2_DIMENSION_LABELS } from './meenakshiPhase2Geometry.js';
import { P as PF_P, G as PF_G, LB as PF_LB, DM as PF_DM, bounds as PF_BOUNDS, plotAreaLabels as PF_PLOT_AREA_LABELS, roadLabels as PF_ROAD_LABELS, dimensionLabels as PF_DIMENSION_LABELS, plotLabels as PF_PLOT_LABELS, cars as PF_CARS } from './poonchuthiFarmGeometry.js';
import { P as SF_P, G as SF_G, LB as SF_LB, DM as SF_DM, bounds as SF_BOUNDS, plotAreaLabels as SF_PLOT_AREA_LABELS, roadLabels as SF_ROAD_LABELS, dimensionLabels as SF_DIMENSION_LABELS, plotLabels as SF_PLOT_LABELS, cars as SF_CARS } from './sivagangaiFarmGeometry.js';
import { P as GC_P, G as GC_G, LB as GC_LB, DM as GC_DM, bounds as GC_BOUNDS, plotAreaLabels as GC_PLOT_AREA_LABELS, roadLabels as GC_ROAD_LABELS, dimensionLabels as GC_DIMENSION_LABELS, plotLabels as GC_PLOT_LABELS, cars as GC_CARS } from './graceCityGeometry.js';
import { MAP_DECOR } from './mapDecor.js';

export const GEOMETRIES = {
  velavan_nagar: { key: 'velavan_nagar', projectId: 1, P: V_P, G: V_G, LB: V_LB, DM: V_DM, bounds: { x: 369, y: 160, width: 2501, height: 3012 }, canvasWidth: 4400, canvasHeight: 3400, projectName: 'Velavan Nagar', layoutName: 'Kurayur layout' },
  saraswathi_garden: { key: 'saraswathi_garden', compact: true, projectId: 3, P: S_P, G: S_G, LB: S_LB, DM: S_DM, bounds: S_BOUNDS, plotAreaLabels: S_PLOT_AREA_LABELS, roadLabels: S_ROAD_LABELS, dimensionLabels: S_DIMENSION_LABELS, canvasWidth: 1760, canvasHeight: 2580, projectName: 'Saraswathi Gardens', layoutName: 'Saraswathi Gardens layout' },
  shanmuga_avenue: { key: 'shanmuga_avenue', compact: true, projectId: 2, P: SH_P, G: SH_G, LB: SH_LB, DM: SH_DM, bounds: SH_BOUNDS, plotAreaLabels: SH_PLOT_AREA_LABELS, roadLabels: SH_ROAD_LABELS, dimensionLabels: SH_DIMENSION_LABELS, projectName: 'Shanmuga Avenue', layoutName: 'Arasanur layout' },
  meenakshi_garden_phase1: { key: 'meenakshi_garden_phase1', compact: true, projectId: 4, P: M1_P, G: M1_G, LB: M1_LB, DM: M1_DM, bounds: M1_BOUNDS, plotAreaLabels: M1_PLOT_AREA_LABELS, roadLabels: M1_ROAD_LABELS, dimensionLabels: M1_DIMENSION_LABELS, projectName: 'Sri Meenakshi Garden - Phase 1', layoutName: 'Poonchuthi layout' },
  meenakshi_garden_phase2: { key: 'meenakshi_garden_phase2', compact: true, projectId: 5, P: M2_P, G: M2_G, LB: M2_LB, DM: M2_DM, bounds: M2_BOUNDS, plotAreaLabels: M2_PLOT_AREA_LABELS, roadLabels: M2_ROAD_LABELS, dimensionLabels: M2_DIMENSION_LABELS, projectName: 'Sri Meenakshi Garden - Phase 2', layoutName: 'Poonchuthi layout' },
  grace_city: { key: 'grace_city', compact: true, projectId: 6, P: GC_P, G: GC_G, LB: GC_LB, DM: GC_DM, bounds: GC_BOUNDS, plotAreaLabels: GC_PLOT_AREA_LABELS, roadLabels: GC_ROAD_LABELS, dimensionLabels: GC_DIMENSION_LABELS, plotLabels: GC_PLOT_LABELS, cars: GC_CARS, mapClass: 'grace-map', showTrees: true, noOpenLandDims: true, show3D: true, projectName: 'Grace City', layoutName: 'Chennampatti layout' },
  sivagangai_farm_land: { key: 'sivagangai_farm_land', compact: true, projectId: 50, P: SF_P, G: SF_G, LB: SF_LB, DM: SF_DM, bounds: SF_BOUNDS, plotAreaLabels: SF_PLOT_AREA_LABELS, roadLabels: SF_ROAD_LABELS, dimensionLabels: SF_DIMENSION_LABELS, plotLabels: SF_PLOT_LABELS, cars: SF_CARS, carScale: 0.72, mapClass: 'grace-map', showTrees: true, show3D: true, projectName: 'Sivagangai Farm Land', layoutName: 'Valuthani layout' },
  poonchuthi_farm_land: { key: 'poonchuthi_farm_land', compact: true, projectId: 51, P: PF_P, G: PF_G, LB: PF_LB, DM: PF_DM, bounds: PF_BOUNDS, plotAreaLabels: PF_PLOT_AREA_LABELS, roadLabels: PF_ROAD_LABELS, dimensionLabels: PF_DIMENSION_LABELS, plotLabels: PF_PLOT_LABELS, cars: PF_CARS, carScale: 0.62, mapClass: 'grace-map', showTrees: true, show3D: true, projectName: 'Poonchuthi Farm Land', layoutName: 'Poonchuthi layout' },
};
// Older maps: moving cars and centre dashes on the roads, trees around the layout and the 3D view (same as Grace City),
// keeping their own colours. Lanes and trees come from src/mapDecor.js.
Object.entries(MAP_DECOR).forEach(([key, decor]) => {
  const geo = GEOMETRIES[key];
  if (!geo) return;
  GEOMETRIES[key] = { ...geo, cars: decor.cars, carScale: decor.carScale, show3D: true, showTrees: true,
    bounds: decor.bounds || geo.bounds, plainDims: key === 'meenakshi_garden_phase1',
    G: { ...geo.G, ...(decor.trees ? { trees: decor.trees } : {}), ...(decor.dash && !(geo.G.dash || []).length ? { dash: decor.dash } : {}) } };
});


