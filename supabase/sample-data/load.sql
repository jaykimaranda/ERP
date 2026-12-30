-- SAMPLE DATA ONLY. Every name and number here is made up.
-- Not a migration: run it by hand, once, on a database without ERP records.
-- Take it out again with clear.sql before real use.
--
-- Sample rows have no person: created_by (user_id in the log) is empty. That
-- keeps "users" empty for the setup screen, and is how clear.sql finds them.
-- Rows added after this must still have a person. A trigger checks that until
-- clear.sql puts the original rule back.

begin;

do $$
begin
  if exists (select from public.products) or exists (select from public.customers) or exists (select from public.suppliers)
    or exists (select from public.activity_log where area <> 'Users') or exists (select from public.counters where last_number > 0) then
    raise exception 'There are already records here, so the sample data was not added.';
  end if;
end $$;

alter table public.products alter column created_by drop not null;
alter table public.customers alter column created_by drop not null;
alter table public.suppliers alter column created_by drop not null;
alter table public.sales_orders alter column created_by drop not null;
alter table public.purchase_orders alter column created_by drop not null;
alter table public.stock_movements alter column created_by drop not null;
alter table public.invoices alter column created_by drop not null;
alter table public.payments alter column created_by drop not null;
alter table public.activity_log alter column user_id drop not null;

-- ---------- Products, customers and suppliers ----------

insert into public.products (sku, name, category, unit, cost, price, reorder_at, created_at)
select *, timestamptz '2026-10-01 09:00+08' + row_number() over () * interval '4 minutes'
from (values
  ('BAG-03', 'Canvas tote bag', 'Bags', 'each', 8, 18, 20),
  ('MUG-05', 'Ceramic mug', 'Kitchen', 'each', 5, 12.75, 24),
  ('LMP-02', 'Desk lamp', 'Lighting', 'each', 22, 38, 10),
  ('ORG-09', 'Drawer organizer', 'Office', 'each', 11.40, 24, 20),
  ('CHR-01', 'Folding chair', 'Furniture', 'each', 27, 45, 12),
  ('PEN-07', 'Gel pens', 'Office', 'pack', 7, 14.25, 60),
  ('NTB-11', 'Notebook, A5', 'Office', 'each', 2.85, 6, 50),
  ('BTL-04', 'Water bottle', 'Kitchen', 'each', 9, 19.95, 30)
) as p;

insert into public.customers (name, created_at) values
  ('Riverside Gym', '2026-10-15 10:00+08'),
  ('Northside School', '2026-11-10 10:00+08'),
  ('Harbor Books', '2026-12-01 10:00+08'),
  ('Maple Street Cafe', '2026-12-16 10:00+08');

insert into public.suppliers (name, created_at) values
  ('Paper & Co. Supply', '2026-10-05 10:00+08'),
  ('Cotton Road Textiles', '2026-11-25 10:00+08'),
  ('Brightline Lighting', '2026-12-08 10:00+08');

-- ---------- Orders ----------

insert into public.purchase_orders (number, supplier_id, ordered_on, expected_on, status, created_at)
select o.number, s.id, o.ordered_on::date, o.expected_on::date, o.status, (o.ordered_on || ' 10:00+08')::timestamptz
from (values
  ('PO-0001', 'Paper & Co. Supply', '2026-10-05', '2026-10-12', 'Received'),
  ('PO-0002', 'Cotton Road Textiles', '2026-11-25', '2026-12-02', 'Received'),
  ('PO-0003', 'Brightline Lighting', '2026-12-08', '2026-12-15', 'Received'),
  ('PO-0004', 'Brightline Lighting', '2026-12-28', '2027-01-05', 'Ordered')
) as o (number, supplier, ordered_on, expected_on, status)
join public.suppliers s on s.name = o.supplier
order by o.number;

insert into public.purchase_order_items (purchase_order_id, product_id, quantity, cost)
select o.id, p.id, i.quantity, i.cost
from (values
  ('PO-0001', 'PEN-07', 50, 7), ('PO-0001', 'ORG-09', 20, 11.40),
  ('PO-0002', 'BAG-03', 20, 8),
  ('PO-0003', 'LMP-02', 10, 22),
  ('PO-0004', 'LMP-02', 40, 22)
) as i (number, sku, quantity, cost)
join public.purchase_orders o on o.number = i.number
join public.products p on p.sku = i.sku
order by i.number;

insert into public.sales_orders (number, customer_id, ordered_on, ship_by, status, created_at)
select o.number, c.id, o.ordered_on::date, o.ship_by::date, o.status, (o.ordered_on || ' 10:00+08')::timestamptz
from (values
  ('SO-0001', 'Riverside Gym', '2026-10-15', '2026-10-20', 'Shipped'),
  ('SO-0002', 'Northside School', '2026-11-10', '2026-11-17', 'Shipped'),
  ('SO-0003', 'Harbor Books', '2026-12-01', '2026-12-08', 'Shipped'),
  ('SO-0004', 'Maple Street Cafe', '2026-12-16', '2026-12-22', 'Shipped'),
  ('SO-0005', 'Riverside Gym', '2026-12-26', '2026-12-30', 'Ready to ship'),
  ('SO-0006', 'Northside School', '2026-12-28', '2027-01-04', 'Packing'),
  ('SO-0007', 'Harbor Books', '2026-12-29', '2027-01-06', 'New')
) as o (number, customer, ordered_on, ship_by, status)
join public.customers c on c.name = o.customer
order by o.number;

