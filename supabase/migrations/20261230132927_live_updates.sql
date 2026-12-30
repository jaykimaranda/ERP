-- Which day is "today" for the business. Set it to your own, such as Asia/Singapore.
alter table public.settings
  add column timezone text not null default 'UTC'
  check (pg_catalog.timezone(timezone, timestamptz '2000-01-01') is not null);

-- Tells the backend that something changed, whoever changed it, so open screens
-- can ask for the records again. The signal is empty: it holds no data.
create function public.tell_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_notify('erp_changes', '');
  return null;
end $$;
revoke execute on function public.tell_change() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'users', 'counters', 'products', 'stock_alerts', 'customers', 'suppliers', 'sales_orders', 'sales_order_items',
    'purchase_orders', 'purchase_order_items', 'stock_movements', 'invoices', 'payments', 'activity_log'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete or truncate on public.%I for each statement execute function public.tell_change()',
      t || '_tell_change', t
    );
  end loop;
end $$;

-- ---------- More rules the database keeps itself ----------

-- A finished order stays finished, so it can't be shipped or received twice.
create function public.keep_closed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('Shipped', 'Received', 'Cancelled') and new.status is distinct from old.status then
    raise exception 'Order % is already %.', old.number, old.status;
  end if;
  return new;
end $$;
create trigger sales_orders_keep_closed before update on public.sales_orders
  for each row execute function public.keep_closed();
create trigger purchase_orders_keep_closed before update on public.purchase_orders
  for each row execute function public.keep_closed();

-- The lines of an order can't change once its stock moved or its invoice was made.
create function public.keep_lines() returns trigger
language plpgsql set search_path = '' as $$
declare
  link text := tg_argv[0];
  orders bigint[];
  used boolean;
begin
  orders := array[(to_jsonb(old) ->> link)::bigint, (to_jsonb(new) ->> link)::bigint];
  execute format(
    'select exists (select from public.invoices where %1$I = any($1)) or exists (select from public.stock_movements where %1$I = any($1))', link
  ) into used using orders;
  if used then
    raise exception 'This order is finished, so its lines can''t change.';
  end if;
  return coalesce(new, old);
end $$;
create trigger sales_order_items_keep_lines before insert or update or delete on public.sales_order_items
  for each row execute function public.keep_lines('sales_order_id');
create trigger purchase_order_items_keep_lines before insert or update or delete on public.purchase_order_items
  for each row execute function public.keep_lines('purchase_order_id');

-- When the connection drops, nobody knows if a change was saved. Sending the same
-- change again carries the same key, so it is never saved twice.
create table public.saved_changes (
  key uuid primary key,
  created_at timestamptz not null default now()
);
alter table public.saved_changes enable row level security;
revoke all on public.saved_changes from anon, authenticated;

revoke execute on function public.keep_closed(), public.keep_lines() from public, anon, authenticated;
