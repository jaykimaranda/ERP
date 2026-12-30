-- The ERP database. Every change comes from the backend (FastAPI), so the
-- public key can't read or change anything here. The rules below are the last
-- safety net: they hold even if the backend has a mistake.

-- ---------- Nothing is open to the public key ----------

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ---------- Settings and people ----------

-- One row. Change the currency here, not in the code.
create table public.settings (
  id boolean primary key default true check (id),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  customer_terms_days integer not null default 14 check (customer_terms_days >= 0),
  supplier_terms_days integer not null default 30 check (supplier_terms_days >= 0)
);
insert into public.settings default values;

-- Emails and passwords stay in Supabase login (auth.users).
-- A login without a row here has no access to the ERP.
create table public.users (
  id uuid primary key references auth.users (id) on delete restrict,
  name text not null check (btrim(name) <> ''),
  role text not null default 'staff' check (role in ('admin', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The last number used, shared by everyone, so no number repeats.
create table public.counters (
  name text primary key,
  prefix text not null,
  digits integer not null check (digits > 0),
  last_number integer not null default 0 check (last_number >= 0)
);
insert into public.counters (name, prefix, digits) values
  ('sales_order', 'SO-', 4),
  ('purchase_order', 'PO-', 4),
  ('invoice', 'INV-', 4),
  ('bill', 'BILL-', 4),
  ('export', 'ERP-', 3);

-- ---------- Products and stock ----------

create table public.products (
  id bigint generated always as identity primary key,
  sku text not null check (btrim(sku) <> ''),
  name text not null check (btrim(name) <> ''),
  category text not null default '',
  unit text not null default 'each' check (btrim(unit) <> ''),
  price numeric(12, 2) not null check (price > 0),
  cost numeric(12, 2) not null check (cost > 0),
  reorder_at integer not null default 0 check (reorder_at >= 0),
  archived boolean not null default false,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
-- MUG-05 and mug-05 are the same SKU.
create unique index products_sku_key on public.products (lower(sku));
create index products_created_by_idx on public.products (created_by);

-- One alert at most for each product.
create table public.stock_alerts (
  product_id bigint primary key references public.products (id) on delete cascade,
  level text not null check (level in ('low', 'out')),
  read_by uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------- Selling ----------

create table public.customers (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  phone text,
  email text,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create unique index customers_name_key on public.customers (lower(name));
create index customers_created_by_idx on public.customers (created_by);

create table public.sales_orders (
  id bigint generated always as identity primary key,
  number text not null unique,
  customer_id bigint not null references public.customers (id),
  ordered_on date not null,
  ship_by date not null,
  status text not null default 'New'
    check (status in ('New', 'Packing', 'Ready to ship', 'Shipped', 'Cancelled')),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create index sales_orders_customer_id_idx on public.sales_orders (customer_id);
create index sales_orders_created_by_idx on public.sales_orders (created_by);

-- The price is copied from the product, so old orders keep their old price.
create table public.sales_order_items (
  id bigint generated always as identity primary key,
  sales_order_id bigint not null references public.sales_orders (id),
  product_id bigint not null references public.products (id),
  quantity integer not null check (quantity > 0),
  price numeric(12, 2) not null check (price > 0)
);
create index sales_order_items_sales_order_id_idx on public.sales_order_items (sales_order_id);
create index sales_order_items_product_id_idx on public.sales_order_items (product_id);

-- ---------- Buying ----------

create table public.suppliers (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  phone text,
  email text,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create unique index suppliers_name_key on public.suppliers (lower(name));
create index suppliers_created_by_idx on public.suppliers (created_by);

create table public.purchase_orders (
  id bigint generated always as identity primary key,
  number text not null unique,
  supplier_id bigint not null references public.suppliers (id),
  ordered_on date not null,
  expected_on date not null,
  status text not null default 'Ordered' check (status in ('Ordered', 'Received', 'Cancelled')),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create index purchase_orders_supplier_id_idx on public.purchase_orders (supplier_id);
create index purchase_orders_created_by_idx on public.purchase_orders (created_by);

create table public.purchase_order_items (
  id bigint generated always as identity primary key,
  purchase_order_id bigint not null references public.purchase_orders (id),
  product_id bigint not null references public.products (id),
  quantity integer not null check (quantity > 0),
  cost numeric(12, 2) not null check (cost > 0)
);
create index purchase_order_items_purchase_order_id_idx on public.purchase_order_items (purchase_order_id);
create index purchase_order_items_product_id_idx on public.purchase_order_items (product_id);

-- ---------- Stock movements ----------

-- Stock is never typed over. It is the sum of a product's movements.
create table public.stock_movements (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id),
  type text not null check (type in ('Received', 'Sold', 'Adjusted')),
  change integer not null check (change <> 0),
  sales_order_id bigint references public.sales_orders (id),
  purchase_order_id bigint references public.purchase_orders (id),
  reason text,
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  -- A sale or delivery names its order. A correction needs a reason.
  constraint stock_movements_source check (case type
    when 'Sold' then change < 0 and sales_order_id is not null and purchase_order_id is null
    when 'Received' then change > 0 and purchase_order_id is not null and sales_order_id is null
    else sales_order_id is null and purchase_order_id is null and btrim(coalesce(reason, '')) <> ''
  end)
);
create index stock_movements_product_id_idx on public.stock_movements (product_id);
create index stock_movements_sales_order_id_idx on public.stock_movements (sales_order_id);
create index stock_movements_purchase_order_id_idx on public.stock_movements (purchase_order_id);
create index stock_movements_created_by_idx on public.stock_movements (created_by);

-- ---------- Invoices, bills and payments ----------

-- 'customer' invoices are owed to us. 'supplier' bills are owed by us.
create table public.invoices (
  id bigint generated always as identity primary key,
  number text not null unique,
  kind text not null check (kind in ('customer', 'supplier')),
  sales_order_id bigint unique references public.sales_orders (id),
  purchase_order_id bigint unique references public.purchase_orders (id),
  -- The name as it was when the invoice was made.
  party_name text not null check (btrim(party_name) <> ''),
  issued_on date not null,
  due_on date not null,
  total numeric(14, 2) not null check (total > 0),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now(),
  constraint invoices_order check (case kind
    when 'customer' then sales_order_id is not null and purchase_order_id is null
    else purchase_order_id is not null and sales_order_id is null
  end),
  check (due_on >= issued_on)
);
create index invoices_created_by_idx on public.invoices (created_by);

create table public.payments (
  id bigint generated always as identity primary key,
  invoice_id bigint not null references public.invoices (id),
  paid_on date not null,
  amount numeric(14, 2) not null check (amount > 0),
  method text not null check (method in ('Bank transfer', 'Cash', 'Card')),
  created_by uuid not null references public.users (id),
  created_at timestamptz not null default now()
);
create index payments_invoice_id_idx on public.payments (invoice_id);
create index payments_created_by_idx on public.payments (created_by);

-- ---------- Activity log ----------

-- Keeps names as text, so the log still reads right after a product is deleted.
create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id),
  person text not null,
  area text not null check (area in ('Products', 'Sales', 'Buying', 'Payments', 'Exports')),
  action text not null,
  record text not null,
  detail text not null default '',
  -- What changed on each product, for the products download.
  products jsonb,
  created_at timestamptz not null default now()
);
create index activity_log_created_at_idx on public.activity_log (created_at desc);
create index activity_log_user_id_idx on public.activity_log (user_id);

-- ---------- Rules the database keeps itself ----------

-- History can only be added to.
create function public.block_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Rows in % can only be added, not changed or deleted.', tg_table_name;
end $$;

create trigger stock_movements_add_only before update or delete or truncate on public.stock_movements
  for each statement execute function public.block_change();
create trigger activity_log_add_only before update or delete or truncate on public.activity_log
  for each statement execute function public.block_change();
create trigger invoices_add_only before update or delete or truncate on public.invoices
  for each statement execute function public.block_change();
create trigger payments_add_only before update or delete or truncate on public.payments
  for each statement execute function public.block_change();

-- Stock can't go below 0. Locking the product makes two sellers take turns.
create function public.check_stock() returns trigger
language plpgsql set search_path = '' as $$
declare
  in_stock bigint;
begin
  perform 1 from public.products where id = new.product_id for update;
  select coalesce(sum(change), 0) into in_stock from public.stock_movements where product_id = new.product_id;
  if in_stock + new.change < 0 then
    raise exception 'Not enough stock: % left.', in_stock;
  end if;
  return new;
end $$;

create trigger stock_movements_check_stock before insert on public.stock_movements
  for each row execute function public.check_stock();

-- Nobody can pay more than what is left on an invoice.
create function public.check_payment() returns trigger
language plpgsql set search_path = '' as $$
declare
  left_to_pay numeric;
begin
  select total into left_to_pay from public.invoices where id = new.invoice_id for update;
  select left_to_pay - coalesce(sum(amount), 0) into left_to_pay from public.payments where invoice_id = new.invoice_id;
  if new.amount > left_to_pay then
    raise exception 'Only % is left to pay.', left_to_pay;
  end if;
  return new;
end $$;

create trigger payments_check_payment before insert on public.payments
  for each row execute function public.check_payment();

-- Gives the next number, such as SO-0001. Two people never get the same one.
create function public.next_number(counter text) returns text
language plpgsql set search_path = '' as $$
declare
  c public.counters;
begin
  update public.counters set last_number = last_number + 1 where name = counter returning * into c;
  if not found then
    raise exception 'There is no counter called %.', counter;
  end if;
  return c.prefix || lpad(c.last_number::text, greatest(c.digits, length(c.last_number::text)), '0');
end $$;

-- ---------- Row security: on everywhere, with nobody let in ----------

alter table public.settings enable row level security;
alter table public.users enable row level security;
alter table public.counters enable row level security;
alter table public.products enable row level security;
alter table public.stock_alerts enable row level security;
alter table public.customers enable row level security;
alter table public.sales_orders enable row level security;
alter table public.sales_order_items enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.activity_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public.block_change(), public.check_stock(), public.check_payment(), public.next_number(text)
  from public, anon, authenticated;
