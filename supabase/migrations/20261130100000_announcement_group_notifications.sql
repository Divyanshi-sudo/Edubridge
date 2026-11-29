-- Ensure announcements can create durable in-app notifications for all group members.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  announcement_id uuid references public.announcements(id) on delete cascade,
  source_type text,
  source_id uuid
);

alter table public.notifications
  add column if not exists title text not null default 'Notification',
  add column if not exists message text,
  add column if not exists is_read boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists announcement_id uuid references public.announcements(id) on delete cascade,
  add column if not exists source_type text,
  add column if not exists source_id uuid;

create unique index if not exists notifications_announcement_recipient_key
  on public.notifications (announcement_id, user_id);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
  on public.notifications for select to authenticated
  using (user_id = auth.uid());

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, update on public.notifications to authenticated;

alter table public.bookings
  add column if not exists scheduled_by uuid references auth.users(id);

update public.bookings
set scheduled_by = student_id
where scheduled_by is null;

create or replace function public.set_booking_scheduler()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.scheduled_by is null then
    new.scheduled_by := coalesce(auth.uid(), new.student_id);
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_set_scheduler on public.bookings;
create trigger bookings_set_scheduler
  before insert on public.bookings
  for each row execute function public.set_booking_scheduler();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

create or replace function public.notify_announcement_groups(p_announcement_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_title text;
  v_body text;
  v_inserted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Sign in before sending group notifications.';
  end if;

  select a.title, a.body
    into v_title, v_body
  from public.announcements a
  where a.id = p_announcement_id
    and a.created_by = v_user_id;

  if not found then
    raise exception 'Announcement not found or you do not have permission to notify its groups.';
  end if;

  insert into public.notifications (user_id, title, message, is_read, announcement_id)
  select distinct gm.user_id, v_title, v_body, false, p_announcement_id
  from public.announcement_groups ag
  join public.group_members gm on gm.group_id = ag.group_id
  where ag.announcement_id = p_announcement_id
    and gm.user_id <> v_user_id
  on conflict (announcement_id, user_id) do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.notify_announcement_groups(uuid) from public;
grant execute on function public.notify_announcement_groups(uuid) to authenticated;

-- Let a faculty guide schedule an already-confirmed meeting with a student in a
-- group they guide, using a period when both timetables show free time.
create or replace function public.schedule_meeting_as_guide(
  p_group_id uuid,
  p_student_id uuid,
  p_date date,
  p_start time,
  p_end time,
  p_purpose text,
  p_agenda text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_guide_id uuid := auth.uid();
  v_booking_id uuid;
  v_day text := btrim(to_char(p_date, 'Day'));
begin
  if v_guide_id is null then
    raise exception 'Sign in with your faculty account before scheduling a meeting.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_guide_id and p.role = 'faculty') then
    raise exception 'Only faculty can schedule a meeting with a student.';
  end if;
  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = v_guide_id and gm.membership_role = 'guide'
  ) or not exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id and gm.user_id = p_student_id and gm.membership_role = 'student'
  ) then
    raise exception 'Choose a student from one of your guided groups.';
  end if;
  if p_date < current_date or p_start is null or p_end is null or p_start >= p_end then
    raise exception 'Choose a valid future meeting time.';
  end if;
  if nullif(btrim(p_purpose), '') is null or nullif(btrim(p_agenda), '') is null then
    raise exception 'Enter the meeting purpose and agenda.';
  end if;
  if not exists (
    select 1 from public.student_availability a
    where a.user_id = v_guide_id and a.day = v_day
      and a.start_time <= p_start and a.end_time >= p_end
  ) or not exists (
    select 1 from public.student_availability a
    where a.user_id = p_student_id and a.day = v_day
      and a.start_time <= p_start and a.end_time >= p_end
  ) then
    raise exception 'The selected time must be free on both your timetable and the student timetable.';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_guide_id::text), hashtext(p_date::text));
  if exists (
    select 1 from public.bookings b
    where b.guide_id = v_guide_id and b.date = p_date
      and b.status in ('pending', 'confirmed', 'reschedule_requested')
      and b."start" < p_end and p_start < b."end"
  ) then
    raise exception 'That time has just been booked. Choose another open period.';
  end if;

  insert into public.bookings (
    group_id, student_id, guide_id, date, "start", "end", purpose, agenda,
    status, guide_response, scheduled_by
  ) values (
    p_group_id, p_student_id, v_guide_id, p_date, p_start, p_end,
    btrim(p_purpose), btrim(p_agenda), 'confirmed', null, v_guide_id
  ) returning id into v_booking_id;

  return v_booking_id;
end;
$$;

revoke all on function public.schedule_meeting_as_guide(uuid, uuid, date, time, time, text, text) from public;
grant execute on function public.schedule_meeting_as_guide(uuid, uuid, date, time, time, text, text) to authenticated;