insert into public.sales_order_items (sales_order_id, product_id, quantity, price)
select o.id, p.id, i.quantity, i.price
from (values
  ('SO-0001', 'BTL-04', 30, 19.95),
  ('SO-0002', 'CHR-01', 20, 45), ('SO-0002', 'PEN-07', 40, 14.25),
  ('SO-0003', 'BAG-03', 35, 18), ('SO-0003', 'NTB-11', 20, 6),
  ('SO-0004', 'MUG-05', 36, 12.75), ('SO-0004', 'LMP-02', 22, 38),
  ('SO-0005', 'BTL-04', 24, 19.95),
  ('SO-0006', 'PEN-07', 30, 14.25), ('SO-0006', 'ORG-09', 10, 24),
  ('SO-0007', 'BAG-03', 12, 18), ('SO-0007', 'NTB-11', 15, 6)
) as i (number, sku, quantity, price)
join public.sales_orders o on o.number = i.number
join public.products p on p.sku = i.sku
order by i.number;

-- ---------- What was received and shipped, worked out from the orders ----------

create temp table finished on commit drop as
select * from (values
  ('PO-0001', 'BILL-0001', timestamptz '2026-10-12 11:00+08'),
  ('SO-0001', 'INV-0001', timestamptz '2026-10-19 14:00+08'),
  ('SO-0002', 'INV-0002', timestamptz '2026-11-16 14:00+08'),
  ('PO-0002', 'BILL-0002', timestamptz '2026-12-02 11:00+08'),
  ('SO-0003', 'INV-0003', timestamptz '2026-12-07 14:00+08'),
  ('PO-0003', 'BILL-0003', timestamptz '2026-12-15 11:00+08'),
  ('SO-0004', 'INV-0004', timestamptz '2026-12-21 14:00+08')
) as f (order_number, invoice_number, at);

insert into public.stock_movements (product_id, type, change, sales_order_id, purchase_order_id, reason, created_at)
select product_id, type, change, sales_order_id, purchase_order_id, reason, at from (
  select p.id as product_id, 'Adjusted' as type, c.quantity as change, null::bigint as sales_order_id,
    null::bigint as purchase_order_id, 'Opening count' as reason, timestamptz '2026-10-01 10:00+08' as at
  from (values ('BAG-03', 30), ('MUG-05', 40), ('LMP-02', 12), ('ORG-09', 40), ('CHR-01', 60), ('PEN-07', 90), ('NTB-11', 80), ('BTL-04', 120)) as c (sku, quantity)
  join public.products p on p.sku = c.sku
  union all
  select i.product_id, 'Received', i.quantity, null, o.id, null, f.at
  from finished f join public.purchase_orders o on o.number = f.order_number join public.purchase_order_items i on i.purchase_order_id = o.id
  union all
  select i.product_id, 'Sold', -i.quantity, o.id, null, null, f.at
  from finished f join public.sales_orders o on o.number = f.order_number join public.sales_order_items i on i.sales_order_id = o.id
  union all
  select id, 'Adjusted', -2, null, null, 'Broken in storage', timestamptz '2026-12-29 14:18+08' from public.products where sku = 'MUG-05'
) as m
order by at, product_id;

-- ---------- Invoices, bills and payments ----------

insert into public.invoices (number, kind, sales_order_id, purchase_order_id, party_name, issued_on, due_on, total, created_at)
select f.invoice_number, case when so.id is null then 'supplier' else 'customer' end, so.id, po.id, coalesce(c.name, s.name),
  (f.at at time zone interval '08:00')::date,
  (f.at at time zone interval '08:00')::date + case when so.id is null then t.supplier_terms_days else t.customer_terms_days end,
  coalesce(
    (select sum(quantity * price) from public.sales_order_items where sales_order_id = so.id),
    (select sum(quantity * cost) from public.purchase_order_items where purchase_order_id = po.id)
  ), f.at
from finished f
cross join public.settings t
left join public.sales_orders so on so.number = f.order_number
left join public.customers c on c.id = so.customer_id
left join public.purchase_orders po on po.number = f.order_number
left join public.suppliers s on s.id = po.supplier_id
order by f.at;

insert into public.payments (invoice_id, paid_on, amount, method, created_at)
select i.id, p.paid_on::date, p.amount, p.method, (p.paid_on || ' 15:00+08')::timestamptz
from (values
  ('INV-0001', '2026-10-30', 598.50, 'Card'),
  ('BILL-0001', '2026-11-09', 578.00, 'Bank transfer'),
  ('INV-0002', '2026-11-27', 1000.00, 'Bank transfer'),
  ('INV-0003', '2026-12-19', 750.00, 'Bank transfer')
) as p (number, paid_on, amount, method)
join public.invoices i on i.number = p.number
order by p.paid_on;

