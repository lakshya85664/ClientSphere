insert into records(org,owner,kind,name,amount,stage,fields) values
('atlas','arya','deal','Cobalt Systems',420000,'Discovery','{"plan":"Platform rollout"}'),
('atlas','dev','deal','Aster Studio',180000,'Discovery','{"plan":"Team licenses"}'),
('atlas','arya','deal','Indigo Labs',650000,'Qualified','{"plan":"Annual renewal"}'),
('atlas','dev','deal','Mango Works',350000,'Qualified','{"plan":"Expansion"}'),
('atlas','arya','deal','Evergreen',780000,'Proposal','{"plan":"Enterprise plan"}'),
('atlas','dev','deal','Northstar',225000,'Won','{"plan":"Pilot"}');
insert into records(org,owner,kind,name,email) values
('atlas','arya','contact','Nila Shah','nila@example.test'),('atlas','arya','company','Cobalt Systems',null),('atlas','arya','company','Aster Studio',null),
('atlas','arya','lead','Aman Mehta','aman@example.test');
insert into links(org,contact,company) select c.org,c.id,b.id from records c join records b on c.org=b.org where c.kind='contact' and b.kind='company';
