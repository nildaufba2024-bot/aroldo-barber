-- Atomic writes for the two multi-row editor forms. Runs with caller RLS privileges.
create function public.aroldo_save_hours(payload jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare item jsonb; seen smallint[] := '{}'; status_value text; until_value timestamptz;
begin
  if not (select aroldo_private.has_role()) then
    raise exception 'Acesso administrativo necessário' using errcode='42501';
  end if;
  if jsonb_typeof(payload->'weekly') <> 'array' or jsonb_array_length(payload->'weekly') <> 7
     or jsonb_typeof(payload->'exceptions') <> 'array' or jsonb_array_length(payload->'exceptions') > 120 then
    raise exception 'Expediente inválido' using errcode='22023';
  end if;
  for item in select value from jsonb_array_elements(payload->'weekly') loop
    if (item->>'weekday')::smallint = any(seen) then
      raise exception 'Dia repetido' using errcode='22023';
    end if;
    seen := array_append(seen,(item->>'weekday')::smallint);
    insert into public.opening_hours(weekday,opens,closes,break_start,break_end)
    values ((item->>'weekday')::smallint,nullif(item->>'opens','')::time,
      nullif(item->>'closes','')::time,nullif(item->>'breakStart','')::time,
      nullif(item->>'breakEnd','')::time)
    on conflict(weekday) do update set opens=excluded.opens,closes=excluded.closes,
      break_start=excluded.break_start,break_end=excluded.break_end;
  end loop;
  delete from public.exceptional_hours where day not in
    (select (value->>'day')::date from jsonb_array_elements(payload->'exceptions'));
  for item in select value from jsonb_array_elements(payload->'exceptions') loop
    insert into public.exceptional_hours(day,closed,opens,closes,break_start,break_end,label)
    values ((item->>'day')::date,coalesce((item->>'closed')::boolean,false),
      nullif(item->>'opens','')::time,nullif(item->>'closes','')::time,
      nullif(item->>'breakStart','')::time,nullif(item->>'breakEnd','')::time,
      coalesce(item->>'label',''))
    on conflict(day) do update set closed=excluded.closed,opens=excluded.opens,
      closes=excluded.closes,break_start=excluded.break_start,break_end=excluded.break_end,
      label=excluded.label;
  end loop;
  status_value := coalesce(payload->'manual'->>'status','auto');
  until_value := nullif(payload->'manual'->>'until','')::timestamptz;
  if status_value <> 'auto' and (until_value is null or until_value <= now() or until_value > now()+interval '7 days') then
    raise exception 'Prazo manual inválido' using errcode='22023';
  end if;
  insert into public.manual_status(id,status,until_at)
  values (1,status_value,case when status_value='auto' then null else until_value end)
  on conflict(id) do update set status=excluded.status,until_at=excluded.until_at;
  return jsonb_build_object('saved',true,'weekly',7);
end; $$;
revoke all on function public.aroldo_save_hours(jsonb) from public,anon;
grant execute on function public.aroldo_save_hours(jsonb) to authenticated;

create function public.aroldo_save_prosthesis(payload jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare item jsonb; entries jsonb;
begin
  if not (select aroldo_private.has_role()) then
    raise exception 'Acesso administrativo necessário' using errcode='42501';
  end if;
  entries := payload->'transformations';
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) > 30 then
    raise exception 'Antes e depois inválidos' using errcode='22023';
  end if;
  insert into public.prosthesis_content(id,title,description,image_ref,video_ref,poster_ref)
  values (1,coalesce(payload->>'title',''),coalesce(payload->>'description',''),
    coalesce(payload->>'image',''),coalesce(payload->>'video',''),coalesce(payload->>'poster',''))
  on conflict(id) do update set title=excluded.title,description=excluded.description,
    image_ref=excluded.image_ref,video_ref=excluded.video_ref,poster_ref=excluded.poster_ref;
  delete from public.prosthesis_transformations where id not in
    (select (value->>'id')::uuid from jsonb_array_elements(entries) where value ? 'id');
  for item in select value from jsonb_array_elements(entries) loop
    insert into public.prosthesis_transformations(id,before_ref,after_ref,caption,sort_order,published)
    values (coalesce((item->>'id')::uuid,gen_random_uuid()),item->>'before',item->>'after',
      coalesce(item->>'caption',''),coalesce((item->>'order')::integer,0),
      coalesce((item->>'published')::boolean,false))
    on conflict(id) do update set before_ref=excluded.before_ref,after_ref=excluded.after_ref,
      caption=excluded.caption,sort_order=excluded.sort_order,published=excluded.published;
  end loop;
  return jsonb_build_object('saved',true,'transformations',jsonb_array_length(entries));
end; $$;
revoke all on function public.aroldo_save_prosthesis(jsonb) from public,anon;
grant execute on function public.aroldo_save_prosthesis(jsonb) to authenticated;
