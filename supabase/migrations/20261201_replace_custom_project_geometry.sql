-- Re-analyse an existing Create Plots project with AI and replace its plot map.
-- Atomic: replaces the geometry, the plot inventory and resets the shared map
-- edits in one transaction. Refused when the project has any booking or any
-- plot that is not Available, so sold / booked plots can never be lost.
-- Run once in the Supabase SQL editor (safe to run again).
create or replace function public.replace_custom_project_geometry(
  p_custom_project_id bigint,
  p_geometry jsonb,
  p_plot_rows jsonb,
  p_source_file_path text,
  p_source_file_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.custom_projects%rowtype;
  v_edit_key text;
  v_plot_count integer;
  v_old_path text;
begin
  if p_plot_rows is null or jsonb_typeof(p_plot_rows) <> 'array' or jsonb_array_length(p_plot_rows) < 1 then
    raise exception 'At least one plot is required';
  end if;
  if p_geometry is null or jsonb_typeof(p_geometry) <> 'object' or
     jsonb_typeof(p_geometry->'P') <> 'array' or jsonb_array_length(p_geometry->'P') <> jsonb_array_length(p_plot_rows) then
    raise exception 'Plot geometry and plot inventory do not match';
  end if;

  select * into v_project from public.custom_projects where id = p_custom_project_id for update;
  if not found then raise exception 'Project not found'; end if;

  if exists (select 1 from public.bookings where project_id = v_project.project_id) then
    raise exception 'PROJECT_HAS_BOOKINGS';
  end if;
  if exists (select 1 from public.plots where project_id = v_project.project_id and coalesce(status, 'Available') <> 'Available') then
    raise exception 'PROJECT_HAS_BOOKINGS';
  end if;

  v_old_path := v_project.source_file_path;
  v_edit_key := coalesce(nullif(v_project.geometry->>'key', ''), v_project.slug);

  update public.custom_projects
     set geometry = jsonb_set(p_geometry, '{key}', to_jsonb(v_edit_key)),
         source_file_path = coalesce(p_source_file_path, source_file_path),
         source_file_name = coalesce(p_source_file_name, source_file_name),
         updated_at = now()
   where id = p_custom_project_id;

  delete from public.plots where project_id = v_project.project_id;
  insert into public.plots (project_id, plot_number, area_sqft, status)
  select v_project.project_id, item->>'plot_number',
         case when coalesce(item->>'area_sqft', '') ~ '^[0-9]+$' and (item->>'area_sqft')::integer > 0
              then (item->>'area_sqft')::integer else 1200 end,
         'Available'
    from jsonb_array_elements(p_plot_rows) as rows(item)
   where nullif(trim(item->>'plot_number'), '') is not null;
  get diagnostics v_plot_count = row_count;
  if v_plot_count <> jsonb_array_length(p_plot_rows) then
    raise exception 'One or more plot rows were invalid; nothing was changed';
  end if;

  -- Old dimensions / label positions belong to the old outlines: start the map editor fresh.
  insert into public.map_edits (project_key, data, updated_at, updated_by)
  values (v_edit_key, jsonb_build_object(
      'lbl', '{}'::jsonb, 'area', '{}'::jsonb, 'pos', '{}'::jsonb, 'dm', '{}'::jsonb,
      'dmDel', '[]'::jsonb, 'dmAdd', '[]'::jsonb, 'colors', '{}'::jsonb,
      'mapColors', '{}'::jsonb, 'plotDetails', '{}'::jsonb, 'textStyles', '{}'::jsonb,
      'shapeFills', '{}'::jsonb, 'rate', 0), now(), null)
  on conflict (project_key) do update set data = excluded.data, updated_at = now(), updated_by = null;

  return jsonb_build_object('ok', true, 'plot_count', v_plot_count,
    'old_source_file_path', case when p_source_file_path is not null and p_source_file_path <> v_old_path then v_old_path end);
end;
$$;

revoke all on function public.replace_custom_project_geometry(bigint, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.replace_custom_project_geometry(bigint, jsonb, jsonb, text, text) to service_role;

select 'replace_custom_project_geometry ready' as status;
