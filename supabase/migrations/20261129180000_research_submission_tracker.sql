create table if not exists public.research_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_title text not null check (length(trim(paper_title)) > 0),
  conference_name text not null check (length(trim(conference_name)) > 0),
  conference_website text,
  submitted_at date not null,
  status text not null default 'submitted'
    check (status in ('submitted', 'under_review', 'accepted', 'rejected', 'revision_requested', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists research_submissions_user_submitted_idx
  on public.research_submissions (user_id, submitted_at desc);

alter table public.research_submissions enable row level security;

drop policy if exists "Users manage their research submissions" on public.research_submissions;
create policy "Users manage their research submissions"
  on public.research_submissions
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Guides read their students research submissions" on public.research_submissions;
create policy "Guides read their students research submissions"
  on public.research_submissions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.group_members guide
      join public.group_members student on student.group_id = guide.group_id
      where guide.user_id = auth.uid()
        and guide.membership_role = 'guide'
        and student.user_id = research_submissions.user_id
        and student.membership_role = 'student'
    )
  );

create table if not exists public.research_submission_versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  version_label text not null check (length(trim(version_label)) > 0),
  file_path text not null unique,
  created_at timestamptz not null default now(),
  constraint research_submission_versions_owner_fk
    foreign key (submission_id, user_id)
    references public.research_submissions(id, user_id)
    on delete cascade
);

create index if not exists research_submission_versions_submission_created_idx
  on public.research_submission_versions (submission_id, created_at desc);

alter table public.research_submission_versions enable row level security;

drop policy if exists "Users manage their research submission versions" on public.research_submission_versions;
create policy "Users manage their research submission versions"
  on public.research_submission_versions
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Guides read their students research paper versions" on public.research_submission_versions;
create policy "Guides read their students research paper versions"
  on public.research_submission_versions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.group_members guide
      join public.group_members student on student.group_id = guide.group_id
      where guide.user_id = auth.uid()
        and guide.membership_role = 'guide'
        and student.user_id = research_submission_versions.user_id
        and student.membership_role = 'student'
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('research-submissions', 'research-submissions', false, 26214400, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their research paper files" on storage.objects;
create policy "Users read their research paper files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'research-submissions'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1
        from public.research_submission_versions version
        join public.group_members guide
          on guide.user_id = auth.uid()
         and guide.membership_role = 'guide'
        join public.group_members student
          on student.group_id = guide.group_id
         and student.user_id = version.user_id
         and student.membership_role = 'student'
        where version.file_path = storage.objects.name
      )
    )
  );

drop policy if exists "Users upload their research paper files" on storage.objects;
create policy "Users upload their research paper files"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'research-submissions' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete their research paper files" on storage.objects;
create policy "Users delete their research paper files"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'research-submissions' and (storage.foldername(name))[1] = auth.uid()::text);
