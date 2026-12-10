-- K2Life.ai for Windows: backups of project files. Each account reads and writes only its own folder
-- (<user id>/<project>/<file>/<time>); the app keeps the last 10 versions of a file. 5 MB per file.
insert into storage.buckets (id, name, public, file_size_limit)
values ('backups', 'backups', false, 5242880)
on conflict (id) do nothing;

drop policy if exists "backups: own read" on storage.objects;
drop policy if exists "backups: own insert" on storage.objects;
drop policy if exists "backups: own delete" on storage.objects;

create policy "backups: own read" on storage.objects for select to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "backups: own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "backups: own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'backups' and (storage.foldername(name))[1] = auth.uid()::text);
