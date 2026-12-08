-- =============================================================================
-- LittleLionNap 全量建库脚本（始终等于项目当前最全结构）
-- 环境：oral-bobcat-d3g0je43i4e350ca8（PostgreSQL）
-- 说明：可在空库直接执行；任何结构变更必须在同一次改动中同步更新本文件。
-- 迭代 01 的增量文件 01-登录与权限模块.sql 与本文件内容一致（初始建库）。
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. 账号
-- -----------------------------------------------------------------------------
create table app_user (
  id bigserial primary key,
  username text not null,
  phone text not null default '',
  password_hash text not null,
  display_name text not null default '',
  role text not null default 'user',
  status text not null default 'pending',
  token_version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz,
  constraint app_user_username_format check (username = lower(username) and username ~ '^[a-z0-9_]{3,32}$'),
  constraint app_user_role_check check (role in ('admin', 'user')),
  constraint app_user_status_check check (status in ('pending', 'active', 'rejected', 'disabled'))
);

create unique index app_user_username_key on app_user (username);
create index app_user_status_idx on app_user (status);

-- -----------------------------------------------------------------------------
-- 2. 申请与审批
-- -----------------------------------------------------------------------------
create table account_application (
  id bigserial primary key,
  user_id bigint not null references app_user (id) on delete cascade,
  child_name text not null default '',
  child_grade text not null default '',
  reason text not null default '',
  status text not null default 'pending',
  reviewed_by bigint references app_user (id),
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  constraint account_application_status_check check (status in ('pending', 'approved', 'rejected'))
);

create unique index account_application_one_pending_idx
  on account_application (user_id)
  where status = 'pending';
create index account_application_status_idx on account_application (status, created_at desc);

-- -----------------------------------------------------------------------------
-- 3. 页面权限点
-- -----------------------------------------------------------------------------
create table page (
  key text primary key,
  platform text not null,
  name text not null,
  route text not null,
  grp text not null default '',
  sort integer not null default 0,
  constraint page_platform_check check (platform in ('web', 'mp')),
  constraint page_key_format check (key ~ '^(web|mp)\.[a-z0-9_.]+$')
);

create table user_page (
  user_id bigint not null references app_user (id) on delete cascade,
  page_key text not null references page (key) on delete cascade,
  granted_by bigint references app_user (id),
  granted_at timestamptz not null default now(),
  primary key (user_id, page_key)
);

