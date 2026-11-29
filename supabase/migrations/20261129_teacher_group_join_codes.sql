alter table public.edi_groups
  add column if not exists join_code text;

update public.edi_groups
set join_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
where join_code is null or btrim(join_code) = '';

alter table public.edi_groups
  alter column join_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)),
  alter column join_code set not null;

create unique index if not exists edi_groups_join_code_key
  on public.edi_groups (join_code);

create or replace function public.join_edi_group_with_code(p_code text)
returns table (joined_group_id uuid, joined_group_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
  v_group_name text;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Sign in with a faculty account before joining a group.';
  end if;

  if not exists (
    select 1
    from public.profiles p
    where p.id = v_user_id
      and p.role = 'faculty'
  ) then
    raise exception 'Only faculty accounts can join a student group with a code.';
  end if;

  select g.id, g.name
  into v_group_id, v_group_name
  from public.edi_groups g
  where g.join_code = upper(btrim(p_code));

  if v_group_id is null then
    raise exception 'That group code is invalid. Check the code with the group leader and try again.';
  end if;

  if exists (
    select 1
    from public.group_members gm
    where gm.group_id = v_group_id
      and gm.user_id = v_user_id
  ) then
    raise exception 'Your faculty account is already connected to this group.';
  end if;

  insert into public.group_members (group_id, user_id, membership_role)
  values (v_group_id, v_user_id, 'guide');

  return query select v_group_id, v_group_name;
end;
$$;

revoke all on function public.join_edi_group_with_code(text) from public;
grant execute on function public.join_edi_group_with_code(text) to authenticated;