create unique index if not exists notifications_source_recipient_key
  on public.notifications (source_type, source_id, user_id);

-- Notify the other participant whenever a new direct message is sent.
create or replace function public.notify_message_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_id uuid;
  v_faculty_id uuid;
  v_recipient_id uuid;
  v_sender_name text;
begin
  if auth.uid() is not null and new.sender_id <> auth.uid() then
    raise exception 'A message can only be sent by the signed-in account.';
  end if;

  select c.student_id, c.faculty_id
    into v_student_id, v_faculty_id
  from public.conversations c
  where c.id = new.conversation_id;

  if not found then
    return new;
  end if;

  if new.sender_id = v_student_id then
    v_recipient_id := v_faculty_id;
  elsif new.sender_id = v_faculty_id then
    v_recipient_id := v_student_id;
  else
    raise exception 'The message sender is not a participant in this conversation.';
  end if;

  select coalesce(nullif(btrim(p.full_name), ''), 'A group member')
    into v_sender_name
  from public.profiles p
  where p.id = new.sender_id;
  v_sender_name := coalesce(v_sender_name, 'A group member');

  insert into public.notifications (user_id, title, message, is_read, source_type, source_id)
  values (
    v_recipient_id,
    'New message from ' || v_sender_name,
    coalesce(nullif(btrim(new.content), ''), 'You have a new message.'),
    false,
    'message',
    new.id
  )
  on conflict (source_type, source_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists messages_notify_recipient on public.messages;
create trigger messages_notify_recipient
  after insert on public.messages
  for each row execute function public.notify_message_recipient();

-- Notify the guide when a student submits a meeting request.
create or replace function public.notify_meeting_request_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_name text;
  v_scheduler_id uuid;
begin
  v_scheduler_id := coalesce(new.scheduled_by, auth.uid(), new.student_id);

  if new.status = 'pending' and v_scheduler_id = new.student_id then
    if auth.uid() is not null and new.student_id <> auth.uid() then
      raise exception 'A meeting request can only be submitted by the signed-in student.';
    end if;

    select coalesce(nullif(btrim(p.full_name), ''), 'A student')
      into v_student_name
    from public.profiles p
    where p.id = new.student_id;
    v_student_name := coalesce(v_student_name, 'A student');

    insert into public.notifications (user_id, title, message, is_read, source_type, source_id)
    values (
      new.guide_id,
      'New meeting request',
      format('%s requested "%s" for %s, %s–%s.', v_student_name, new.purpose, new.date, new."start", new."end"),
      false,
      'meeting_request',
      new.id
    )
    on conflict (source_type, source_id, user_id) do nothing;
  elsif new.status = 'confirmed' and v_scheduler_id = new.guide_id then
    if auth.uid() is not null and new.guide_id <> auth.uid() then
      raise exception 'A meeting can only be scheduled by its assigned faculty guide.';
    end if;

    select coalesce(nullif(btrim(p.full_name), ''), 'Your faculty guide')
      into v_student_name
    from public.profiles p
    where p.id = new.guide_id;
    v_student_name := coalesce(v_student_name, 'Your faculty guide');

    insert into public.notifications (user_id, title, message, is_read, source_type, source_id)
    values (
      new.student_id,
      'Meeting scheduled by your guide',
      format('%s scheduled "%s" for %s, %s–%s.', v_student_name, new.purpose, new.date, new."start", new."end"),
      false,
      'meeting_scheduled',
      new.id
    )
    on conflict (source_type, source_id, user_id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists bookings_notify_guide on public.bookings;
create trigger bookings_notify_guide
  after insert on public.bookings
  for each row execute function public.notify_meeting_request_recipient();

-- Notify the student when their guide confirms or declines a pending request.
create or replace function public.notify_meeting_response_recipient()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text;
  v_message text;
begin
  if old.status <> 'pending' or new.status not in ('confirmed', 'rejected') then
    return new;
  end if;

  if auth.uid() is not null and new.guide_id <> auth.uid() then
    raise exception 'Only the assigned faculty guide can reply to this meeting request.';
  end if;

  if new.status = 'confirmed' then
    v_title := 'Meeting confirmed';
    v_message := coalesce(nullif(btrim(new.guide_response), ''), 'Your faculty guide confirmed the meeting.');
  else
    v_title := 'Meeting request declined';
    v_message := coalesce(nullif(btrim(new.guide_response), ''), 'Your faculty guide declined the meeting request.');
  end if;

  insert into public.notifications (user_id, title, message, is_read, source_type, source_id)
  values (
    new.student_id,
    v_title,
    v_message,
    false,
    'meeting_' || new.status,
    new.id
  )
  on conflict (source_type, source_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists bookings_notify_student_response on public.bookings;
create trigger bookings_notify_student_response
  after update of status on public.bookings
  for each row execute function public.notify_meeting_response_recipient();