create table permission_preset (
  id bigserial primary key,
  name text not null unique,
  page_keys text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 4. 微信绑定
-- -----------------------------------------------------------------------------
create table user_wechat (
  user_id bigint primary key references app_user (id) on delete cascade,
  openid text not null unique,
  unionid text not null default '',
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 5. 审计
-- -----------------------------------------------------------------------------
create table audit_log (
  id bigserial primary key,
  actor_id bigint references app_user (id),
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on audit_log (created_at desc);

-- -----------------------------------------------------------------------------
-- 6. 权限：业务表仅允许 service_role（后端）访问，匿名/登录用户直连默认拒绝
-- -----------------------------------------------------------------------------
grant all on table app_user, account_application, page, user_page,
  permission_preset, user_wechat, audit_log to service_role;
grant all on sequence app_user_id_seq, account_application_id_seq,
  permission_preset_id_seq, audit_log_id_seq to service_role;

alter table app_user enable row level security;
alter table account_application enable row level security;
alter table page enable row level security;
alter table user_page enable row level security;
alter table permission_preset enable row level security;
alter table user_wechat enable row level security;
alter table audit_log enable row level security;

-- -----------------------------------------------------------------------------
-- 7. 原子操作函数（PostgREST RPC）
-- -----------------------------------------------------------------------------
create or replace function register_user(
  p_username text,
  p_phone text,
  p_password_hash text,
  p_display_name text,
  p_child_name text,
  p_child_grade text,
  p_reason text
) returns app_user
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user app_user;
begin
  insert into app_user (username, phone, password_hash, display_name, status)
  values (lower(p_username), coalesce(p_phone, ''), p_password_hash,
          coalesce(p_display_name, ''), 'pending')
  returning * into v_user;

  insert into account_application (user_id, child_name, child_grade, reason, status)
  values (v_user.id, coalesce(p_child_name, ''), coalesce(p_child_grade, ''),
          coalesce(p_reason, ''), 'pending');

  insert into audit_log (actor_id, action, target_type, target_id, detail)
  values (v_user.id, 'account.register', 'app_user', v_user.id::text,
          jsonb_build_object('username', v_user.username));

  return v_user;
end;
$$;

create or replace function review_application(
  p_application_id bigint,
  p_reviewer bigint,
  p_approve boolean,
  p_note text,
  p_page_keys text[]
) returns account_application
language plpgsql
security definer
set search_path = public
as $$
declare
  v_app account_application;
begin
  update account_application
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_by = p_reviewer,
         reviewed_at = now(),
         review_note = coalesce(p_note, '')
   where id = p_application_id
     and status = 'pending'
  returning * into v_app;

  if v_app.id is null then
    raise exception 'APPLICATION_NOT_PENDING';
  end if;

  if p_approve then
    update app_user
       set status = 'active',
           updated_at = now()
     where id = v_app.user_id;

    delete from user_page where user_id = v_app.user_id;
    insert into user_page (user_id, page_key, granted_by)
    select v_app.user_id, p.key, p_reviewer
      from page p
     where p.key = any (coalesce(p_page_keys, '{}'));
  else
    update app_user
       set status = 'rejected',
           updated_at = now()
     where id = v_app.user_id;
  end if;

  insert into audit_log (actor_id, action, target_type, target_id, detail)
  values (p_reviewer,
          case when p_approve then 'application.approve' else 'application.reject' end,
          'account_application', v_app.id::text,
          jsonb_build_object('user_id', v_app.user_id,
                             'page_keys', coalesce(p_page_keys, '{}'),
                             'note', coalesce(p_note, '')));

  return v_app;
end;
$$;

create or replace function replace_user_pages(
  p_user_id bigint,
  p_grantor bigint,
  p_page_keys text[]
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from user_page where user_id = p_user_id;

  insert into user_page (user_id, page_key, granted_by)
  select p_user_id, p.key, p_grantor
    from page p
   where p.key = any (coalesce(p_page_keys, '{}'));

  get diagnostics v_count = row_count;

  update app_user
     set updated_at = now()
   where id = p_user_id;

  insert into audit_log (actor_id, action, target_type, target_id, detail)
  values (p_grantor, 'user.pages.replace', 'app_user', p_user_id::text,
          jsonb_build_object('page_keys', coalesce(p_page_keys, '{}')));

  return v_count;
end;
$$;

create or replace function set_user_status(
  p_user_id bigint,
  p_actor bigint,
  p_status text
) returns app_user
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user app_user;
begin
  if p_status not in ('active', 'disabled') then
    raise exception 'INVALID_STATUS';
  end if;

  update app_user
     set status = p_status,
         updated_at = now(),
         token_version = token_version + 1
   where id = p_user_id
     and role <> 'admin'
  returning * into v_user;

  if v_user.id is null then
    raise exception 'USER_NOT_FOUND_OR_ADMIN';
  end if;

  insert into audit_log (actor_id, action, target_type, target_id, detail)
  values (p_actor, 'user.status.' || p_status, 'app_user', p_user_id::text, '{}'::jsonb);

  return v_user;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. 种子数据：页面权限点与模板
-- -----------------------------------------------------------------------------
insert into page (key, platform, name, route, grp, sort) values
  ('web.dashboard',          'web', '工作台',      '/',                     '基础', 10),
  ('web.admin.applications', 'web', '账号审核',    '/admin/applications',   '管理', 90),
  ('web.admin.users',        'web', '用户与权限',  '/admin/users',          '管理', 91),
  ('mp.home',                'mp',  '首页',        'pages/index/index',     '基础', 10),
  ('mp.profile',             'mp',  '我的',        'pages/profile/profile', '基础', 20)
on conflict (key) do nothing;

insert into permission_preset (name, page_keys) values
  ('基础版', array['web.dashboard', 'mp.home', 'mp.profile']),
  ('完整版', array['web.dashboard', 'mp.home', 'mp.profile'])
on conflict (name) do nothing;

commit;
