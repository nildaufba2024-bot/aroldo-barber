-- Run only in the Aroldo Barber homologation project after 001.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('aroldo-public','aroldo-public',true,26214400,
    array['image/jpeg','image/png','image/webp','video/mp4','video/webm']),
  ('aroldo-private','aroldo-private',false,26214400,
    array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict(id) do nothing;

-- Public URLs are read-only. Object listing and every write require a profile.
create policy aroldo_public_media_admin_read on storage.objects for select to authenticated
  using (bucket_id='aroldo-public' and (select aroldo_private.has_role()));
create policy aroldo_private_media_admin_read on storage.objects for select to authenticated
  using (bucket_id='aroldo-private' and (select aroldo_private.has_role()));
create policy aroldo_media_admin_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('aroldo-public','aroldo-private')
    and (select aroldo_private.has_role())
    and name ~ '^(services|styles|gallery|prosthesis|business)/[a-f0-9]{64}[.](jpg|png|webp|mp4|webm)$');
-- Existing files are immutable; replacement uploads a new hash and changes one DB reference.
create policy aroldo_media_technical_delete on storage.objects for delete to authenticated
  using (bucket_id in ('aroldo-public','aroldo-private')
    and (select aroldo_private.has_role('technical')));
