-- This is a pre-existing SECURITY DEFINER event-trigger function. Event triggers
-- still run as database events; API roles do not need direct EXECUTE permission.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

