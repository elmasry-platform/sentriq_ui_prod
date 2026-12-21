"use client"

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * The overview line chart, kept in its own module so recharts is fetched only when a chart is actually rendered.
 * Site completion bars are pure HTML/CSS on the page, so only the LineChart primitives stay here.
 */
export function RaisedVsClosedChart({ data }: { data: Array<{ weekStart: string; raised: number; closed: number }> }) {
  const t = useJourneyT()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -24 }}>
        <CartesianGrid stroke="#E5E0D5" strokeDasharray="2 3" vertical={false} />
        <XAxis
          dataKey="weekStart"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 10, fill: "#7A756A" }}
          tickFormatter={(value: string) => value.slice(5)}
        />
        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: "#7A756A" }} allowDecimals={false} />
        <Tooltip />
        <Line
          type="linear"
          dataKey="raised"
          name={t("Raised")}
          stroke="#D9461F"
          strokeWidth={1.8}
          dot={{ r: 3, fill: "#D9461F", stroke: "#FAF8F4", strokeWidth: 1.2 }}
        />
        <Line
          type="linear"
          dataKey="closed"
          name={t("Closed")}
          stroke="#14171D"
          strokeWidth={1.8}
          dot={{ r: 3, fill: "#14171D", stroke: "#FAF8F4", strokeWidth: 1.2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}
