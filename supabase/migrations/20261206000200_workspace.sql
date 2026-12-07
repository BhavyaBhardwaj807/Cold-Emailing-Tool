begin;
alter table public.startups add column if not exists source_url text;
alter table public.founders add column if not exists background text, add column if not exists source_url text;
alter table public.startups enable row level security;
revoke all on public.startups from anon,authenticated;
grant select,insert,update on public.startups to service_role;
alter table public.founders enable row level security;
revoke all on public.founders from anon,authenticated;
grant select,insert,update on public.founders to service_role;
alter table public.founder_emails enable row level security;
revoke all on public.founder_emails from anon,authenticated;
grant select,insert,update on public.founder_emails to service_role;
alter table public.email_drafts enable row level security;
revoke all on public.email_drafts from anon,authenticated;
grant select,insert,update on public.email_drafts to service_role;
alter table public.outreach_events enable row level security;
revoke all on public.outreach_events from anon,authenticated;
grant select,insert,update on public.outreach_events to service_role;
alter table public.contacts enable row level security;
revoke all on public.contacts from anon,authenticated;
grant select,insert,update on public.contacts to service_role;
alter table public.import_batches enable row level security;
revoke all on public.import_batches from anon,authenticated;
grant select,insert,update on public.import_batches to service_role;
alter table public.email_drafts add column user_id uuid references auth.users, add column founder_id uuid references public.founders, alter column contact_id drop not null;
alter table public.email_drafts add constraint email_drafts_target check(user_id is null or num_nonnulls(contact_id,founder_id)=1);
alter table public.outreach_events add column user_id uuid references auth.users, add column founder_id uuid references public.founders, alter column contact_id drop not null;
alter table public.outreach_events add constraint outreach_events_target check(user_id is null or num_nonnulls(contact_id,founder_id)=1);
alter table public.email_drafts add column explanation text;
create unique index draft_founder on public.email_drafts(user_id,founder_id);
create unique index draft_contact on public.email_drafts(user_id,contact_id);
create unique index startup_domain on public.startups(lower(rtrim(website,'/')));
create unique index founder_identity on public.founders(startup_id,lower(trim(name)));
create unique index founder_address on public.founder_emails(founder_id,lower(email));
alter table public.founder_emails add constraint address_source check(source_url is not null and source_url ~ '^https://' and verification_status is not null) not valid;
do $$
declare item record; company_id uuid;
begin
for item in select * from (values
('Adalat AI','https://adalat.ai/','court operations','AI','YC F2026','https://www.ycombinator.com/companies/adalat-ai','Utkarsh Saxena','Founder/CEO'),
('Kailash Labs','https://www.kailashlabs.com/','specialized video reasoning models','AI','YC F2026','https://www.ycombinator.com/companies/kailash-labs','shubham sharma','Founder/CEO'),
('Waybill','https://www.waybill.to/','procurement and inventory for deep tech','SaaS','YC S2026','https://www.ycombinator.com/companies/waybill','Rishi Laddha','Founder/CEO'),
('Result','https://result.dev/','online business creation','SaaS','YC P2026','https://www.ycombinator.com/companies/result','Aaryan Kushwah','Founder/CEO'),
('Lab0','https://lab0.ai','ERP implementation agents','SaaS','YC P2026','https://www.ycombinator.com/companies/lab0','Onkar Borade','Founder/CEO'),
('Cardboard','https://cardboard.ai','video editing from raw footage','AI','YC W2026','https://www.ycombinator.com/companies/cardboard','Saksham Aggarwal','Founder/CEO'),
('RamAIn','https://ramain.ai','computer agents for business tasks','AI','YC W2026','https://www.ycombinator.com/companies/ramain','Shourya Vir Jain','Founder/CEO'),
('Ressl AI','https://ressl.ai','agent training and evaluation','AI','YC W2026','https://www.ycombinator.com/companies/ressl-ai','Arushi Gandhi','Founder/CEO'),
('Bolna AI','https://bolna.ai','voice interfaces for India','AI','YC F2025','https://www.ycombinator.com/companies/bolna-ai','Maitreya Wagh','Founder/CEO'),
('Frekil','https://www.frekil.com','real world evidence analysis','Health','YC P2025','https://www.ycombinator.com/companies/frekil','Nikhil Tiwari','Founder/CEO'),
('Optifye.ai','https://www.optifye.ai','workforce monitoring with cameras','AI','YC W2025','https://www.ycombinator.com/companies/optifye-ai','Vivaan Baid','Founder/CEO'),
('Paasa','https://paasa.com','international stock investing','Fintech','YC S2024','https://www.ycombinator.com/companies/paasa','Nitish Sahni','Founder/CEO'),
('Rowboat Labs','https://www.rowboatlabs.com','open source assistant with memory','AI','YC S2024','https://www.ycombinator.com/companies/rowboat-labs','Arjun Maheswaran','Founder/CEO'),
('SureBright','https://surebright.com/','retail warranty management','Retail','YC S2024','https://www.ycombinator.com/companies/surebright','Manish Chauhan','Founder/CEO'),
('xPay','https://www.xpaycheckout.com/','international SaaS billing and tax','Fintech','YC W2024','https://www.ycombinator.com/companies/xpay','Aniket Gupta','Founder/CEO'),
('Yenmo','https://yenmo.in/','loans backed by investments','Fintech','YC W2024','https://www.ycombinator.com/companies/yenmo','Ashutosh Purohit','Founder'),
('Infinity','https://www.infinityapp.in/','cross border banking for small businesses','Fintech','YC W2024','https://www.ycombinator.com/companies/infinity','Sourav Choraria','Founder/CEO'),
('CORE','https://getcore.me','personal assistant software','AI','YC S2023','https://www.ycombinator.com/companies/heysol','Manik Aggarwal','Founder'),
('ClickPe','https://clickpe.ai/','digital finance','Fintech','YC W2023','https://www.ycombinator.com/companies/clickpe','Shashwat Shrikhande','Founder'),
('Floworks','https://floworks.ai/','sales development automation','AI','YC W2023','https://www.ycombinator.com/companies/floworks','Sarthak Shrivastava','Founder'),
('ShortLoop','https://shortloop.dev/','automotive dealership phone support','AI','YC W2023','https://www.ycombinator.com/companies/shortloop','Vishnu Vinjam','Founder'),
('SuperKalam','https://superkalam.com','AI exam preparation','Education','YC W2023','https://www.ycombinator.com/companies/superkalam','Vimal Singh Rathore','Founder'),
('Retape','https://www.retape.ai/','AI debt settlement software','Fintech','YC W2023','https://www.ycombinator.com/companies/retape','Sahil Singla','Founder'),
('DrDroid','https://drdroid.io/','production incident troubleshooting','Developer tools','YC W2023','https://www.ycombinator.com/companies/drdroid','Siddarth Jain','Founder'),
('Gullak Money','https://gullak.money','automated gold savings','Fintech','YC S2022','https://www.ycombinator.com/companies/gullak-money','Naimisha Rao','Founder'),
('Coupl','https://coupl.money/','banking for couples','Fintech','YC S2022','https://www.ycombinator.com/companies/coupl','Kushagra Manglik','Founder/CEO'),
('Craze','https://www.craze.ai/','creative video production','AI','YC S2022','https://www.ycombinator.com/companies/craze','Kabir Nagral','Founder'),
('PrimeVault','https://www.primevault.com','stablecoin infrastructure','Fintech','YC S2022','https://www.ycombinator.com/companies/primevault','Prashant Upadhyay','Founder'),
('AlgoTest','https://algotest.in','options trading tools','Fintech','YC S2022','https://www.ycombinator.com/companies/algotest','Raghav Malik','Founder'),
('Slidely AI','https://slidely.ai/','PowerPoint presentation creation','AI','YC S2022','https://www.ycombinator.com/companies/slidely-ai','Apoorve Singhal','Founder')
) as sample(company,site,product,sector,batch,source,person,title)
loop
select id into company_id from public.startups where lower(name)=lower(item.company) or lower(rtrim(website,'/'))=lower(rtrim(item.site,'/')) limit 1;
if company_id is null then
insert into public.startups(name,website,description,industry,stage,source_url) values(item.company,item.site,item.product,item.sector,item.batch,item.source) returning id into company_id;
end if;
insert into public.founders(startup_id,name,role,source_url) values(company_id,item.person,item.title,item.source) on conflict do nothing;
end loop;
end $$;
update public.founders set background=case name
when 'Utkarsh Saxena' then 'Former Indian Supreme Court law clerk with postgraduate training at Harvard and Oxford.'
when 'Rishi Laddha' then 'Worked on supply chain operations at LAT Aerospace and AI trading assistants at INDmoney.'
when 'Maitreya Wagh' then 'Worked in engineering and consulting before building voice AI.'
when 'Arjun Maheswaran' then 'Previously co-founded Agara AI and worked at Twitter.'
when 'Siddarth Jain' then 'Worked in data science at Shadowfax and investing at Accel. Studied electrical engineering at IIT Delhi.'
end where background is null and (name,source_url) in (('Utkarsh Saxena','https://www.ycombinator.com/companies/adalat-ai'),('Rishi Laddha','https://www.ycombinator.com/companies/waybill'),('Maitreya Wagh','https://www.ycombinator.com/companies/bolna-ai'),('Arjun Maheswaran','https://www.ycombinator.com/companies/rowboat-labs'),('Siddarth Jain','https://www.ycombinator.com/companies/drdroid'));
create function public.save_research(item jsonb) returns void language plpgsql security invoker set search_path=public as $$
declare sid uuid:=nullif(item->>'startup','')::uuid; fid uuid:=nullif(item->>'founder','')::uuid;
begin
if sid is null then
insert into startups(name) values(item->>'company') returning id into sid;
end if;
update startups set name=item->>'company',website=item->>'website',industry=item->>'industry',stage=item->>'stage',description=item->>'description',source_url=item->>'source' where id=sid;
if not found then raise exception 'Missing startup'; end if;
if fid is null then
insert into founders(startup_id,name) values(sid,item->>'name') returning id into fid;
end if;
update founders set name=item->>'name',role=item->>'role',linkedin_url=nullif(item->>'linkedin',''),background=item->>'background',source_url=item->>'evidence' where id=fid and startup_id=sid;
if not found then raise exception 'Missing founder'; end if;
if coalesce(item->>'email','')<>'' then
insert into founder_emails(founder_id,email,verification_status,source_url) values(fid,lower(item->>'email'),'unverified',item->>'citation') on conflict do nothing;
end if;
end $$;
revoke execute on function public.save_research(jsonb) from public,anon,authenticated;
grant execute on function public.save_research(jsonb) to service_role;
commit;

