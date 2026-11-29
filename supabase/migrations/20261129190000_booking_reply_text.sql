-- Keep a teacher's reply with the booking so both participants can see it in history.
alter table public.bookings
  add column if not exists guide_response text;

-- Allow signed-in users to read their own requests and submit student requests.
-- RLS policies below limit the rows each role can access.
grant select, insert on public.bookings to authenticated;
alter table public.bookings enable row level security;

drop policy if exists "Students read their meeting requests" on public.bookings;
create policy "Students read their meeting requests"
  on public.bookings
  for select
  to authenticated
  using (student_id = auth.uid());

drop policy if exists "Guides read their meeting requests" on public.bookings;
create policy "Guides read their meeting requests"
  on public.bookings
  for select
  to authenticated
  using (guide_id = auth.uid());

drop policy if exists "Students request meetings with their group guide" on public.bookings;
create policy "Students request meetings with their group guide"
  on public.bookings
  for insert
  to authenticated
  with check (
    student_id = auth.uid()
    and exists (
      select 1
      from public.group_members student
      join public.group_members guide on guide.group_id = student.group_id
      where student.user_id = auth.uid()
        and student.membership_role = 'student'
        and student.group_id = bookings.group_id
        and guide.user_id = bookings.guide_id
        and guide.membership_role = 'guide'
    )
  );

create or replace function public.reply_to_meeting_request(
  p_booking_id uuid,
  p_status text,
  p_guide_response text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated integer;
begin
  if v_user_id is null then
    raise exception 'Sign in before replying to a meeting request.';
  end if;
  if p_status not in ('confirmed', 'rejected') then
    raise exception 'A meeting request can only be confirmed or rejected.';
  end if;
  if length(coalesce(p_guide_response, '')) > 2000 then
    raise exception 'The meeting reply must be 2000 characters or fewer.';
  end if;

  update public.bookings
  set status = p_status,
      guide_response = nullif(btrim(p_guide_response), '')
  where id = p_booking_id
    and guide_id = v_user_id
    and status = 'pending';

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'This pending request was not found for your faculty account.';
  end if;
end;
$$;

revoke all on function public.reply_to_meeting_request(uuid, text, text) from public;
grant execute on function public.reply_to_meeting_request(uuid, text, text) to authenticated;
