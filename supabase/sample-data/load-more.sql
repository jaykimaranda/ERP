-- MORE SAMPLE DATA. Every name and number here is made up.
-- Not a migration: run it by hand, once, after load.sql.
-- It only adds rows. Nothing that is already there is changed.
-- clear.sql takes these rows out together with the first ones, because they
-- have no person either (created_by, or user_id in the log, is empty).
--
-- 100 records, plus the log entries that describe them. No product, customer,
-- supplier or order appears twice, here or in load.sql.

begin;
set local lock_timeout = '10s'; -- Give up instead of making people wait.

do $$
declare
  used text;
begin
  if to_regprocedure('public.need_person()') is null then
    raise exception 'Run load.sql first. Nothing was added.';
  end if;
  -- Locked, so nobody takes one of these numbers in the meantime.
  perform 1 from public.counters for update;
  select string_agg(last_number::text, ' ' order by name) into used from public.counters where name <> 'export';
  if used <> '3 4 4 7' then -- bill, invoice, purchase_order, sales_order
    raise exception 'Orders or invoices were added after load.sql, so nothing was added. The numbers below would clash.';
  end if;
end $$;

-- Sample rows have no person. This also keeps everyone else from adding rows
-- until the end, where the rule is switched on again.
alter table public.products disable trigger need_person;
alter table public.customers disable trigger need_person;
alter table public.suppliers disable trigger need_person;
alter table public.sales_orders disable trigger need_person;
alter table public.purchase_orders disable trigger need_person;
alter table public.stock_movements disable trigger need_person;
alter table public.invoices disable trigger need_person;
alter table public.payments disable trigger need_person;
alter table public.activity_log disable trigger need_person;

-- ---------- Products, customers and suppliers ----------

create temp table added on commit drop as
select * from (values
  ('BAG-04', 'Laptop backpack', 'Bags', 'each', 21.00, 42.00, 8),
  ('BAG-08', 'Lunch bag', 'Bags', 'each', 6.20, 14.50, 15),
  ('BTL-07', 'Glass bottle', 'Kitchen', 'each', 4.10, 11.25, 12),
  ('HOM-03', 'Ceramic vase', 'Home', 'each', 8.20, 19.50, 8),
  ('MUG-06', 'Travel mug', 'Kitchen', 'each', 6.50, 15.50, 15),
  ('OFF-02', 'Desk calendar', 'Office', 'each', 3.40, 8.50, 20),
  ('STL-04', 'Bar stool', 'Furniture', 'each', 24.50, 48.00, 6),
  ('STP-05', 'Stapler', 'Office', 'each', 4.60, 10.75, 10),
  ('TBL-02', 'Folding table', 'Furniture', 'each', 31.00, 59.00, 6),
  ('WBD-01', 'Whiteboard', 'Office', 'each', 19.00, 39.00, 5)
) as p (sku, name, category, unit, cost, price, reorder_at);

insert into public.products (sku, name, category, unit, cost, price, reorder_at, created_at)
select *, timestamptz '2026-10-19 09:00+08' + row_number() over (order by sku) * interval '4 minutes'
from added order by sku;

insert into public.customers (name, created_at) values
  ('Greenleaf Studio', '2026-11-05 11:10+08'),
  ('Corner Bakery', '2026-11-26 09:35+08'),
  ('Bright Minds Tutoring', '2026-12-11 13:20+08'),
  ('Oak & Pine Rentals', '2026-12-14 10:45+08'),
  ('Willow Dental Clinic', '2026-12-21 15:05+08'),
  ('Sunrise Yoga', '2026-12-27 11:25+08'),
  ('Lakeside Hotel', '2026-12-28 14:15+08'),
  ('Pixel Print Shop', '2026-12-30 09:50+08');

insert into public.suppliers (name, created_at) values
  ('Clayworks Trading', '2026-10-20 09:15+08'),
  ('Oakline Furniture Co.', '2026-11-03 10:40+08'),
  ('Blue Harbor Bags', '2026-11-16 13:30+08'),
  ('Summit Office Supply', '2026-12-03 09:55+08');

-- ---------- Orders ----------

