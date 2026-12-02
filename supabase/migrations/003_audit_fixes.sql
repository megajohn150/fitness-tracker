-- settings.phase_start is no longer used: 001 copied it into phases. The app used to seed a
-- phase from it whenever phases was empty, which brought deleted phases back.
alter table settings alter column phase_start drop not null;
alter table settings alter column phase_start set default null;
update settings set phase_start = null;

-- Policies read auth.uid() once per query instead of once per row (Supabase advisor).
do $$
declare t text;
begin
  foreach t in array array['settings','weights','measurements','week_days','notes','bag_items','phases'] loop
    execute format(
      'alter policy own_rows on %I using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Foreign key without an index (Supabase advisor).
create index if not exists bag_items_user_idx on bag_items (user_id);

-- An event-trigger helper created in the dashboard; nobody should call it over the API.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
  end if;
end $$;
