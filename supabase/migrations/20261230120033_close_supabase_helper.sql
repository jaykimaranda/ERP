-- Supabase adds this helper itself. It turns on row security for new tables and
-- runs on its own, so nobody needs to be able to call it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
