import { DetailSection } from "@/components/erp/detail-sheet";
import { orderTotal, productName } from "@/lib/erp";
import { formatCount, formatMoney } from "@/lib/format";
import type { ErpData, Line } from "@/lib/types";

export function OrderLines({ data, lines }: { data: ErpData; lines: Line[] }) {
  return (
    <DetailSection title="Products">
      <ul className="divide-y">
        {lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-4 py-2.5">
            <div>
              <p className="font-medium">{productName(data, l.sku)}</p>
              <p className="text-[13px] text-muted-foreground">{formatCount(l.quantity)} at {formatMoney(l.price)}</p>
            </div>
            <p className="tabular-nums">{formatMoney(orderTotal([l]))}</p>
          </li>
        ))}
      </ul>
      <p className="flex justify-between border-t pt-2.5 font-semibold">
        <span>Total</span>
        <span className="tabular-nums">{formatMoney(orderTotal(lines))}</span>
      </p>
    </DetailSection>
  );
}
