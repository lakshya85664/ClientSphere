BEGIN;
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
select id,name,stage,amount from records where org='atlas' and pipeline='default' and kind='deal' order by created desc limit 50;
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
select action,target,created from audit where org='atlas' order by created desc limit 50;
ROLLBACK;