create temp table new_orders on commit drop as
select number, party, at::timestamptz as at, due::date as due, status from (values
  ('PO-0005', 'Clayworks Trading', '2026-10-20 09:15+08', '2026-10-28', 'Received'),
  ('PO-0006', 'Oakline Furniture Co.', '2026-11-03 10:40+08', '2026-11-12', 'Received'),
  ('PO-0007', 'Blue Harbor Bags', '2026-11-16 13:30+08', '2026-11-25', 'Received'),
  ('PO-0008', 'Summit Office Supply', '2026-12-03 09:55+08', '2026-12-11', 'Received'),
  ('PO-0009', 'Blue Harbor Bags', '2026-12-17 16:20+08', '2026-12-29', 'Cancelled'),
  ('PO-0010', 'Clayworks Trading', '2026-12-29 15:40+08', '2027-01-08', 'Ordered'),
  ('SO-0008', 'Greenleaf Studio', '2026-11-05 11:10+08', '2026-11-12', 'Shipped'),
  ('SO-0009', 'Corner Bakery', '2026-11-26 09:35+08', '2026-12-03', 'Shipped'),
  ('SO-0010', 'Bright Minds Tutoring', '2026-12-11 13:20+08', '2026-12-18', 'Shipped'),
  ('SO-0011', 'Oak & Pine Rentals', '2026-12-14 10:45+08', '2026-12-21', 'Shipped'),
  ('SO-0012', 'Willow Dental Clinic', '2026-12-21 15:05+08', '2026-12-28', 'Cancelled'),
  ('SO-0013', 'Sunrise Yoga', '2026-12-27 11:25+08', '2027-01-02', 'Ready to ship'),
  ('SO-0014', 'Lakeside Hotel', '2026-12-28 14:15+08', '2027-01-05', 'Packing'),
  ('SO-0015', 'Maple Street Cafe', '2026-12-29 16:30+08', '2027-01-07', 'New'),
  ('SO-0016', 'Pixel Print Shop', '2026-12-30 09:50+08', '2027-01-08', 'New')
) as o (number, party, at, due, status);

insert into public.purchase_orders (number, supplier_id, ordered_on, expected_on, status, created_at)
select o.number, s.id, (o.at at time zone interval '08:00')::date, o.due, o.status, o.at
from new_orders o join public.suppliers s on s.name = o.party
where o.number like 'PO-%' order by o.number;

insert into public.sales_orders (number, customer_id, ordered_on, ship_by, status, created_at)
select o.number, c.id, (o.at at time zone interval '08:00')::date, o.due, o.status, o.at
from new_orders o join public.customers c on c.name = o.party
where o.number like 'SO-%' order by o.number;

-- Each line takes the product's own cost or price.
insert into public.purchase_order_items (purchase_order_id, product_id, quantity, cost)
select o.id, p.id, i.quantity, p.cost
from (values
  ('PO-0005', 'BTL-07', 36), ('PO-0005', 'HOM-03', 24), ('PO-0005', 'MUG-06', 48),
  ('PO-0006', 'STL-04', 20), ('PO-0006', 'TBL-02', 15),
  ('PO-0007', 'BAG-04', 25), ('PO-0007', 'BAG-08', 40),
  ('PO-0008', 'OFF-02', 60), ('PO-0008', 'STP-05', 30), ('PO-0008', 'WBD-01', 18),
  ('PO-0009', 'BAG-03', 32),
  ('PO-0010', 'MUG-05', 50)
) as i (number, sku, quantity)
join public.purchase_orders o on o.number = i.number
join public.products p on p.sku = i.sku
order by i.number, i.sku;

insert into public.sales_order_items (sales_order_id, product_id, quantity, price)
select o.id, p.id, i.quantity, p.price
from (values
  ('SO-0008', 'HOM-03', 10), ('SO-0008', 'MUG-06', 24),
  ('SO-0009', 'BAG-08', 15), ('SO-0009', 'MUG-06', 18),
  ('SO-0010', 'OFF-02', 35), ('SO-0010', 'WBD-01', 18),
  ('SO-0011', 'TBL-02', 9),
  ('SO-0012', 'BAG-04', 14),
  ('SO-0013', 'BAG-04', 6), ('SO-0013', 'BTL-07', 12),
  ('SO-0014', 'ORG-09', 5), ('SO-0014', 'STL-04', 8),
  ('SO-0015', 'BAG-08', 11), ('SO-0015', 'CHR-01', 7),
  ('SO-0016', 'NTB-11', 21), ('SO-0016', 'STP-05', 13)
) as i (number, sku, quantity)
join public.sales_orders o on o.number = i.number
join public.products p on p.sku = i.sku
order by i.number, i.sku;

