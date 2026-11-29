-- Allow a group creator to add their own initial student membership.
-- The ownership check runs as the function owner so it is not blocked by
-- edi_groups' row-level security policy.
create or replace function public.is_group_creator(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.edi_groups g
    where g.id = p_group_id
      and (g.created_by = auth.uid() or g.leader_id = auth.uid())
  );
$$;

revoke all on function public.is_group_creator(uuid) from public;
grant execute on function public.is_group_creator(uuid) to authenticated;

drop policy if exists "Group creators add their own student membership"
  on public.group_members;

create policy "Group creators add their own student membership"
  on public.group_members
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and membership_role = 'student'
    and public.is_group_creator(group_id)
  );
