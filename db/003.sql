BEGIN;
CREATE TABLE IF NOT EXISTS pipelines(
 org text, slug text check(slug ~ '^[a-z0-9-]{1,40}$'), name text not null check(length(name) between 1 and 100),
 discovery integer not null default 20 check(discovery between 0 and 100),
 qualified integer not null default 50 check(qualified between 0 and 100),
 proposal integer not null default 80 check(proposal between 0 and 100),
 primary key(org,slug),check(discovery<=qualified and qualified<=proposal)
);
insert into pipelines(org,slug,name) select distinct org,'default','Main sales' from members on conflict do nothing;
alter table records add column if not exists pipeline text not null default 'default';
DO $$ BEGIN
 IF NOT EXISTS(select 1 from pg_constraint where conname='records_pipeline_fk' and conrelid='records'::regclass) THEN
 alter table records add constraint records_pipeline_fk foreign key(org,pipeline) references pipelines(org,slug);
 END IF;
END $$;
create index if not exists pipeline_list on records(org,pipeline,kind,created desc);
create index if not exists events_closed on events(org,parent,created) where action='Stage';
create index if not exists model_runs_actor on model_runs(org,actor,created desc);
create index if not exists audit_created on audit(org,created desc);
COMMIT;
