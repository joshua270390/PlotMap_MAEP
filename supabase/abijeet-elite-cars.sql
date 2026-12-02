-- Bigger cars on Abijeet Avenue and Elite Avenue, and Elite Avenue cars kept on the road.
-- Run once in the Supabase SQL Editor after the app update (PR) is merged. Only the car settings change.

update public.custom_projects
set geometry = jsonb_set(jsonb_set(geometry, '{carScale}', '1.6'), '{cars}', '[[[150.0, 262.5], [1990.0, 777.1]], [[1862.5, 405.0], [1798.8, 970.0]]]'::jsonb), updated_at = now()
where slug = 'abijeet_avenue' and project_id = 52;

update public.custom_projects
set geometry = jsonb_set(jsonb_set(geometry, '{carScale}', '1.5'), '{cars}', '[[[50, 401.6], [661.0, 473.0]], [[661.0, 473.0], [1740, 382.6]], [[1825.2, 280], [2008.0, 1430]], [[184, 1072.8], [1830, 1072.8]]]'::jsonb), updated_at = now()
where slug = 'elite_avenue' and project_id = 53;

select slug, geometry->'carScale' as car_size, jsonb_array_length(geometry->'cars') as car_lanes
from public.custom_projects where slug in ('abijeet_avenue', 'elite_avenue');
