-- Exclusive Aroldo Barber homologation project. No booking tables.
create schema if not exists aroldo_private;
revoke all on schema aroldo_private from public, anon;
grant usage on schema aroldo_private to anon, authenticated;

create table public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('technical','commercial')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create function aroldo_private.has_role(required_role text default 'commercial')
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_profiles p
    where p.user_id = (select auth.uid())
      and (p.role = 'technical' or (required_role = 'commercial' and p.role = 'commercial')));
$$;
revoke all on function aroldo_private.has_role(text) from public;
grant execute on function aroldo_private.has_role(text) to anon, authenticated;

create table public.service_categories (
  id text primary key check (id ~ '^[a-z0-9_-]{2,40}$'),
  label text not null check (length(trim(label)) between 1 and 60),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.style_categories (like public.service_categories including all);
create table public.gallery_categories (like public.service_categories including all);

create table public.services (
  id uuid primary key,
  name text not null check (length(trim(name)) between 1 and 100),
  description text not null default '' check (length(description) <= 600),
  price_cents integer check (price_cents between 0 and 10000000),
  category_id text not null references public.service_categories(id) on update cascade,
  image_ref text not null default '',
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.styles (
  id uuid primary key,
  name text not null check (length(trim(name)) between 1 and 100),
  description text not null default '' check (length(description) <= 600),
  category_id text not null references public.style_categories(id) on update cascade,
  image_ref text not null default '',
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.gallery_items (
  id uuid primary key,
  media_type text not null check (media_type in ('image','video')),
  src_ref text not null check (length(trim(src_ref)) > 0),
  thumb_ref text not null default '', poster_ref text not null default '',
  caption text not null default '' check (length(caption) <= 100),
  category_id text not null references public.gallery_categories(id) on update cascade,
  source_url text not null default '' check (source_url = '' or source_url ~ '^https://'),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  active boolean not null default true, cover boolean not null default false,
  updated_at timestamptz not null default now()
);
create unique index gallery_one_active_cover_per_category on public.gallery_items(category_id)
  where active and cover and media_type = 'image';

create table public.prosthesis_content (
  id smallint primary key default 1 check (id = 1),
  title text not null default '' check (length(title) <= 120),
  description text not null default '' check (length(description) <= 900),
  image_ref text not null default '', video_ref text not null default '', poster_ref text not null default '',
  updated_at timestamptz not null default now()
);
create table public.prosthesis_transformations (
  id uuid primary key, before_ref text not null, after_ref text not null,
  caption text not null default '' check (length(caption) <= 120),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  published boolean not null default false,
  updated_at timestamptz not null default now(),
  check (length(trim(before_ref)) > 0 and length(trim(after_ref)) > 0 and before_ref <> after_ref),
  check (not published or
    (before_ref ~ '^/(assets|media/public)/' and after_ref ~ '^/(assets|media/public)/'))
);

create table public.opening_hours (
  weekday smallint primary key check (weekday between 0 and 6),
  opens time, closes time, break_start time, break_end time,
  updated_at timestamptz not null default now(),
  check ((opens is null and closes is null and break_start is null and break_end is null)
    or (opens is not null and closes is not null and opens < closes
      and ((break_start is null and break_end is null)
        or (break_start is not null and break_end is not null
          and opens <= break_start and break_start < break_end and break_end <= closes))))
);
create table public.exceptional_hours (
  day date primary key, closed boolean not null default true,
  opens time, closes time, break_start time, break_end time,
  label text not null default '' check (length(label) <= 80),
  updated_at timestamptz not null default now(),
  check ((closed and opens is null and closes is null and break_start is null and break_end is null)
    or (not closed and opens is not null and closes is not null and opens < closes
      and ((break_start is null and break_end is null)
        or (break_start is not null and break_end is not null
          and opens <= break_start and break_start < break_end and break_end <= closes))))
);
create table public.manual_status (
  id smallint primary key default 1 check (id = 1),
  status text not null default 'auto' check (status in ('auto','open','closed')),
  until_at timestamptz,
  updated_at timestamptz not null default now(),
  check ((status = 'auto' and until_at is null) or (status <> 'auto' and until_at is not null))
);
create table public.business_settings (
  id smallint primary key default 1 check (id = 1),
  phone text not null default '' check (length(phone) <= 30),
  whatsapp text not null default '' check (length(whatsapp) <= 30),
  instagram text not null default '' check (instagram = '' or instagram ~ '^https://www[.]instagram[.]com/'),
  address text not null default '' check (length(address) <= 250),
  map_url text not null default '' check (map_url = '' or map_url ~ '^https://'),
  headline text not null default '' check (length(headline) <= 160),
  intro text not null default '' check (length(intro) <= 400),
  video_ref text not null default '', video_poster_ref text not null default '',
  updated_at timestamptz not null default now()
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  table_name text not null, row_key text not null,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_data jsonb, new_data jsonb, at timestamptz not null default now()
);
create index services_visible_order on public.services(category_id, sort_order, id) where active;
create index styles_visible_order on public.styles(category_id, sort_order, id) where active;
create index gallery_visible_order on public.gallery_items(category_id, sort_order, id) where active;
create index audit_recent on public.audit_log(at desc, id desc);
create index audit_actor_recent on public.audit_log(actor_id, at desc);

create function aroldo_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create function aroldo_private.record_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log(actor_id, table_name, row_key, action, old_data, new_data)
  values ((select auth.uid()), tg_table_name,
    coalesce(to_jsonb(new)->>'id',to_jsonb(old)->>'id',to_jsonb(new)->>'weekday',
      to_jsonb(old)->>'weekday',to_jsonb(new)->>'day',to_jsonb(old)->>'day',
      to_jsonb(new)->>'user_id',to_jsonb(old)->>'user_id'),
    tg_op, case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end);
  return coalesce(new, old);
end; $$;
revoke all on function aroldo_private.touch_updated_at() from public, anon, authenticated;
revoke all on function aroldo_private.record_change() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['admin_profiles','service_categories','style_categories','gallery_categories',
    'services','styles','gallery_items','prosthesis_content','prosthesis_transformations',
    'opening_hours','exceptional_hours','manual_status','business_settings'] loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function aroldo_private.touch_updated_at()',t,t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function aroldo_private.record_change()',t,t);
  end loop;
end $$;

do $$ declare t text; begin
  foreach t in array array['admin_profiles','service_categories','style_categories','gallery_categories',
    'services','styles','gallery_items','prosthesis_content','prosthesis_transformations',
    'opening_hours','exceptional_hours','manual_status','business_settings','audit_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated',t);
  end loop;
end $$;
grant select on public.service_categories,public.style_categories,public.gallery_categories,
  public.services,public.styles,public.gallery_items,public.prosthesis_content,
  public.prosthesis_transformations,public.opening_hours,public.exceptional_hours,
  public.manual_status,public.business_settings to anon,authenticated;
grant insert,update,delete on public.service_categories,public.style_categories,
  public.gallery_categories,public.services,public.styles,public.gallery_items,
  public.prosthesis_content,public.prosthesis_transformations,public.opening_hours,
  public.exceptional_hours,public.manual_status,public.business_settings to authenticated;
grant select on public.admin_profiles,public.audit_log to authenticated;

create policy admin_profile_read on public.admin_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select aroldo_private.has_role('technical')));
create policy audit_technical_read on public.audit_log for select to authenticated
  using ((select aroldo_private.has_role('technical')));
