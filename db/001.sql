CREATE TABLE IF NOT EXISTS members(
 org text, id text, team text not null, role text not null check(role in ('admin','manager','rep','marketing','support')), primary key(org,id)
);
CREATE TABLE IF NOT EXISTS sessions(
 token text primary key,org text,id text,expires timestamptz not null, foreign key(org,id) references members
);
CREATE TABLE IF NOT EXISTS records(
 org text, id uuid default gen_random_uuid(), kind text not null check(kind in ('company','contact','lead','deal')),
 owner text not null, name text not null, email text, amount integer not null default 0 check(amount>=0),
 stage text not null default 'Discovery' check(stage in ('Discovery','Qualified','Proposal','Won','Lost')),
 fields jsonb not null default '{}',version integer not null default 1,created timestamptz default now(),
 primary key(org,id),unique(org,id,kind),foreign key(org,owner) references members
);
create unique index if not exists dedupe on records(org,kind,lower(email));
create index if not exists record_list on records(org,kind,created desc);
create table if not exists links(
 org text, contact uuid, company uuid, a text generated always as ('contact') stored,b text generated always as ('company') stored,
 primary key(org,contact,company),foreign key(org,contact,a) references records(org,id,kind) on delete cascade,
 foreign key(org,company,b) references records(org,id,kind) on delete cascade
);
create table if not exists collaborators(
 org text,deal uuid,member text,k text generated always as ('deal') stored, primary key(org,deal,member),
 foreign key(org,deal,k) references records(org,id,kind) on delete cascade,foreign key(org,member) references members
);
create table if not exists events(
 org text,parent uuid,id uuid default gen_random_uuid(), actor text not null,action text not null,body text not null,created timestamptz default now(),
 primary key(org,id),foreign key(org,parent) references records on delete cascade,foreign key(org,actor) references members
);
create index if not exists timeline on events(org,parent,created desc);
create table if not exists audit(org text,actor text,action text,target text,request text,created timestamptz default now());
insert into members values ('atlas','admin','west','admin'),('atlas','mira','west','manager'),('atlas','arya','west','rep'),('atlas','dev','west','rep'),('atlas','sam','east','rep'),('atlas','zoe','west','marketing'),('atlas','ria','west','support'),('orbit','admin','west','admin') on conflict do nothing;
