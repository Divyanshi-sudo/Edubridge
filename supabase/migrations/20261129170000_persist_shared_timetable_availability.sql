-- Availability is append-only: re-imports add new periods and never erase a
-- user's existing manual or PDF-imported records.
create or replace function public.save_timetable_availability(p_availability jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_saved_count integer;
begin
  if v_user_id is null then
    raise exception 'Sign in before saving timetable availability.';
  end if;
  if p_availability is null or jsonb_typeof(p_availability) <> 'array'
    or jsonb_array_length(p_availability) = 0 then
    raise exception 'Add at least one valid free period.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_availability) as slot(day text, start_time time, end_time time)
    where slot.day is null
      or slot.start_time is null
      or slot.end_time is null
      or slot.day not in ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')
      or slot.start_time >= slot.end_time
  ) then
    raise exception 'Each free period must have a valid weekday and an end time after its start time.';
  end if;

  insert into public.student_availability (user_id, day, start_time, end_time)
  select v_user_id, slot.day, slot.start_time, slot.end_time
  from (
    select distinct day, start_time, end_time
    from jsonb_to_recordset(p_availability) as parsed(day text, start_time time, end_time time)
  ) slot
  where not exists (
    select 1
    from public.student_availability existing
    where existing.user_id = v_user_id
      and existing.day = slot.day
      and existing.start_time = slot.start_time
      and existing.end_time = slot.end_time
  )
  on conflict do nothing;

  select count(*)::integer into v_saved_count
  from public.student_availability existing
  join (
    select distinct day, start_time, end_time
    from jsonb_to_recordset(p_availability) as parsed(day text, start_time time, end_time time)
  ) requested using (day, start_time, end_time)
  where existing.user_id = v_user_id;
  return v_saved_count;
end;
$$;

revoke all on function public.save_timetable_availability(jsonb) from public;
grant execute on function public.save_timetable_availability(jsonb) to authenticated;

create or replace function public.user_shares_group_with(p_other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid()
      and theirs.user_id = p_other_user_id
  );
$$;

revoke all on function public.user_shares_group_with(uuid) from public;
grant execute on function public.user_shares_group_with(uuid) to authenticated;

alter table public.student_availability enable row level security;
drop policy if exists "Users read own or connected timetable availability" on public.student_availability;
create policy "Users read own or connected timetable availability"
  on public.student_availability
  for select
  to authenticated
  using (user_id = auth.uid() or public.user_shares_group_with(user_id));
