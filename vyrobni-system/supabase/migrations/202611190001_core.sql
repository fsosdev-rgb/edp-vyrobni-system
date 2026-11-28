-- All writes go through audited, role-checked RPCs. No client table writes.
create type public.app_role as enum ('WORKER','SUPERVISOR','ADMIN');
create table public.profiles (
 id uuid primary key default gen_random_uuid(), auth_user_id uuid not null unique references auth.users(id),
 employee_number text not null unique check(employee_number ~ '^[A-Za-z0-9-]{1,24}$'),
 display_name text not null check(length(display_name) between 1 and 100), role public.app_role not null default 'WORKER',
 is_active boolean not null default true, invalid_before bigint not null default 0, sessions_valid_after timestamptz not null default '-infinity', created_at timestamptz not null default now()
);
create table public.plan_templates (
 id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 1 and 160),
 version integer not null check(version > 0), status text not null default 'DRAFT' check(status in ('DRAFT','PUBLISHED')),
 is_demo boolean not null default true, created_at timestamptz not null default now(), published_at timestamptz,
 unique(name,version)
);
create table public.plan_positions (
 id uuid primary key default gen_random_uuid(), template_id uuid not null references public.plan_templates(id),
 name text not null, position_number text not null, sort_order integer not null, unique(template_id,position_number)
);
create table public.plan_sections (
 id uuid primary key default gen_random_uuid(), position_id uuid not null references public.plan_positions(id) on delete cascade,
 section_key text not null, name text not null, drawing_number text not null default '', sort_order integer not null,
 unique(position_id,section_key)
);
create table public.plan_items (
 id uuid primary key default gen_random_uuid(), section_id uuid not null references public.plan_sections(id) on delete cascade,
 sheet_number text not null, name text not null default '', sort_order integer not null, is_required boolean not null default true,
 unique(section_id,sheet_number)
);
create table public.machines (
 id uuid primary key default gen_random_uuid(), machine_number text not null unique check(length(machine_number) between 1 and 80),
 model text not null default '', template_id uuid not null references public.plan_templates(id),
 status text not null default 'WAITING' check(status in ('WAITING','IN_PROGRESS','COMPLETED','ARCHIVED')),
 created_at timestamptz not null default now(), completed_at timestamptz
);
create table public.machine_item_state (
 id uuid primary key default gen_random_uuid(), machine_id uuid not null references public.machines(id),
 plan_item_id uuid not null references public.plan_items(id), status text not null check(status in ('PENDING','DONE')),
 completed_by uuid references public.profiles(id), completed_at timestamptz, updated_at timestamptz not null default now(),
 unique(machine_id,plan_item_id), check((status='DONE') = (completed_by is not null and completed_at is not null))
);
create table public.completion_events (
 id uuid primary key default gen_random_uuid(), machine_id uuid not null references public.machines(id), plan_item_id uuid not null references public.plan_items(id),
 actor_user_id uuid not null references public.profiles(id), event_type text not null check(event_type in ('COMPLETE','REOPEN')),
 previous_status text not null, new_status text not null, reason text, shift text, created_at timestamptz not null default now()
);
create table public.handover_notes (
 id uuid primary key default gen_random_uuid(), machine_id uuid not null references public.machines(id), position_id uuid references public.plan_positions(id),
 author_user_id uuid not null references public.profiles(id), content text not null check(length(content) between 1 and 4000), created_at timestamptz not null default now()
);
create table public.issues (
 id uuid primary key default gen_random_uuid(), machine_id uuid not null references public.machines(id), position_id uuid not null references public.plan_positions(id),
 section_id uuid not null references public.plan_sections(id), plan_item_id uuid references public.plan_items(id),
 reporter_user_id uuid not null references public.profiles(id), description text not null check(length(description) between 1 and 4000),
 status text not null default 'NEW' check(status in ('NEW','IN_PROGRESS','RESOLVED')), cause text, resolution text,
 resolved_by uuid references public.profiles(id), created_at timestamptz not null default now(), resolved_at timestamptz
);
create table public.audit_events (
 id uuid primary key default gen_random_uuid(), actor_user_id uuid references public.profiles(id), entity_type text not null, entity_id uuid,
 action text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.app_settings (
 id boolean primary key default true check(id), retention_days integer not null default 1825 check(retention_days between 30 and 36500),
 shifts text[] not null default array['Ranní','Odpolední','Noční'], updated_at timestamptz not null default now()
);
insert into public.app_settings(id) values(true);
create table public.login_limits (key text primary key, window_start timestamptz not null, attempts integer not null);
create index state_machine_idx on public.machine_item_state(machine_id);
create index events_machine_date_idx on public.completion_events(machine_id,created_at);
create index events_actor_idx on public.completion_events(actor_user_id);
create index issues_machine_idx on public.issues(machine_id,status);
create index notes_machine_idx on public.handover_notes(machine_id,created_at);
create index section_position_idx on public.plan_sections(position_id);
create index item_section_idx on public.plan_items(section_id);

create function public.current_actor() returns public.profiles language plpgsql stable security definer set search_path = public, pg_temp as $$
declare p public.profiles;
begin
 select * into p from public.profiles where auth_user_id=auth.uid() and is_active
 and coalesce((auth.jwt()->>'iat')::bigint,0)>invalid_before
 and exists(select 1 from auth.sessions ss where ss.id=(auth.jwt()->>'session_id')::uuid and ss.user_id=auth.uid() and ss.created_at>sessions_valid_after);
 if p.id is null then raise exception 'Přihlášení vypršelo nebo účet není aktivní.' using errcode='42501'; end if;
 return p;
end $$;
create function public.active_role() returns text language plpgsql stable security definer set search_path=public,pg_temp as $$
begin return (public.current_actor()).role::text; exception when insufficient_privilege then return null; end $$;
create function public.require_role(roles text[]) returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
declare p public.profiles; begin p:=public.current_actor(); if not (p.role::text=any(roles)) then raise exception 'Nemáte oprávnění.' using errcode='42501'; end if; return p.id; end $$;
create function public.log_event(kind text, entity uuid, action_name text, details jsonb default '{}') returns void language sql security definer set search_path=public,pg_temp as $$
 insert into public.audit_events(actor_user_id,entity_type,entity_id,action,metadata) values((public.current_actor()).id,kind,entity,action_name,details);
$$;

-- Row-level access: inactive users cannot read even with a previously issued JWT.
do $$ declare t text; begin
 foreach t in array array['profiles','plan_templates','plan_positions','plan_sections','plan_items','machines','machine_item_state','completion_events','handover_notes','issues','audit_events','app_settings','login_limits'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 if t <> 'login_limits' then
 execute format('grant select on public.%I to authenticated',t);
 if t='audit_events' then
 execute format('create policy read_access on public.%I for select to authenticated using (public.active_role() in (''ADMIN'',''SUPERVISOR''))',t);
 else
 execute format('create policy read_access on public.%I for select to authenticated using (public.active_role() is not null)',t);
 end if; end if;
 end loop;
end $$;

-- Defense in depth: historical events are append-only, also for privileged API clients.
create function public.immutable_event() returns trigger language plpgsql as $$ begin raise exception 'Historické události nelze upravovat ani mazat.'; end $$;
create trigger immutable_completion before update or delete on public.completion_events for each row execute function public.immutable_event();
create trigger immutable_audit before update or delete on public.audit_events for each row execute function public.immutable_event();
create function public.lock_published_template() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare tid uuid; old_tid uuid;
begin
 if TG_TABLE_NAME='plan_templates' then
 if old.status='PUBLISHED' then raise exception 'Zveřejněná verze je neměnná.'; end if;
 return new;
 end if;
 if TG_TABLE_NAME='plan_positions' then tid:=case when TG_OP='DELETE' then old.template_id else new.template_id end;
 if TG_OP='UPDATE' then old_tid:=old.template_id; end if;
 elsif TG_TABLE_NAME='plan_sections' then
 select template_id into tid from public.plan_positions where id=case when TG_OP='DELETE' then old.position_id else new.position_id end;
 if TG_OP='UPDATE' then select template_id into old_tid from public.plan_positions where id=old.position_id; end if;
 else
 select p.template_id into tid from public.plan_sections s join public.plan_positions p on p.id=s.position_id where s.id=case when TG_OP='DELETE' then old.section_id else new.section_id end;
 if TG_OP='UPDATE' then select p.template_id into old_tid from public.plan_sections s join public.plan_positions p on p.id=s.position_id where s.id=old.section_id; end if;
 end if;
 if exists(select 1 from public.plan_templates where id in(tid,old_tid) and status='PUBLISHED') then raise exception 'Zveřejněná verze je neměnná.'; end if;
 if TG_OP='DELETE' then return old; end if; return new;
end $$;
create trigger template_guard before update or delete on public.plan_templates for each row execute function public.lock_published_template();
create trigger position_guard before insert or update or delete on public.plan_positions for each row execute function public.lock_published_template();
create trigger section_guard before insert or update or delete on public.plan_sections for each row execute function public.lock_published_template();
create trigger item_guard before insert or update or delete on public.plan_items for each row execute function public.lock_published_template();

create function public.record_completion(p_machine uuid, p_item uuid, p_reopen boolean default false, p_reason text default null, p_shift text default null) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid; m public.machines; state public.machine_item_state; eid uuid; new_machine_status text;
begin
 actor:=public.require_role(case when p_reopen then array['ADMIN','SUPERVISOR'] else array['ADMIN','SUPERVISOR','WORKER'] end);
 if p_reopen and (p_reason is null or length(trim(p_reason))<3 or length(p_reason)>2000) then raise exception 'Oprava vyžaduje důvod (3–2000 znaků).' using errcode='22023'; end if;
 if p_shift is not null and not exists(select 1 from public.app_settings where p_shift=any(shifts)) then raise exception 'Neplatná směna.' using errcode='22023'; end if;
 select * into m from public.machines where id=p_machine for update;
 if m.id is null then raise exception 'Automat neexistuje.' using errcode='22023'; end if;
 if m.status='ARCHIVED' then raise exception 'Archivovaný automat nejprve obnovte.' using errcode='22023'; end if;
 if not exists(select 1 from public.plan_items i join public.plan_sections s on s.id=i.section_id join public.plan_positions p on p.id=s.position_id where i.id=p_item and p.template_id=m.template_id) then raise exception 'List nepatří k verzi plánu tohoto automatu.' using errcode='22023'; end if;
 select * into state from public.machine_item_state where machine_id=p_machine and plan_item_id=p_item;
 if not p_reopen and state.status='DONE' then raise exception 'List již potvrdil jiný požadavek. Obnovte zobrazení.' using errcode='23505'; end if;
 if p_reopen and (state.id is null or state.status<>'DONE') then raise exception 'List není dokončený.' using errcode='22023'; end if;
 insert into public.machine_item_state(machine_id,plan_item_id,status,completed_by,completed_at)
 values(p_machine,p_item,case when p_reopen then 'PENDING' else 'DONE' end,case when p_reopen then null else actor end,case when p_reopen then null else now() end)
 on conflict(machine_id,plan_item_id) do update set status=excluded.status,completed_by=excluded.completed_by,completed_at=excluded.completed_at,updated_at=now();
 insert into public.completion_events(machine_id,plan_item_id,actor_user_id,event_type,previous_status,new_status,reason,shift)
 values(p_machine,p_item,actor,case when p_reopen then 'REOPEN' else 'COMPLETE' end,coalesce(state.status,'PENDING'),case when p_reopen then 'PENDING' else 'DONE' end,case when p_reopen then trim(p_reason) else null end,p_shift) returning id into eid;
 -- Required sheets determine completion. Optional sheets still retain their own history.
 if not exists(select 1 from public.plan_items i join public.plan_sections s on s.id=i.section_id join public.plan_positions p on p.id=s.position_id
 where p.template_id=m.template_id and i.is_required and not exists(select 1 from public.machine_item_state x where x.machine_id=m.id and x.plan_item_id=i.id and x.status='DONE')) then new_machine_status:='COMPLETED';
 elsif exists(select 1 from public.machine_item_state where machine_id=m.id and status='DONE') then new_machine_status:='IN_PROGRESS'; else new_machine_status:='WAITING'; end if;
 update public.machines set status=new_machine_status,completed_at=case when new_machine_status='COMPLETED' then coalesce(completed_at,now()) else null end where id=m.id;
 return eid;
end $$;

create function public.save_template(p_id uuid, p_name text, p_version integer, p_demo boolean, p_rows jsonb) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare tid uuid:=p_id; r jsonb; pid uuid; sid uuid; existing public.plan_templates;
begin
 perform public.require_role(array['ADMIN']);
 if p_name is null or length(trim(p_name)) not between 1 and 160 or p_version is null or p_version<1 or p_demo is null or p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 2000 then raise exception 'Neplatná šablona (1–2000 listů).' using errcode='22023'; end if;
 if tid is null then
 insert into public.plan_templates(name,version,is_demo) values(trim(p_name),p_version,p_demo) returning id into tid;
 else
 select * into existing from public.plan_templates where id=tid for update;
 if existing.id is null or existing.status<>'DRAFT' then raise exception 'Upravovat lze pouze návrh.' using errcode='22023'; end if;
 update public.plan_templates set name=trim(p_name),version=p_version,is_demo=p_demo where id=tid;
 delete from public.plan_positions where template_id=tid;
 end if;
 for r in select value from jsonb_array_elements(p_rows) loop
 if exists(select 1 from unnest(array['position','position_name','section','section_name','sheet']) k where coalesce(length(trim(r->>k)),0) not between 1 and 160)
 or coalesce(r->>'order','') !~ '^[0-9]{1,6}$' or length(coalesce(r->>'drawing',''))>160 then raise exception 'Neplatný řádek šablony.' using errcode='22023'; end if;
 select id into pid from public.plan_positions where template_id=tid and position_number=r->>'position';
 if pid is null then insert into public.plan_positions(template_id,position_number,name,sort_order) values(tid,r->>'position',r->>'position_name',(r->>'order')::integer) returning id into pid;
 elsif exists(select 1 from public.plan_positions where id=pid and name<>r->>'position_name') then raise exception 'Nekonzistentní název pozice.' using errcode='22023'; end if;
 select id into sid from public.plan_sections where position_id=pid and section_key=r->>'section';
 if sid is null then insert into public.plan_sections(position_id,section_key,name,drawing_number,sort_order) values(pid,r->>'section',r->>'section_name',coalesce(r->>'drawing',''),(r->>'order')::integer) returning id into sid;
 elsif exists(select 1 from public.plan_sections where id=sid and (name<>r->>'section_name' or drawing_number<>coalesce(r->>'drawing',''))) then raise exception 'Nekonzistentní sekce.' using errcode='22023'; end if;
 insert into public.plan_items(section_id,sheet_number,name,sort_order,is_required) values(sid,r->>'sheet',coalesce(r->>'name',''),(r->>'order')::integer,coalesce((r->>'required')::boolean,true));
 end loop;
 perform public.log_event('template',tid,'SAVE_DRAFT',jsonb_build_object('name',p_name,'version',p_version,'sheets',jsonb_array_length(p_rows)));
 return tid;
end $$;
create function public.publish_template(p_id uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.require_role(array['ADMIN']);
 perform 1 from public.plan_templates where id=p_id and status='DRAFT' for update;
 if not found then raise exception 'Návrh neexistuje.' using errcode='22023'; end if;
 if not exists(select 1 from public.plan_items i join public.plan_sections s on s.id=i.section_id join public.plan_positions p on p.id=s.position_id where p.template_id=p_id and i.is_required) then raise exception 'Šablona musí mít povinný list.' using errcode='22023'; end if;
 update public.plan_templates set status='PUBLISHED',published_at=now() where id=p_id;
 perform public.log_event('template',p_id,'PUBLISH');
end $$;
create function public.create_machine(p_number text, p_model text, p_template uuid) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare mid uuid; begin
 perform public.require_role(array['ADMIN','SUPERVISOR']);
 if p_number is null or length(trim(p_number)) not between 1 and 80 or length(p_model)>160 then raise exception 'Neplatné označení automatu.' using errcode='22023'; end if;
 if not exists(select 1 from public.plan_templates where id=p_template and status='PUBLISHED') then raise exception 'Vyberte zveřejněnou šablonu.' using errcode='22023'; end if;
 insert into public.machines(machine_number,model,template_id) values(trim(p_number),coalesce(p_model,''),p_template) returning id into mid;
 perform public.log_event('machine',mid,'CREATE'); return mid;
end $$;
create function public.archive_machine(p_id uuid, p_archive boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare m public.machines; next_status text; begin
 perform public.require_role(array['ADMIN','SUPERVISOR']);
 select * into m from public.machines where id=p_id for update;
 if m.id is null then raise exception 'Automat neexistuje.' using errcode='22023'; end if;
 if p_archive then next_status:='ARCHIVED';
 elsif m.completed_at is not null then next_status:='COMPLETED';
 elsif exists(select 1 from public.machine_item_state where machine_id=p_id and status='DONE') then next_status:='IN_PROGRESS'; else next_status:='WAITING'; end if;
 update public.machines set status=next_status where id=p_id;
 perform public.log_event('machine',p_id,case when p_archive then 'ARCHIVE' else 'RESTORE' end);
end $$;

create function public.add_note(p_machine uuid,p_position uuid,p_content text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid; nid uuid; begin
 actor:=public.require_role(array['ADMIN','SUPERVISOR','WORKER']);
 perform 1 from public.machines where id=p_machine and status<>'ARCHIVED' for update;
 if not found then raise exception 'Automat není aktivní.' using errcode='22023'; end if;
 if p_position is not null and not exists(select 1 from public.machines m join public.plan_positions p on p.template_id=m.template_id where m.id=p_machine and p.id=p_position) then raise exception 'Pozice nepatří k automatu.' using errcode='22023'; end if;
 insert into public.handover_notes(machine_id,position_id,author_user_id,content) values(p_machine,p_position,actor,trim(p_content)) returning id into nid;
 return nid;
end $$;
create function public.report_issue(p_machine uuid,p_position uuid,p_section uuid,p_item uuid,p_description text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid; iid uuid; begin
 actor:=public.require_role(array['ADMIN','SUPERVISOR','WORKER']);
 perform 1 from public.machines where id=p_machine and status<>'ARCHIVED' for update;
 if not found then raise exception 'Automat není aktivní.' using errcode='22023'; end if;
 if not exists(select 1 from public.machines m join public.plan_positions p on p.template_id=m.template_id join public.plan_sections s on s.position_id=p.id
 where m.id=p_machine and p.id=p_position and s.id=p_section and (p_item is null or exists(select 1 from public.plan_items where id=p_item and section_id=s.id))) then raise exception 'Neplatná vazba závady.' using errcode='22023'; end if;
 insert into public.issues(machine_id,position_id,section_id,plan_item_id,reporter_user_id,description) values(p_machine,p_position,p_section,p_item,actor,trim(p_description)) returning id into iid;
 perform public.log_event('issue',iid,'REPORT',jsonb_build_object('machine_id',p_machine)); return iid;
end $$;
create function public.resolve_issue(p_id uuid,p_status text,p_cause text,p_resolution text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid; old_issue public.issues; begin
 actor:=public.require_role(array['ADMIN','SUPERVISOR']);
 if p_status is null or p_status not in ('NEW','IN_PROGRESS','RESOLVED') or length(p_cause)>4000 or length(p_resolution)>4000 or (p_status='RESOLVED' and (coalesce(length(trim(p_resolution)),0)<3 or coalesce(length(trim(p_cause)),0)<3)) then raise exception 'Uveďte stav, příčinu a nápravu.' using errcode='22023'; end if;
 select * into old_issue from public.issues where id=p_id for update;
 if not found then raise exception 'Závada neexistuje.' using errcode='22023'; end if;
 update public.issues set status=p_status,cause=p_cause,resolution=p_resolution,resolved_by=case when p_status='RESOLVED' then actor else null end,resolved_at=case when p_status='RESOLVED' then now() else null end where id=p_id;
 perform public.log_event('issue',p_id,'UPDATE',jsonb_build_object('before',to_jsonb(old_issue),'status',p_status,'cause',p_cause,'resolution',p_resolution));
end $$;

-- Account creation is performed only by the authenticated ADMIN server route using Auth Admin API.
create function public.manage_profile(p_id uuid,p_role public.app_role,p_active boolean,p_invalidate boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid; target public.profiles; begin
 actor:=public.require_role(array['ADMIN']);
 -- Serialize account changes to prevent two admins disabling each other concurrently.
 perform pg_advisory_xact_lock(873191);
 select * into target from public.profiles where id=p_id for update;
 if target.id is null then raise exception 'Účet neexistuje.' using errcode='22023'; end if;
 if actor=p_id and (not p_active or p_role<>'ADMIN') then raise exception 'Vlastní administrátorský přístup nelze odebrat.' using errcode='22023'; end if;
 update public.profiles set role=p_role,is_active=p_active,sessions_valid_after=case when p_invalidate or not p_active then clock_timestamp() else sessions_valid_after end,invalid_before=case when p_invalidate or not p_active then floor(extract(epoch from clock_timestamp()))::bigint else invalid_before end where id=p_id;
 insert into public.audit_events(actor_user_id,entity_type,entity_id,action,metadata) values(actor,'profile',p_id,'UPDATE',jsonb_build_object('role',p_role,'is_active',p_active,'invalidated',p_invalidate));
end $$;
create function public.save_settings(p_retention integer,p_shifts text[]) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 perform public.require_role(array['ADMIN']);
 if p_retention is null or p_shifts is null or cardinality(p_shifts) not between 1 and 12 or exists(select 1 from unnest(p_shifts) s where s is null or length(trim(s)) not between 1 and 40) then raise exception 'Neplatné nastavení.' using errcode='22023'; end if;
 update public.app_settings set retention_days=p_retention,shifts=p_shifts,updated_at=now();
 perform public.log_event('settings',null,'UPDATE',jsonb_build_object('retention_days',p_retention,'shifts',p_shifts));
end $$;

-- Server-only distributed limiter. Keys are HMACs, not employee numbers or IP addresses.
create function public.consume_login_attempt(p_key text,p_max integer default 10) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare n integer; begin
 delete from public.login_limits where window_start<now()-interval '1 day';
 insert into public.login_limits(key,window_start,attempts) values(p_key,now(),1)
 on conflict(key) do update set attempts=case when login_limits.window_start<now()-interval '15 minutes' then 1 else login_limits.attempts+1 end,
 window_start=case when login_limits.window_start<now()-interval '15 minutes' then now() else login_limits.window_start end returning attempts into n;
 return n<=p_max;
end $$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.active_role(),public.current_actor() to authenticated;
grant execute on function public.record_completion(uuid,uuid,boolean,text,text),public.save_template(uuid,text,integer,boolean,jsonb),public.publish_template(uuid),public.create_machine(text,text,uuid),public.archive_machine(uuid,boolean),public.add_note(uuid,uuid,text),public.report_issue(uuid,uuid,uuid,uuid,text),public.resolve_issue(uuid,text,text,text),public.manage_profile(uuid,public.app_role,boolean,boolean),public.save_settings(integer,text[]) to authenticated;
grant execute on function public.consume_login_attempt(text,integer) to service_role;
grant all on all tables in schema public to service_role;

create function public.register_profile(p_auth uuid,p_employee text,p_name text,p_role public.app_role) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid; begin
 perform public.require_role(array['ADMIN']);
 insert into public.profiles(auth_user_id,employee_number,display_name,role) values(p_auth,p_employee,p_name,p_role) returning id into pid;
 perform public.log_event('profile',pid,'CREATE',jsonb_build_object('role',p_role)); return pid;
end $$;
revoke all on function public.register_profile(uuid,text,text,public.app_role) from public,anon;
grant execute on function public.register_profile(uuid,text,text,public.app_role) to authenticated;
