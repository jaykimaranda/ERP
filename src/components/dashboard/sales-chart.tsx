"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatLongMonth, formatMoney, formatMonth } from "@/lib/format";

const config = { sales: { label: "Sales", color: "var(--chart-1)" } } satisfies ChartConfig;

/** Round gridline values, such as 0, 10,000, 20,000. */
function roundTicks(max: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  const step = [0.2, 0.5, 1, 2].map((n) => n * power).find((n) => max / n <= 5) ?? power * 2;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

export function SalesChart({ data }: { data: { month: string; sales: number }[] }) {
  const ticks = roundTicks(Math.max(...data.map((row) => row.sales)));

  return (
    <>
      <ChartContainer config={config} className="aspect-auto h-60 w-full" aria-hidden>
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickFormatter={formatMonth} tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            width={40}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]]}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => (value === 0 ? "$0" : `$${value / 1000}K`)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideIndicator
                labelFormatter={(_, payload) => formatLongMonth(payload[0].payload.month)}
                formatter={(value) => <span className="font-medium">{formatMoney(Number(value))}</span>}
              />
            }
          />
          <Bar dataKey="sales" fill="var(--color-sales)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive="auto" animationDuration={400} animationEasing="ease-out" />
        </BarChart>
      </ChartContainer>
      <table className="sr-only">
        <caption>Sales by month</caption>
        <tbody>
          {data.map((row) => (
            <tr key={row.month}>
              <th scope="row">{formatLongMonth(row.month)}</th>
              <td>{formatMoney(row.sales)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