do $$ declare t text; begin
  foreach t in array array['service_categories','style_categories','gallery_categories',
    'services','styles','gallery_items','prosthesis_content','prosthesis_transformations',
    'opening_hours','exceptional_hours','manual_status','business_settings'] loop
    execute format('create policy %I_admin_insert on public.%I for insert to authenticated with check ((select aroldo_private.has_role()))',t,t);
    execute format('create policy %I_admin_update on public.%I for update to authenticated using ((select aroldo_private.has_role())) with check ((select aroldo_private.has_role()))',t,t);
    execute format('create policy %I_admin_delete on public.%I for delete to authenticated using ((select aroldo_private.has_role()))',t,t);
  end loop;
end $$;
create policy service_categories_read on public.service_categories for select to anon,authenticated
  using (active or (select aroldo_private.has_role()));
create policy style_categories_read on public.style_categories for select to anon,authenticated
  using (active or (select aroldo_private.has_role()));
create policy gallery_categories_read on public.gallery_categories for select to anon,authenticated
  using (active or (select aroldo_private.has_role()));
create policy services_read on public.services for select to anon,authenticated
  using ((active and exists(select 1 from public.service_categories c where c.id=category_id and c.active)) or (select aroldo_private.has_role()));
create policy styles_read on public.styles for select to anon,authenticated
  using ((active and exists(select 1 from public.style_categories c where c.id=category_id and c.active)) or (select aroldo_private.has_role()));
create policy gallery_read on public.gallery_items for select to anon,authenticated
  using ((active and exists(select 1 from public.gallery_categories c where c.id=category_id and c.active)) or (select aroldo_private.has_role()));
create policy transformations_read on public.prosthesis_transformations for select to anon,authenticated
  using (published or (select aroldo_private.has_role()));
create policy prosthesis_read on public.prosthesis_content for select to anon,authenticated using (true);
create policy opening_hours_read on public.opening_hours for select to anon,authenticated using (true);
create policy exceptional_hours_read on public.exceptional_hours for select to anon,authenticated using (true);
create policy manual_status_read on public.manual_status for select to anon,authenticated using (true);
create policy business_settings_read on public.business_settings for select to anon,authenticated using (true);

-- First technical profile is bootstrapped manually after an Auth invitation.
create function public.set_admin_role(target_user uuid,new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select aroldo_private.has_role('technical')) then
    raise exception 'Acesso técnico necessário' using errcode='42501';
  end if;
  if new_role not in ('technical','commercial') then
    raise exception 'Perfil inválido' using errcode='22023';
  end if;
  lock table public.admin_profiles in share row exclusive mode;
  if new_role = 'commercial'
     and exists (select 1 from public.admin_profiles where user_id = target_user and role = 'technical')
     and (select count(*) from public.admin_profiles where role = 'technical') = 1 then
    raise exception 'O último administrador técnico não pode ser rebaixado' using errcode='42501';
  end if;
  insert into public.admin_profiles(user_id,role) values(target_user,new_role)
  on conflict(user_id) do update set role=excluded.role;
end; $$;
revoke all on function public.set_admin_role(uuid,text) from public,anon;
grant execute on function public.set_admin_role(uuid,text) to authenticated;
