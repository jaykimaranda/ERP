-- Takes the sample data (load.sql, load-more.sql and load-orders.sql) out again and puts the original rules back.
-- Users and settings always stay.
--
-- everything = false: removes only the sample rows. If someone used them, such
--   as shipping a sample order, it stops and changes nothing.
-- everything = true: removes ALL orders, products, stock, invoices, payments and
--   the log, sample or not. For a fresh start after trying things out.
--   THIS CAN'T BE UNDONE. Never use it once there are real records.
--
-- It is one step: it either finishes or changes nothing. The add-only tables are
-- locked while their rule is off, so nobody else can change history meanwhile.

do $$
declare
  everything boolean := false;
begin
  if to_regprocedure('public.need_person()') is null then
    raise exception 'The sample data is not here, so nothing was changed.';
  end if;

  lock table public.products, public.customers, public.suppliers, public.sales_orders, public.sales_order_items,
    public.purchase_orders, public.purchase_order_items, public.stock_movements, public.stock_alerts,
    public.invoices, public.payments, public.activity_log, public.counters in access exclusive mode;

  alter table public.stock_movements disable trigger stock_movements_add_only;
  alter table public.invoices disable trigger invoices_add_only;
  alter table public.payments disable trigger payments_add_only;
  alter table public.activity_log disable trigger activity_log_add_only;

  begin
    delete from public.payments where everything or created_by is null;
    delete from public.invoices where everything or created_by is null;
    delete from public.stock_movements where everything or created_by is null;
    delete from public.sales_order_items where everything or sales_order_id in (select id from public.sales_orders where created_by is null);
    delete from public.purchase_order_items where everything or purchase_order_id in (select id from public.purchase_orders where created_by is null);
    delete from public.sales_orders where everything or created_by is null;
    delete from public.purchase_orders where everything or created_by is null;
    delete from public.products where everything or created_by is null; -- Takes its stock alert with it.
    delete from public.customers where everything or created_by is null;
    delete from public.suppliers where everything or created_by is null;
    delete from public.activity_log where user_id is null or (everything and area <> 'Users');
  -- Either a link that is still used, or keep_lines() guarding a finished order.
  exception when foreign_key_violation or raise_exception then
    raise exception 'Someone has used the sample data, so nothing was changed. (%)', sqlerrm;
  end;

  -- The next number follows the highest one that is left.
  update public.counters c set last_number = coalesce((
    select max(substr(n.number, length(c.prefix) + 1)::integer)
    from (select number from public.sales_orders union all select number from public.purchase_orders union all select number from public.invoices) n
    where starts_with(n.number, c.prefix)
  ), 0)
  where c.name <> 'export' or everything;

  alter table public.stock_movements enable trigger stock_movements_add_only;
  alter table public.invoices enable trigger invoices_add_only;
  alter table public.payments enable trigger payments_add_only;
  alter table public.activity_log enable trigger activity_log_add_only;

  drop function public.need_person() cascade; -- And its triggers.

  alter table public.products alter column created_by set not null;
  alter table public.customers alter column created_by set not null;
  alter table public.suppliers alter column created_by set not null;
  alter table public.sales_orders alter column created_by set not null;
  alter table public.purchase_orders alter column created_by set not null;
  alter table public.stock_movements alter column created_by set not null;
  alter table public.invoices alter column created_by set not null;
  alter table public.payments alter column created_by set not null;
  alter table public.activity_log alter column user_id set not null;
end $$;
