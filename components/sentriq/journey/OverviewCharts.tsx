"use client"

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { useJourneyT } from "@/lib/sentriq/journey/i18n"

/**
 * The two dashboard charts, kept in their own module so recharts is fetched only when a chart is actually rendered.
 * They are the heaviest dependency the dashboard has; the counts and lists around them do not need it.
 */
export function RaisedVsClosedChart({ data }: { data: Array<{ weekStart: string; raised: number; closed: number }> }) {
  const t = useJourneyT()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid stroke="var(--sq-border-subtle)" strokeDasharray="3 3" />
        <XAxis dataKey="weekStart" tick={{ fontSize: 10 }} tickFormatter={(value: string) => value.slice(5)} />
        <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        <Line type="monotone" dataKey="raised" name={t("Raised")} stroke="var(--sq-coral-600)" strokeWidth={2} dot={false} />
        <Line type="monotone" dataKey="closed" name={t("Closed")} stroke="var(--sq-blue-600)" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function CompletionBySiteChart({ data }: { data: Array<{ name: string; pct: number }> }) {
  const t = useJourneyT()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid stroke="var(--sq-border-subtle)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={48} />
        <YAxis tick={{ fontSize: 10 }} domain={[0, 100]} unit="%" />
        <Tooltip formatter={(value) => `${String(value ?? "")}%`} />
        <Bar dataKey="pct" name={t("Inspection completion")} radius={[2, 2, 0, 0]} fill="var(--sq-blue-600)" />
      </BarChart>
    </ResponsiveContainer>
  )
}
