-- Poonchuthi Farm Land (route /poonchuthi_farm_land, project_id 51): the hand-traced 6-plot map.
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard/project/wwdhewxagitayckzuygj/sql).
--
-- What it does, in one transaction:
--   1. If the older AI-made "Poonchuthi Farm Land" project (Create Plots, same /poonchuthi_farm_land
--      route) exists, it is removed together with its plots and map edits, so the plot list shows
--      only the new map. Stops without changing anything if that old project has any booking.
--   2. Uses projects.id 51 for Poonchuthi Farm Land (stops if id 51 is already another project).
--   3. Stops if project 51 already has a booking.
--   4. Replaces project 51's plot rows with plots 1-6 (status Available, area_sqft from the plan).
--   5. Resets the shared map-edits document for poonchuthi_farm_land.
-- Safe to run again.

begin;

do $$
declare v_old public.custom_projects%rowtype; v_name text; v_bookings int;
begin
  select * into v_old from public.custom_projects where slug = 'poonchuthi_farm_land' or route = '/poonchuthi_farm_land' limit 1;
  if found then
    select count(*) into v_bookings from public.bookings where project_id = v_old.project_id;
    if v_bookings > 0 then
      raise exception 'The old Create Plots project "%" has % booking(s). Nothing was changed.', v_old.name, v_bookings;
    end if;
    perform public.delete_custom_project(v_old.id);
  end if;

  select name into v_name from public.projects where id = 51;
  if v_name is not null and v_name not ilike '%poonchuthi farm%' then
    raise exception 'projects.id 51 is "%", not Poonchuthi Farm Land. Nothing was changed.', v_name;
  end if;
  select count(*) into v_bookings from public.bookings where project_id = 51;
  if v_bookings > 0 then
    raise exception 'Project 51 already has % booking(s). Nothing was changed.', v_bookings;
  end if;
end $$;

insert into public.projects (id, name, location, description, image, status, price_from, is_active)
overriding system value
values (51, 'Poonchuthi Farm Land', 'Poonchuthi, Melur, Madurai', 'Farm land plots 1-6 with 12 ft roads.', null, 'Selling Now', 0, true)
on conflict (id) do nothing;
select setval(pg_get_serial_sequence('public.projects', 'id'), greatest((select max(id) from public.projects), 51));

delete from public.plots where project_id = 51;

insert into public.plots (project_id, plot_number, area_sqft, status)
select 51, v.plot_number, v.area_sqft, 'Available'
from (values ('1', 12357), ('2', 12443), ('3', 12033), ('4', 12971), ('5', 11650), ('6', 11667)) as v(plot_number, area_sqft);

delete from public.map_edits where project_key = 'poonchuthi_farm_land';

commit;

-- Check: should return 6.
select count(*) as poonchuthi_farm_land_plots from public.plots where project_id = 51;
