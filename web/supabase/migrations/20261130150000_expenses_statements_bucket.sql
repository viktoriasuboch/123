-- expenses_statements_bucket — private Storage bucket for original bank
-- statement files (PLT-20, stage 2). No storage policies: uploads and
-- downloads go through service_role only.

insert into storage.buckets (id, name, public, file_size_limit)
values ('statements', 'statements', false, 20971520)
on conflict (id) do nothing;
