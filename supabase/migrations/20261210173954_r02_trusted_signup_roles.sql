begin;

-- User metadata is editable by the account holder and never assigns a role.
-- Trusted Auth administration may set app_metadata.staffhub_role at creation.
-- public.profiles.role remains authoritative after initial provisioning.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));
  v_account_type text := coalesce(new.raw_user_meta_data->>'account_type', 'person');
  v_role text := new.raw_app_meta_data->>'staffhub_role';
begin
  if v_account_type not in ('person', 'organization', 'shared') then v_account_type := 'person'; end if;
  if v_role is null or v_role not in ('admin', 'manager', 'dpo', 'volunteer', 'volunteer_senior', 'volunteer_lead', 'intern', 'board_advisor') then
    v_role := 'volunteer';
  end if;
  insert into public.profiles (id, full_name, email, role, job_title, account_type, display_tag, display_color)
  values (new.id, v_name, new.email, v_role,
    nullif(new.raw_user_meta_data->>'job_title', ''), v_account_type,
    coalesce(nullif(new.raw_user_meta_data->>'display_tag', ''), public.profile_initials(v_name)),
    case when new.raw_user_meta_data->>'display_color' in ('burgundy', 'soft-burgundy', 'magenta', 'rust', 'ink')
      then new.raw_user_meta_data->>'display_color' else 'burgundy' end
  ) on conflict (id) do update set email = excluded.email, updated_at = now();
  return new;
end;
$$;

-- Trigger invocation does not need public RPC execution privileges.
revoke execute on function public.handle_new_user() from public, anon, authenticated, service_role;

commit;

-- Rollback: keep signup disabled and retain this security fix. This migration
-- changes no existing rows or columns. If provisioning must be reverted, use
-- the trusted service-role profile upsert; do not restore metadata-based roles.
