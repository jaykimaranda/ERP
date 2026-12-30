-- A THIRD SET OF SAMPLE DATA. Every name and number here is made up.
-- Not a migration: run it by hand, once, after load.sql and load-more.sql.
-- It brings sales orders (30), purchase orders (20), invoices and bills (28) and
-- payments (22) to 100 in total. No new products, customers or suppliers. It
-- only adds rows, and clear.sql takes them out together with the others. No two
-- orders are the same.
--
-- Each line below is one order: who, when it was made, ship by or expected date,
-- status, when it was shipped or received, its products, and its payments.
-- A payment without an amount pays what is left.
--
-- Stock movements, invoices, payments and the log are worked out from that.

begin;
set local lock_timeout = '10s';

do $$
declare
  used text;
begin
  if to_regprocedure('public.need_person()') is null then
    raise exception 'Run load.sql and load-more.sql first. Nothing was added.';
  end if;
  perform 1 from public.counters for update;
  select string_agg(last_number::text, ' ' order by name) into used from public.counters where name <> 'export';
  if used <> '7 8 10 16' then
    raise exception 'This only runs right after load-more.sql, so nothing was added. The numbers would clash.';
  end if;
end $$;

-- Sample rows have no person. The rule is switched on again at the end.
alter table public.products disable trigger need_person;
alter table public.customers disable trigger need_person;
alter table public.suppliers disable trigger need_person;
alter table public.sales_orders disable trigger need_person;
alter table public.purchase_orders disable trigger need_person;
alter table public.stock_movements disable trigger need_person;
alter table public.invoices disable trigger need_person;
alter table public.payments disable trigger need_person;
alter table public.activity_log disable trigger need_person;

create temp table new_orders on commit drop as
select kind, party, status, items, paid, due::date as due,
  ('2026-' || made || '+08')::timestamptz as at, ('2026-' || nullif(done, '') || '+08')::timestamptz as done,
  case kind when 'SO' then 'SO-' || lpad((16 + n)::text, 4, '0') else 'PO-' || lpad((10 + n)::text, 4, '0') end as number,
  null::text as invoice_number, null::numeric as total
from (
  select 'PO' as kind, row_number() over (order by made) as n, * from (values
  ('Clayworks Trading', '11-02 08:57', '2026-11-11', 'Received', '11-07 09:31', 'BTL-07 68', '11-17 17:11 Bank transfer 80; 12-04 17:09 Bank transfer'),
  ('Clayworks Trading', '11-10 09:37', '2026-11-16', 'Received', '11-17 10:46', 'BTL-07 62', '11-23 18:08 Bank transfer'),
  ('Oakline Furniture Co.', '11-24 11:43', '2026-12-01', 'Received', '12-02 09:56', 'STL-04 5', '12-09 17:49 Bank transfer'),
  ('Oakline Furniture Co.', '11-27 11:54', '2026-12-05', 'Cancelled', '', 'CHR-01 14, STL-04 23, TBL-02 14', ''),
  ('Blue Harbor Bags', '12-09 09:43', '2026-12-16', 'Received', '12-17 09:22', 'BAG-04 19, BAG-08 43', '12-30 17:11 Bank transfer 330'),
  ('Blue Harbor Bags', '12-14 09:40', '2026-12-22', 'Received', '12-22 11:06', 'BAG-04 18', '12-30 17:03 Cash'),
  ('Summit Office Supply', '12-22 10:05', '2027-01-08', 'Ordered', '', 'ORG-09 23, WBD-01 16', ''),
  ('Summit Office Supply', '12-23 10:31', '2027-01-02', 'Ordered', '', 'OFF-02 51, ORG-09 37', ''),
  ('Blue Harbor Bags', '12-28 09:10', '2027-01-15', 'Ordered', '', 'BAG-08 37', ''),
  ('Clayworks Trading', '12-30 11:32', '2027-01-14', 'Ordered', '', 'HOM-03 26', '')
  ) as p (party, made, due, status, done, items, paid)
  union all
  select 'SO', row_number() over (order by made), * from (values
  ('Riverside Gym', '10-19 08:05', '2026-10-24', 'Shipped', '10-26 14:33', 'BTL-04 7, PEN-07 32', '11-08 17:16 Bank transfer'),
  ('Greenleaf Studio', '11-09 09:22', '2026-11-16', 'Shipped', '11-14 13:48', 'CHR-01 13, ORG-09 31', ''),
  ('Greenleaf Studio', '11-21 08:24', '2026-11-27', 'Shipped', '11-23 14:10', 'BTL-07 42, STL-04 6', '12-06 18:51 Card'),
  ('Corner Bakery', '11-27 11:01', '2026-12-04', 'Shipped', '12-01 13:13', 'BTL-07 34, CHR-01 8', '12-07 18:54 Card 370; 12-13 18:00 Bank transfer'),
  ('Northside School', '11-30 09:10', '2026-12-07', 'Shipped', '12-07 16:57', 'BTL-04 8', '12-12 18:31 Bank transfer'),
  ('Harbor Books', '12-11 10:15', '2026-12-19', 'Shipped', '12-17 14:17', 'BAG-04 9, STP-05 17', '12-30 18:36 Bank transfer'),
  ('Riverside Gym', '12-21 08:12', '2026-12-28', 'Shipped', '12-26 13:39', 'BAG-08 9', ''),
  ('Northside School', '12-21 08:50', '2026-12-26', 'Shipped', '12-24 13:20', 'BTL-07 27', ''),
  ('Bright Minds Tutoring', '12-21 09:47', '2026-12-28', 'Cancelled', '', 'BTL-07 25, CHR-01 6', ''),
  ('Oak & Pine Rentals', '12-26 08:00', '2027-01-07', 'Ready to ship', '', 'BTL-07 5, HOM-03 2', ''),
  ('Corner Bakery', '12-26 10:38', '2027-01-04', 'Packing', '', 'BAG-08 3, BTL-07 8', ''),
  ('Harbor Books', '12-29 10:14', '2027-01-07', 'Packing', '', 'MUG-06 3', ''),
  ('Lakeside Hotel', '12-29 10:15', '2027-01-06', 'New', '', 'BAG-04 7', ''),
  ('Maple Street Cafe', '12-30 10:31', '2027-01-08', 'New', '', 'CHR-01 5, OFF-02 6, ORG-09 2', '')
  ) as s (party, made, due, status, done, items, paid)
) as o;