-- ---------- What was received and shipped, worked out from the orders ----------

create temp table finished on commit drop as
select * from (values
  ('PO-0005', 'BILL-0004', timestamptz '2026-10-27 11:20+08'),
  ('SO-0008', 'INV-0005', timestamptz '2026-11-10 14:35+08'),
  ('PO-0006', 'BILL-0005', timestamptz '2026-11-11 10:25+08'),
  ('PO-0007', 'BILL-0006', timestamptz '2026-11-24 13:45+08'),
  ('SO-0009', 'INV-0006', timestamptz '2026-12-02 15:10+08'),
  ('PO-0008', 'BILL-0007', timestamptz '2026-12-10 09:40+08'),
  ('SO-0010', 'INV-0007', timestamptz '2026-12-17 14:20+08'),
  ('SO-0011', 'INV-0008', timestamptz '2026-12-18 11:55+08')
) as f (order_number, invoice_number, at);

insert into public.stock_movements (product_id, type, change, sales_order_id, purchase_order_id, reason, created_at)
select product_id, type, change, sales_order_id, purchase_order_id, reason, at from (
  select i.product_id, 'Received' as type, i.quantity as change, null::bigint as sales_order_id, o.id as purchase_order_id, null as reason, f.at
  from finished f join public.purchase_orders o on o.number = f.order_number join public.purchase_order_items i on i.purchase_order_id = o.id
  union all
  select i.product_id, 'Sold', -i.quantity, o.id, null, null, f.at
  from finished f join public.sales_orders o on o.number = f.order_number join public.sales_order_items i on i.sales_order_id = o.id
  union all
  select id, 'Adjusted', -1, null, null, 'Cracked in storage', timestamptz '2026-12-22 10:05+08' from public.products where sku = 'HOM-03'
) as m
order by at, product_id;

-- ---------- Invoices, bills and payments ----------

insert into public.invoices (number, kind, sales_order_id, purchase_order_id, party_name, issued_on, due_on, total, created_at)
select f.invoice_number, case when so.id is null then 'supplier' else 'customer' end, so.id, po.id, o.party,
  (f.at at time zone interval '08:00')::date,
  (f.at at time zone interval '08:00')::date + case when so.id is null then t.supplier_terms_days else t.customer_terms_days end,
  coalesce(
    (select sum(quantity * price) from public.sales_order_items where sales_order_id = so.id),
    (select sum(quantity * cost) from public.purchase_order_items where purchase_order_id = po.id)
  ), f.at
from finished f
join new_orders o on o.number = f.order_number
cross join public.settings t
left join public.sales_orders so on so.number = f.order_number
left join public.purchase_orders po on po.number = f.order_number
order by f.at;

create temp table paid on commit drop as
select * from (values
  ('INV-0005', timestamptz '2026-11-20 15:25+08', 567.00, 'Card'),
  ('BILL-0004', timestamptz '2026-11-23 10:15+08', 656.40, 'Bank transfer'),
  ('BILL-0005', timestamptz '2026-12-09 11:35+08', 600.00, 'Bank transfer'),
  ('INV-0006', timestamptz '2026-12-14 16:05+08', 250.00, 'Cash'),
  ('BILL-0006', timestamptz '2026-12-22 14:50+08', 773.00, 'Bank transfer'),
  ('INV-0008', timestamptz '2026-12-28 10:30+08', 531.00, 'Card')
) as p (number, at, amount, method);

insert into public.payments (invoice_id, paid_on, amount, method, created_at)
select i.id, (p.at at time zone interval '08:00')::date, p.amount, p.method, p.at
from paid p join public.invoices i on i.number = p.number
order by p.at;

-- ---------- Alerts and the next numbers ----------

