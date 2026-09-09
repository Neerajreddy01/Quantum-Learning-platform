-- INSPECTION ONLY. Run in the confirmed project's Supabase SQL Editor.
-- Returns catalog metadata, not account records, auth.users data, keys or
-- function bodies. This is NOT a migration and changes no persistent state.
begin transaction isolation level repeatable read read only;
set local statement_timeout = '10s';
set local lock_timeout = '2s';

with targets(table_name) as (
  values ('profiles'), ('saved_circuits'), ('lesson_progress'), ('challenge_progress')
), relations as (
  select t.table_name, c.oid, c.relkind, c.relowner, c.relrowsecurity,
         c.relforcerowsecurity, c.relacl
  from targets t
  left join pg_catalog.pg_namespace n on n.nspname = 'public'
  left join pg_catalog.pg_class c on c.relnamespace = n.oid and c.relname = t.table_name
), roles as (
  select oid, rolname, rolbypassrls, rolinherit
  from pg_catalog.pg_roles
  where rolname in ('anon', 'authenticated', 'service_role')
), table_details as (
  select r.table_name, jsonb_build_object(
    'exists', r.oid is not null,
    'oid', r.oid,
    'kind', r.relkind,
    'owner', pg_catalog.pg_get_userbyid(r.relowner),
    'rls_enabled', r.relrowsecurity,
    'rls_forced', r.relforcerowsecurity,
    'columns', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', a.attname, 'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
        'not_null', a.attnotnull, 'identity', a.attidentity, 'generated', a.attgenerated,
        'default_expression', pg_catalog.pg_get_expr(d.adbin, d.adrelid)
      ) order by a.attnum)
      from pg_catalog.pg_attribute a
      left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
    ), '[]'::jsonb),
    'constraints', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', c.conname, 'type', c.contype, 'validated', c.convalidated,
        'definition', pg_catalog.pg_get_constraintdef(c.oid, true)
      ) order by c.conname)
      from pg_catalog.pg_constraint c where c.conrelid = r.oid
    ), '[]'::jsonb),
    'incoming_foreign_keys', coalesce((
      select jsonb_agg(jsonb_build_object(
        'source_schema', n.nspname, 'source_table', t.relname,
        'name', c.conname, 'definition', pg_catalog.pg_get_constraintdef(c.oid, true)
      ) order by n.nspname, t.relname, c.conname)
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_class t on t.oid = c.conrelid
      join pg_catalog.pg_namespace n on n.oid = t.relnamespace
      where c.confrelid = r.oid and c.contype = 'f'
    ), '[]'::jsonb),
    'indexes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.relname, 'valid', x.indisvalid,
        'definition', pg_catalog.pg_get_indexdef(x.indexrelid)
      ) order by i.relname)
      from pg_catalog.pg_index x join pg_catalog.pg_class i on i.oid = x.indexrelid
      where x.indrelid = r.oid
    ), '[]'::jsonb),
    'policies', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', p.policyname, 'permissive', p.permissive,
        'roles', p.roles, 'command', p.cmd, 'using', p.qual, 'with_check', p.with_check
      ) order by p.policyname)
      from pg_catalog.pg_policies p where p.schemaname = 'public' and p.tablename = r.table_name
    ), '[]'::jsonb),
    'table_grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'grantee', case when a.grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee) end,
        'grantor', pg_catalog.pg_get_userbyid(a.grantor),
        'privilege', a.privilege_type, 'grantable', a.is_grantable
      ) order by a.grantee, a.privilege_type)
      from pg_catalog.aclexplode(coalesce(r.relacl, pg_catalog.acldefault('r', r.relowner))) a
      where r.oid is not null
    ), '[]'::jsonb),
    'column_grants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'column', c.attname,
        'grantee', case when a.grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee) end,
        'privilege', a.privilege_type, 'grantable', a.is_grantable
      ) order by c.attnum, a.grantee, a.privilege_type)
      from pg_catalog.pg_attribute c cross join lateral pg_catalog.aclexplode(c.attacl) a
      where c.attrelid = r.oid and c.attnum > 0 and not c.attisdropped
    ), '[]'::jsonb),
    'effective_app_role_privileges', coalesce((
      select jsonb_agg(jsonb_build_object(
        'role', s.rolname,
        'schema_usage', pg_catalog.has_schema_privilege(s.oid, 'public', 'USAGE'),
        'select', pg_catalog.has_table_privilege(s.oid, r.oid, 'SELECT'),
        'insert', pg_catalog.has_table_privilege(s.oid, r.oid, 'INSERT'),
        'update', pg_catalog.has_table_privilege(s.oid, r.oid, 'UPDATE'),
        'delete', pg_catalog.has_table_privilege(s.oid, r.oid, 'DELETE'),
        'truncate', pg_catalog.has_table_privilege(s.oid, r.oid, 'TRUNCATE')
      ) order by s.rolname) from roles s where r.oid is not null
    ), '[]'::jsonb)
  ) as detail from relations r
)
select jsonb_pretty(jsonb_build_object(
  'inspection', 'Task 22 account schema; read-only catalog snapshot',
  'transaction_read_only', current_setting('transaction_read_only'),
  'tables', (select jsonb_object_agg(table_name, detail) from table_details),
  'app_roles', (select jsonb_agg(jsonb_build_object(
    'name', rolname, 'bypass_rls', rolbypassrls, 'inherits', rolinherit
  ) order by rolname) from roles),
  'relevant_triggers', coalesce((
    select jsonb_agg(jsonb_build_object(
      'schema', n.nspname, 'table', c.relname, 'name', t.tgname,
      'enabled', t.tgenabled, 'event_bitmask', t.tgtype,
      'function_schema', fn.nspname, 'function_name', f.proname,
      'function_security_definer', f.prosecdef,
      'function_body_fingerprint', md5(pg_catalog.pg_get_functiondef(f.oid)),
      'argument_count', t.tgnargs
    ) order by n.nspname, c.relname, t.tgname)
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_proc f on f.oid = t.tgfoid
    join pg_catalog.pg_namespace fn on fn.oid = f.pronamespace
    where not t.tgisinternal and (
      (n.nspname = 'public' and c.relname in (select table_name from targets))
      or (n.nspname = 'auth' and c.relname = 'users')
    )
  ), '[]'::jsonb),
  'qlp_function_name_collisions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', p.proname, 'arguments', pg_catalog.pg_get_function_identity_arguments(p.oid),
      'security_definer', p.prosecdef,
      'body_fingerprint', md5(pg_catalog.pg_get_functiondef(p.oid))
    ) order by p.proname)
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('qlp_touch_record', 'qlp_storage_limit')
  ), '[]'::jsonb),
  'migration_history_table_exists', pg_catalog.to_regclass('supabase_migrations.schema_migrations') is not null
)) as account_schema_snapshot;

rollback;