-- ---------- Alerts and the next numbers ----------

insert into public.stock_alerts (product_id, level, created_at)
select p.id, case when m.stock <= 0 then 'out' else 'low' end, m.last_change
from public.products p
join (select product_id, sum(change) as stock, max(created_at) as last_change from public.stock_movements group by product_id) m on m.product_id = p.id
where m.stock <= p.reorder_at;

update public.counters set last_number = case name
  when 'sales_order' then (select count(*) from public.sales_orders)
  when 'purchase_order' then (select count(*) from public.purchase_orders)
  when 'invoice' then (select count(*) from public.invoices where kind = 'customer')
  when 'bill' then (select count(*) from public.invoices where kind = 'supplier')
end
where name <> 'export';

-- ---------- The log, written from the records above ----------

insert into public.activity_log (person, area, action, record, detail, products, created_at)
select 'Sample data', area, action, record, detail, products, at from (
  select 'Products' as area, 'added' as action, name as record, 'Price: ' || to_char(price, 'FM$999,990.00') as detail,
    jsonb_build_array(jsonb_build_object('sku', sku, 'name', name, 'category', category, 'unit', unit, 'what', 'Added', 'newPrice', price, 'newCost', cost)) as products,
    created_at as at
  from public.products
  union all
  select 'Products', 'counted stock of', count(*) || ' products', 'Opening count',
    jsonb_agg(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'what', 'Stock corrected', 'quantity', m.change, 'note', m.reason) order by p.sku),
    m.created_at
  from public.stock_movements m join public.products p on p.id = m.product_id where m.reason = 'Opening count' group by m.created_at
  union all
  select 'Products', 'corrected stock of', p.name,
    'In stock: ' || s.stock - m.change || ' → ' || s.stock || ' (' || m.reason || ')',
    jsonb_build_array(jsonb_build_object('sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'what', 'Stock corrected', 'quantity', m.change, 'note', m.reason)),
    m.created_at
  from public.stock_movements m join public.products p on p.id = m.product_id
  cross join lateral (select sum(change) as stock from public.stock_movements where product_id = p.id and created_at <= m.created_at) s
  where m.reason = 'Broken in storage'
  union all
  select 'Sales', 'created', o.number || ', ' || c.name,
    'Order total: ' || to_char((select sum(quantity * price) from public.sales_order_items where sales_order_id = o.id), 'FM$999,990.00'), null, o.created_at
  from public.sales_orders o join public.customers c on c.id = o.customer_id
  union all
  select 'Buying', 'created', o.number || ', ' || s.name,
    'Order total: ' || to_char((select sum(quantity * cost) from public.purchase_order_items where purchase_order_id = o.id), 'FM$999,990.00'), null, o.created_at
  from public.purchase_orders o join public.suppliers s on s.id = o.supplier_id
  union all
  select 'Sales', 'updated', o.number || ', ' || c.name, 'Status: ' || u.change, null, u.at
  from (values
    ('SO-0005', 'New → Packing', timestamptz '2026-12-27 09:30+08'),
    ('SO-0005', 'Packing → Ready to ship', timestamptz '2026-12-29 14:41+08'),
    ('SO-0006', 'New → Packing', timestamptz '2026-12-29 11:30+08')
  ) as u (number, change, at)
  join public.sales_orders o on o.number = u.number join public.customers c on c.id = o.customer_id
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
    'Paid ' || to_char(p.amount, 'FM$999,990.00') || ', ' || to_char(i.total - p.amount, 'FM$999,990.00') || ' left', null, p.created_at
  from public.payments p join public.invoices i on i.id = p.invoice_id
) as entries
order by at;

-- ---------- From here on, every new row needs a person again ----------

create function public.need_person() returns trigger
language plpgsql set search_path = '' as $$
begin
  if to_jsonb(new) ->> tg_argv[0] is null and (tg_op = 'INSERT' or to_jsonb(old) ->> tg_argv[0] is not null) then
    raise exception 'A new row in % needs a person.', tg_table_name;
  end if;
  return new;
end $$;
revoke execute on function public.need_person() from public, anon, authenticated;

create trigger need_person before insert or update on public.products for each row execute function public.need_person('created_by');
create trigger need_person before insert or update on public.customers for each row execute function public.need_person('created_by');
create trigger need_person before insert or update on public.suppliers for each row execute function public.need_person('created_by');
create trigger need_person before insert or update on public.sales_orders for each row execute function public.need_person('created_by');
create trigger need_person before insert or update on public.purchase_orders for each row execute function public.need_person('created_by');
create trigger need_person before insert on public.stock_movements for each row execute function public.need_person('created_by');
create trigger need_person before insert on public.invoices for each row execute function public.need_person('created_by');
create trigger need_person before insert on public.payments for each row execute function public.need_person('created_by');
create trigger need_person before insert on public.activity_log for each row execute function public.need_person('user_id');

commit;
