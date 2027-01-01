begin;

do $$
declare table_name text;
begin
  foreach table_name in array array['programs', 'program_kpis', 'kpi_measurements', 'findings', 'risks', 'evidence_links', 'board_reports'] loop
    execute format('drop policy if exists %I on public.%I', table_name || '_read', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_insert', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_update', table_name);

    execute format('create policy %I on public.%I for select to authenticated using ((select role from public.profiles where id = (select auth.uid())) = ''admin'')', table_name || '_read', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select role from public.profiles where id = (select auth.uid())) = ''admin'' and deleted_at is null and deleted_by is null)', table_name || '_insert', table_name);
    execute format('create policy %I on public.%I for update to authenticated using ((select role from public.profiles where id = (select auth.uid())) = ''admin'') with check ((select role from public.profiles where id = (select auth.uid())) = ''admin'' and ((deleted_at is null and deleted_by is null) or (deleted_at is not null and deleted_by = (select auth.uid()))))', table_name || '_update', table_name);
  end loop;
end $$;

drop policy if exists tasks_board_action_insert on public.tasks;

commit;
