-- 本地 PostgreSQL 角色初始化（以超级用户执行）
-- psql "postgres://postgres@127.0.0.1:5432/littlelion" -f local-dev/init-roles.sql
--
-- 角色名与 schema.sql 中的 GRANT 保持一致：
--   anon / authenticated / service_role 是业务角色
--   authenticator 是 PostgREST 的连接角色，负责切换到上述角色
-- 密码仅用于本地开发，按需修改 postgrest.conf 与之保持一致。

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;

  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;

  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  else
    alter role service_role bypassrls;
  end if;

  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login password 'localpass' noinherit;
  end if;
end
$$;

grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role;