-- Invoices and bills are numbered in the order they were made.
update new_orders o set invoice_number = case o.kind when 'SO' then 'INV-' || lpad((8 + f.n)::text, 4, '0') else 'BILL-' || lpad((7 + f.n)::text, 4, '0') end
from (select number, row_number() over (partition by kind order by done) as n from new_orders where done is not null) as f
where f.number = o.number;

create temp table new_items on commit drop as
select o.kind, o.number, p.id as product_id, p.sku, split_part(i.item, ' ', 2)::integer as quantity, case o.kind when 'SO' then p.price else p.cost end as price
from new_orders o cross join lateral string_to_table(o.items, ', ') as i (item)
join public.products p on p.sku = split_part(i.item, ' ', 1);

update new_orders o set total = (select sum(quantity * price) from new_items i where i.number = o.number);

insert into public.purchase_orders (number, supplier_id, ordered_on, expected_on, status, created_at)
select o.number, s.id, (o.at at time zone interval '08:00')::date, o.due, o.status, o.at
from new_orders o join public.suppliers s on s.name = o.party where o.kind = 'PO' order by o.number;
insert into public.sales_orders (number, customer_id, ordered_on, ship_by, status, created_at)
select o.number, c.id, (o.at at time zone interval '08:00')::date, o.due, o.status, o.at
from new_orders o join public.customers c on c.name = o.party where o.kind = 'SO' order by o.number;

insert into public.purchase_order_items (purchase_order_id, product_id, quantity, cost)
select o.id, i.product_id, i.quantity, i.price from new_items i join public.purchase_orders o on o.number = i.number order by i.number, i.sku;
insert into public.sales_order_items (sales_order_id, product_id, quantity, price)
select o.id, i.product_id, i.quantity, i.price from new_items i join public.sales_orders o on o.number = i.number order by i.number, i.sku;

-- What came in goes first, so stock never looks too low on the way.
insert into public.stock_movements (product_id, type, change, sales_order_id, purchase_order_id, created_at)
select i.product_id, case o.kind when 'PO' then 'Received' else 'Sold' end, case o.kind when 'PO' then i.quantity else -i.quantity end, so.id, po.id, o.done
from new_orders o join new_items i on i.number = o.number
left join public.sales_orders so on so.number = o.number
left join public.purchase_orders po on po.number = o.number
where o.done is not null
order by o.kind, o.done, i.product_id;

