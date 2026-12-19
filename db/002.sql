BEGIN;
CREATE TABLE IF NOT EXISTS rules(
 org text, id uuid default gen_random_uuid(), stage text not null check(stage in ('Qualified','Proposal','Won','Lost')),
 minimum integer not null check(minimum>=0),delay integer not null check(delay between 0 and 43200),
 title text not null,enabled boolean default true,primary key(org,id));
CREATE TABLE IF NOT EXISTS jobs(
 org text,id uuid default gen_random_uuid(),parent uuid not null,rule uuid not null,version integer not null,
 due timestamptz not null, state text default 'waiting',attempts integer default 0,reason text,
 primary key(org,id),unique(org,parent,version,rule),foreign key(org,parent) references records on delete cascade,
 foreign key(org,rule) references rules on delete cascade);
create index if not exists due_jobs on jobs(due) where state='waiting';
CREATE TABLE IF NOT EXISTS actions(
 org text,id uuid default gen_random_uuid(),parent uuid not null,actor text not null,
 kind text not null check(kind in ('task','email','calendar')),title text not null,
 status text not null,source text not null,version integer not null,
 due timestamptz default now(), created timestamptz default now(),feedback text,
 primary key(org,id),unique(org,parent,source),foreign key(org,parent) references records on delete cascade,
 foreign key(org,actor) references members);
CREATE TABLE IF NOT EXISTS preferences(
 org text,parent uuid,consent boolean default false,primary key(org,parent),
 foreign key(org,parent) references records on delete cascade);
CREATE TABLE IF NOT EXISTS receipts(org text,id uuid,primary key(org,id));
CREATE TABLE IF NOT EXISTS model_runs(org text,actor text,trace text,model text,outcome text,latency integer,
 hits integer,units integer,created timestamptz default now());
CREATE OR REPLACE FUNCTION schedule_followups() RETURNS trigger LANGUAGE plpgsql AS $$
begin
 if new.kind='deal' and new.stage<>old.stage then
 insert into jobs(org,parent,rule,version,due)
 select new.org,new.id,id,new.version,now()+delay*interval '1 minute' from rules
 where org=new.org and enabled and stage=new.stage and minimum<=new.amount on conflict do nothing;
 end if;
 return new;
end $$;
DROP TRIGGER IF EXISTS deal_change ON records;
CREATE TRIGGER deal_change AFTER UPDATE OF stage ON records FOR EACH ROW EXECUTE FUNCTION schedule_followups();
COMMIT;
