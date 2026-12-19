-- ═══════════════════════════════════════════════════════════════════════
-- ART FIESTA AT 10 — explicit Data API role grants
-- Some Supabase projects no longer inherit broad default table grants in
-- `public`. RLS still enforces row access; these grants let PostgREST reach
-- the tables for the service role (server) and the anon/authenticated roles
-- (public reads only, as permitted by the RLS policies in 0003/0006).
-- ═══════════════════════════════════════════════════════════════════════

grant usage on schema public to anon, authenticated, service_role;

-- Server-side role: full access to tables, sequences and functions in public.
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Browser roles: read access through RLS only. No browser write grants.
grant select on all tables in schema public to anon, authenticated;

-- Future tables/functions created by this role inherit the same setup.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
alter default privileges in schema public grant select on tables to anon, authenticated;
