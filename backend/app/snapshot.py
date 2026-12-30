"""Everything the screens show, read in one go, so the numbers always agree with each other."""

from fastapi import Response

from app.activity import Db
from app.dependencies import Account

# The database writes the JSON itself. Sample rows have no person.
QUERY = """
with s as (select timezone as tz, (now() at time zone timezone)::date as today from public.settings)
select json_build_object(
  'today', s.today,
  'account', json_build_object('name', %(name)s::text, 'role', %(role)s::text),
  -- Made-up rows are the only ones without a person.
  'samples', exists (select from public.products where created_by is null),
  'lastExport', (select last_number from public.counters where name = 'export'),
  'products', (select coalesce(json_agg(json_build_object(
      'id', p.id, 'sku', p.sku, 'name', p.name, 'category', p.category, 'unit', p.unit, 'cost', p.cost, 'price', p.price,
      'reorderAt', p.reorder_at, 'active', not p.archived) order by p.id), '[]') from public.products p),
  'movements', (select coalesce(json_agg(json_build_object(
      'id', m.id::text, 'sku', p.sku, 'type', m.type, 'change', m.change, 'note', coalesce(so.number, po.number, m.reason),
      'person', coalesce(u.name, 'Sample data'), 'date', (m.created_at at time zone s.tz)::date) order by m.created_at, m.id), '[]')
    from public.stock_movements m join public.products p on p.id = m.product_id
    left join public.sales_orders so on so.id = m.sales_order_id left join public.purchase_orders po on po.id = m.purchase_order_id
    left join public.users u on u.id = m.created_by),
  'salesOrders', (select coalesce(json_agg(json_build_object(
      'number', o.number, 'customer', c.name, 'ordered', o.ordered_on, 'shipBy', o.ship_by, 'status', o.status,
      'lines', (select coalesce(json_agg(json_build_object('sku', p.sku, 'quantity', i.quantity, 'price', i.price) order by i.id), '[]')
        from public.sales_order_items i join public.products p on p.id = i.product_id where i.sales_order_id = o.id)) order by o.id desc), '[]')
    from public.sales_orders o join public.customers c on c.id = o.customer_id),
  'purchaseOrders', (select coalesce(json_agg(json_build_object(
      'number', o.number, 'supplier', c.name, 'ordered', o.ordered_on, 'expected', o.expected_on, 'status', o.status,
      'lines', (select coalesce(json_agg(json_build_object('sku', p.sku, 'quantity', i.quantity, 'price', i.cost) order by i.id), '[]')
        from public.purchase_order_items i join public.products p on p.id = i.product_id where i.purchase_order_id = o.id)) order by o.id desc), '[]')
    from public.purchase_orders o join public.suppliers c on c.id = o.supplier_id),
  'invoices', (select coalesce(json_agg(json_build_object(
      'number', n.number, 'kind', n.kind, 'party', n.party_name, 'order', coalesce(so.number, po.number), 'issued', n.issued_on,
      'due', n.due_on, 'total', n.total,
      'payments', (select coalesce(json_agg(json_build_object('date', y.paid_on, 'amount', y.amount, 'method', y.method) order by y.id), '[]')
        from public.payments y where y.invoice_id = n.id)) order by n.id desc), '[]')
    from public.invoices n left join public.sales_orders so on so.id = n.sales_order_id
    left join public.purchase_orders po on po.id = n.purchase_order_id),
  'alerts', (select coalesce(json_agg(json_build_object(
      'sku', p.sku, 'level', a.level, 'read', %(id)s::uuid = any(a.read_by), 'date', (a.created_at at time zone s.tz)::date,
      'time', to_char(a.created_at at time zone s.tz, 'FMHH12:MI AM')) order by a.created_at desc, a.product_id), '[]')
    from public.stock_alerts a join public.products p on p.id = a.product_id),
  -- For admins only, so nobody else is even sent it.
  'activity', (select coalesce(json_agg(json_strip_nulls(json_build_object(
      'id', l.id::text, 'person', l.person, 'area', l.area, 'action', l.action, 'record', l.record, 'detail', l.detail, 'products', l.products,
      'date', (l.created_at at time zone s.tz)::date, 'time', to_char(l.created_at at time zone s.tz, 'FMHH12:MI AM')))
      order by l.created_at desc, l.id desc), '[]')
    from public.activity_log l where %(role)s::text = 'admin')
)::text as erp from s
"""


def snapshot(db: Db, account: Account) -> Response:
    row = db.execute(QUERY, {"id": account.id, "name": account.name, "role": account.role}).fetchone()
    return Response(row["erp"], media_type="application/json")