insert into public.invoices (number, kind, sales_order_id, purchase_order_id, party_name, issued_on, due_on, total, created_at)
select o.invoice_number, case o.kind when 'SO' then 'customer' else 'supplier' end, so.id, po.id, o.party, d.day,
  d.day + case o.kind when 'SO' then t.customer_terms_days else t.supplier_terms_days end, o.total, o.done
from new_orders o
cross join public.settings t
cross join lateral (select (o.done at time zone interval '08:00')::date as day) as d
left join public.sales_orders so on so.number = o.number
left join public.purchase_orders po on po.number = o.number
where o.done is not null
order by o.done;

create temp table new_payments on commit drop as
select o.kind, o.party, o.invoice_number, p.at, p.method,
  coalesce(p.amount, o.total - coalesce(sum(p.amount) over (partition by o.number), 0)) as amount,
  o.total
from new_orders o
cross join lateral (
  select ('2026-' || m[1] || '+08')::timestamptz as at, m[2] as method, m[3]::numeric as amount
  from string_to_table(nullif(o.paid, ''), '; ') as x (line)
  cross join lateral regexp_match(x.line, '^(\S+ \S+) (Bank transfer|Cash|Card) ?(\d+)?$') as m
) as p;

insert into public.payments (invoice_id, paid_on, amount, method, created_at)
select i.id, (p.at at time zone interval '08:00')::date, p.amount, p.method, p.at
from new_payments p join public.invoices i on i.number = p.invoice_number
order by p.at;

update public.counters set last_number = case name
  when 'sales_order' then 30 when 'purchase_order' then 20 when 'invoice' then 16 when 'bill' then 12
end
where name <> 'export';

-- The log, written from the records above.
insert into public.activity_log (person, area, action, record, detail, products, created_at)
select 'Sample data', area, action, record, detail, products, at from (
  select case kind when 'SO' then 'Sales' else 'Buying' end as area, 'created' as action, number || ', ' || party as record,
    'Order total: ' || to_char(total, 'FM$999,990.00') as detail, null::jsonb as products, at
  from new_orders
  union all
  select case o.kind when 'SO' then 'Sales' else 'Buying' end, u.action, o.number || ', ' || o.party, 'Status: ' || u.change, null, o.at + u.later
  from new_orders o join (values
    ('SO', 'Cancelled', 'cancelled', 'New → Cancelled', interval '4 hours'),
    ('PO', 'Cancelled', 'cancelled', 'Ordered → Cancelled', interval '4 hours'),
    ('SO', 'Packing', 'updated', 'New → Packing', interval '3 hours'),
    ('SO', 'Ready to ship', 'updated', 'New → Packing', interval '3 hours'),
    ('SO', 'Ready to ship', 'updated', 'Packing → Ready to ship', interval '5 hours 20 minutes')
  ) as u (kind, status, action, change, later) on u.kind = o.kind and u.status = o.status
  union all
  select case o.kind when 'SO' then 'Sales' else 'Buying' end, case o.kind when 'SO' then 'shipped' else 'received' end, o.number || ', ' || o.party,
    case o.kind when 'SO' then 'Invoice ' else 'Bill ' end || o.invoice_number || ' created for ' || to_char(o.total, 'FM$999,990.00'),
    (select jsonb_agg(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit,
       'what', case o.kind when 'SO' then 'Sold' else 'Received' end, 'quantity', case o.kind when 'SO' then -i.quantity else i.quantity end, 'note', o.number) order by p.id)
     from new_items i join public.products p on p.id = i.product_id where i.number = o.number),
    o.done
  from new_orders o where o.done is not null
  union all
  select 'Payments', case kind when 'SO' then 'recorded a payment from' else 'recorded a payment to' end, party || ', ' || invoice_number,
    'Paid ' || to_char(amount, 'FM$999,990.00') || ', ' || to_char(total - sum(amount) over (partition by invoice_number order by at), 'FM$999,990.00') || ' left', null, at
  from new_payments
) as entries
order by at;

alter table public.products enable trigger need_person;
alter table public.customers enable trigger need_person;
alter table public.suppliers enable trigger need_person;
alter table public.sales_orders enable trigger need_person;
alter table public.purchase_orders enable trigger need_person;
alter table public.stock_movements enable trigger need_person;
alter table public.invoices enable trigger need_person;
alter table public.payments enable trigger need_person;
alter table public.activity_log enable trigger need_person;

commit;