insert into public.stock_alerts (product_id, level, created_at)
select p.id, case when m.stock <= 0 then 'out' else 'low' end, m.last_change
from added a
join public.products p on p.sku = a.sku
join (select product_id, sum(change) as stock, max(created_at) as last_change from public.stock_movements group by product_id) m on m.product_id = p.id
where m.stock <= p.reorder_at;

update public.counters set last_number = case name
  when 'sales_order' then 16 when 'purchase_order' then 10 when 'invoice' then 8 when 'bill' then 7
end
where name <> 'export';

-- ---------- The log, written from the records above ----------

insert into public.activity_log (person, area, action, record, detail, products, created_at)
select 'Sample data', area, action, record, detail, products, at from (
  select 'Products' as area, 'added' as action, p.name as record, 'Price: ' || to_char(p.price, 'FM$999,990.00') as detail,
    jsonb_build_array(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'what', 'Added', 'newPrice', p.price, 'newCost', p.cost)) as products,
    p.created_at as at
  from added a join public.products p on p.sku = a.sku
  union all
  select 'Products', 'corrected stock of', p.name,
    'In stock: ' || s.stock - m.change || ' → ' || s.stock || ' (' || m.reason || ')',
    jsonb_build_array(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'what', 'Stock corrected', 'quantity', m.change, 'note', m.reason)),
    m.created_at
  from public.stock_movements m join public.products p on p.id = m.product_id
  cross join lateral (select sum(change) as stock from public.stock_movements where product_id = p.id and created_at <= m.created_at) s
  where m.reason = 'Cracked in storage'
  union all
  select case when o.number like 'SO-%' then 'Sales' else 'Buying' end, 'created', o.number || ', ' || o.party,
    'Order total: ' || to_char(coalesce(
      (select sum(i.quantity * i.price) from public.sales_order_items i join public.sales_orders so on so.id = i.sales_order_id where so.number = o.number),
      (select sum(i.quantity * i.cost) from public.purchase_order_items i join public.purchase_orders po on po.id = i.purchase_order_id where po.number = o.number)
    ), 'FM$999,990.00'), null, o.at
  from new_orders o
  union all
  select case when o.number like 'SO-%' then 'Sales' else 'Buying' end, u.action, o.number || ', ' || o.party, 'Status: ' || u.change, null, u.at
  from (values
    ('PO-0009', 'cancelled', 'Ordered → Cancelled', timestamptz '2026-12-18 09:20+08'),
    ('SO-0012', 'cancelled', 'New → Cancelled', timestamptz '2026-12-22 11:15+08'),
    ('SO-0013', 'updated', 'New → Packing', timestamptz '2026-12-28 09:10+08'),
    ('SO-0013', 'updated', 'Packing → Ready to ship', timestamptz '2026-12-29 13:05+08'),
    ('SO-0014', 'updated', 'New → Packing', timestamptz '2026-12-30 10:20+08')
  ) as u (number, action, change, at)
  join new_orders o on o.number = u.number
  union all
  select case i.kind when 'customer' then 'Sales' else 'Buying' end, case i.kind when 'customer' then 'shipped' else 'received' end,
    f.order_number || ', ' || i.party_name,
    case i.kind when 'customer' then 'Invoice ' else 'Bill ' end || i.number || ' created for ' || to_char(i.total, 'FM$999,990.00'),
    (select jsonb_agg(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'what', m.type, 'quantity', m.change, 'note', f.order_number) order by m.id)
     from public.stock_movements m join public.products p on p.id = m.product_id
     where m.sales_order_id = i.sales_order_id or m.purchase_order_id = i.purchase_order_id),
    f.at
  from finished f join public.invoices i on i.number = f.invoice_number
  union all
  select 'Payments', case i.kind when 'customer' then 'recorded a payment from' else 'recorded a payment to' end, i.party_name || ', ' || i.number,
    'Paid ' || to_char(p.amount, 'FM$999,990.00') || ', ' || to_char(i.total - p.amount, 'FM$999,990.00') || ' left', null, p.at
  from paid p join public.invoices i on i.number = p.number
) as entries
order by at;

-- ---------- From here on, every new row needs a person again ----------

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
