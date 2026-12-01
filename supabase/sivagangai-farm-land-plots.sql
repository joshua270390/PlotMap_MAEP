-- Sivagangai Farm Land (route /sivagangai_farm_land, project_id 50): create the project and its 16 plots.
-- Run once in the Supabase SQL Editor (https://supabase.com/dashboard/project/wwdhewxagitayckzuygj/sql).
--
-- What it does, in one transaction:
--   1. Uses projects.id 50 for Sivagangai Farm Land (stops if id 50 is already another project).
--   2. Stops if project 50 already has a booking, so no customer data is lost.
--   3. Replaces project 50's plot rows with plots 1-16 (status Available, area_sqft 1200 placeholder:
--      the table requires a value above 0; the map shows the geometry's area, not this column).
--   4. Resets the shared map-edits document for sivagangai_farm_land.
-- Safe to run again.

begin;

do $$
declare v_name text; v_bookings int;
begin
  select name into v_name from public.projects where id = 50;
  if v_name is not null and v_name not ilike '%sivaga%' then
    raise exception 'projects.id 50 is "%", not Sivagangai Farm Land. Nothing was changed.', v_name;
  end if;
  select count(*) into v_bookings from public.bookings where project_id = 50;
  if v_bookings > 0 then
    raise exception 'Project 50 already has % booking(s). Nothing was changed.', v_bookings;
  end if;
end $$;

insert into public.projects (id, name, location, description, image, status, price_from, is_active)
overriding system value
values (50, 'Sivagangai Farm Land', 'Valuthani (R), Sivaganga', 'Farm land plots, S.No. 152/1, 152/2, 152/3.', null, 'Selling Now', 0, true)
on conflict (id) do nothing;
select setval(pg_get_serial_sequence('public.projects', 'id'), greatest((select max(id) from public.projects), 50));

delete from public.plots where project_id = 50;

insert into public.plots (project_id, plot_number, area_sqft, status)
select 50, v.plot_number, 1200, 'Available'
from (values ('1'), ('2'), ('3'), ('4'), ('5'), ('6'), ('7'), ('8'),
             ('9'), ('10'), ('11'), ('12'), ('13'), ('14'), ('15'), ('16')) as v(plot_number);

delete from public.map_edits where project_key = 'sivagangai_farm_land';

commit;

-- Check: should return 16.
select count(*) as sivagangai_farm_land_plots from public.plots where project_id = 50;
