"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { formatCurrency } from "@/lib/utils"
import { getForecastData } from "@/actions/production-costs"
import { getPredictionFactors, saveDemandFactor, type PredictionFactors } from "@/actions/prediction"
import { forecastMonth, breakEvenUnits, TRANSPORT_CAPACITY } from "@/lib/forecast"
import { predictSeries, MODEL_LABELS, type ModelId } from "@/lib/timeseries"
import { adjustedTotal, DEMAND_FACTORS, type DemandLevel } from "@/lib/prediction-factors"
import { toDateKey } from "@/lib/payroll-utils"
import {
  TrendingUp,
  Loader2,
  Target,
  Scale,
  Zap,
  CalendarDays,
  Factory,
  Truck,
  PiggyBank,
  Landmark,
  Package,
  Info,
  BarChart3,
  Activity,
  CloudSun,
  Sun,
  Cloud,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudOff,
  Snowflake,
} from "lucide-react"
import { cn } from "@/lib/utils"

const DEMAND_LABELS: Record<DemandLevel, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
}

function weatherMeta(code: number | null): { label: string; Icon: typeof Sun } {
  if (code == null) return { label: "Unavailable", Icon: CloudOff }
  if (code === 0) return { label: "Clear", Icon: Sun }
  if (code <= 2) return { label: "Partly cloudy", Icon: CloudSun }
  if (code === 3) return { label: "Overcast", Icon: Cloud }
  if (code === 45 || code === 48) return { label: "Fog", Icon: Cloud }
  if (code >= 51 && code <= 57) return { label: "Drizzle", Icon: CloudDrizzle }
  if (code >= 61 && code <= 67) return { label: "Rain", Icon: CloudRain }
  if (code >= 71 && code <= 77) return { label: "Snow", Icon: Snowflake }
  if (code >= 80 && code <= 82) return { label: "Showers", Icon: CloudRain }
  if (code >= 85 && code <= 86) return { label: "Snow showers", Icon: CloudSnow }
  return { label: "Thunderstorm", Icon: CloudLightning }
}

type ForecastData = Awaited<ReturnType<typeof getForecastData>>

export function ForecastTab() {
  const [data, setData] = useState<ForecastData | null>(null)
  const [loading, setLoading] = useState(true)
  const [basisMonths, setBasisMonths] = useState<3 | 6>(3)
  const [expectedBricks, setExpectedBricks] = useState(0)
  const [workingDays, setWorkingDays] = useState(0)
  const [sellingPrice, setSellingPrice] = useState(0)
  const [transportFee, setTransportFee] = useState(0)
  const [model, setModel] = useState<ModelId>("auto")
  const [applied, setApplied] = useState<{ units: number; varPerUnit: number } | null>(null)
  const [factors, setFactors] = useState<PredictionFactors | null>(null)
  const [factorsLoading, setFactorsLoading] = useState(true)
  const [demandSaving, setDemandSaving] = useState(false)

  const loadFactors = useCallback(async () => {
    setFactorsLoading(true)
    try {
      setFactors(await getPredictionFactors())
    } catch {
      setFactors(null)
    } finally {
      setFactorsLoading(false)
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const d = await getForecastData()
      setData(d)
      const x = Math.round(d.basis.avgDaily * d.basis.workingDays)
      setExpectedBricks((prev) => (prev > 0 ? prev : x))
      setWorkingDays((prev) => (prev > 0 ? prev : d.basis.workingDays))
      setSellingPrice((prev) => (prev > 0 ? prev : d.defaults.sellingPrice))
      setTransportFee((prev) => (prev > 0 ? prev : d.defaults.transportFee))
    } catch (error: any) {
      toast.error(error.message || "Failed to load forecast data")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    loadFactors()
  }, [load, loadFactors])

  const basis = useMemo(() => {
    if (!data) return null
    const months = basisMonths === 3 ? data.history.slice(1, 4) : data.history.slice(1)
    const units = months.reduce((s, m) => s + m.units, 0)
    const workingDays = months.reduce((s, m) => s + m.workingDayCount, 0)
    const fixed = months.reduce((s, m) => s + m.fixedMonthly, 0)
    const variable =
      units > 0
        ? months.reduce((s, m) => s + m.variablePerUnit * m.units, 0) / units
        : 0
    return {
      months,
      units,
      workingDays,
      avgDaily: workingDays > 0 ? units / workingDays : 0,
      variablePerUnit: variable,
      fixedMonthly: months.length > 0 ? fixed / months.length : 0,
      costPerUnit: units > 0 ? months.reduce((s, m) => s + m.costPerUnit * m.units, 0) / units : 0,
    }
  }, [data, basisMonths])

  const fixedMonthly = (data?.defaults.rentMonthly || 0) + (data?.defaults.emiMonthly || 0)

  const effVarPerUnit = applied?.varPerUnit ?? (basis?.variablePerUnit || 0)

  const ts = useMemo(() => {
    if (!data || data.daily.length === 0) return null
    const u = predictSeries(data.daily.map((d) => d.units), model)
    const c = predictSeries(
      data.daily.filter((d) => d.units > 0).map((d) => d.variablePerUnit),
      model
    )
    const remaining = Math.max(0, (basis?.workingDays || 0) - data.currentMonth.workingDayCount)
    const monthEnd = Math.max(0, Math.round(data.currentMonth.units + u.forecast * remaining))
    const monthForecast = forecastMonth({
      units: monthEnd,
      sellingPrice,
      variablePerUnit: Math.max(0, c.forecast),
      transportFee,
      fixedMonthly,
    })
    return { u, c, remaining, monthEnd, monthForecast, n: data.daily.length }
  }, [data, model, basis, sellingPrice, transportFee, fixedMonthly])

  // Factor-adjusted month-end: time-series baseline × (seasonality × weather × holidays × demand)
  const adjusted = useMemo(() => {
    if (!data || !factors) return null
    const baseline = ts ? ts.u.forecast : 0
    const varPerUnit = Math.max(0, ts ? ts.c.forecast : 0)
    const [y, m] = data.currentMonth.monthKey.split("-").map(Number)
    const monthEndKey = toDateKey(new Date(Date.UTC(y, m, 0)))
    const rest = factors.dayFactors.filter(
      (d) =>
        d.date > factors.today.date &&
        d.date <= monthEndKey &&
        new Date(d.date + "T00:00:00.000Z").getUTCDay() !== 0
    )
    const extra = adjustedTotal(baseline, rest)
    const monthEnd = data.currentMonth.units + extra.total
    return {
      baseline,
      varPerUnit,
      extra: extra.total,
      monthEnd,
      monthForecast: forecastMonth({
        units: monthEnd,
        sellingPrice,
        variablePerUnit: varPerUnit,
        transportFee,
        fixedMonthly,
      }),
    }
  }, [data, factors, ts, sellingPrice, transportFee, fixedMonthly])

  async function setDemand(level: DemandLevel) {
    setDemandSaving(true)
    try {
      await saveDemandFactor(level)
      await loadFactors()
      toast.success(`Local demand set to ${DEMAND_LABELS[level]} (×${DEMAND_FACTORS[level]})`)
    } catch (error: any) {
      toast.error(error.message || "Failed to save demand level")
    } finally {
      setDemandSaving(false)
    }
  }

  const forecast = useMemo(() => {
    if (!data) return null
    return forecastMonth({
      units: expectedBricks,
      sellingPrice,
      variablePerUnit: effVarPerUnit,
      transportFee,
      fixedMonthly,
    })
  }, [data, expectedBricks, sellingPrice, effVarPerUnit, transportFee, fixedMonthly])

  const breakEven = useMemo(() => {
    if (!data) return null
    return breakEvenUnits({
      sellingPrice,
      variablePerUnit: effVarPerUnit,
      transportFee,
      fixedMonthly,
    })
  }, [data, sellingPrice, effVarPerUnit, transportFee, fixedMonthly])

  const targets = useMemo(() => {
    if (!data) return []
    const x = Math.max(expectedBricks, 0)
    const y = Math.ceil(x * 1.25)
    const z = Math.ceil(x * 1.5)
    const rows = [
      { key: "breakEven", label: "Break-even", subtitle: "First target — no loss", bricks: breakEven ?? 0, reachable: breakEven !== null },
      { key: "current", label: "Current pace", subtitle: "Keep going as now", bricks: x },
      { key: "achievable", label: "Achievable", subtitle: "Amount you can make (+25%)", bricks: y },
      { key: "stretch", label: "Stretch", subtitle: "Could possibly make (+50%)", bricks: z },
    ]
    return rows
      .map((r) => {
        const f = forecastMonth({
          units: r.bricks,
          sellingPrice,
          variablePerUnit: effVarPerUnit,
          transportFee,
          fixedMonthly,
        })
        return { ...r, ...f }
      })
      .sort((a, b) => a.bricks - b.bricks)
  }, [data, expectedBricks, sellingPrice, effVarPerUnit, transportFee, fixedMonthly, breakEven])

  const marginalPerBrick =
    sellingPrice - effVarPerUnit - transportFee / TRANSPORT_CAPACITY

  if (loading || !data) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          Loading forecast data...
        </CardContent>
      </Card>
    )
  }

  const sliderMax = Math.max(expectedBricks * 2, 100000)
  const paceTarget = Math.round(data.basis.avgDaily * data.currentMonth.daysElapsed)
  const currentAbove = breakEven !== null && breakEven > 0 ? ((expectedBricks - breakEven) / breakEven) * 100 : 0

  return (
    <div className="space-y-6">
      {/* Current month progress */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Factory className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs text-muted-foreground">This month so far</p>
                  <p className="text-xs text-muted-foreground">{data.currentMonth.daysElapsed}d elapsed</p>
                </div>
                <p className="text-xl font-bold">{data.currentMonth.units.toLocaleString()} bricks</p>
              </div>
            </div>
            <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-primary to-primary/70 rounded-full transition-all"
                style={{ width: `${Math.min(paceTarget > 0 ? (data.currentMonth.units / paceTarget) * 100 : 0, 100)}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Pace target for {data.currentMonth.daysElapsed} days: {paceTarget.toLocaleString()} bricks
              {data.currentMonth.units > 0 && (
                <span className={cn("font-medium", data.currentMonth.units >= paceTarget ? "text-emerald-600" : "text-amber-600")}>
                  {" "}·{" "}
                  {Math.round((data.currentMonth.units / Math.max(paceTarget, 1)) * 100)}% of pace
                </span>
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <Scale className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Break-even (this month)</p>
                {breakEven !== null ? (
                  <p className="text-xl font-bold">{breakEven.toLocaleString()} bricks</p>
                ) : (
                  <p className="text-xl font-bold text-amber-600">Not reachable</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {breakEven !== null
                    ? `covers ${formatCurrency(fixedMonthly)} fixed (rent + EMI)`
                    : `every brick loses money at this price/cost`}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">
                  {breakEven !== null ? "Extra brick beyond break-even earns" : "Marginal profit per brick"}
                </p>
                <p className={cn("text-xl font-bold", marginalPerBrick >= 0 ? "text-emerald-600" : "text-red-600")}>
                  {marginalPerBrick >= 0 ? "+" : "−"}{formatCurrency(Math.abs(marginalPerBrick))}
                </p>
                <p className="text-xs text-muted-foreground">
                  {breakEven !== null && currentAbove >= 0 ? (
                    <>Current pace is {Math.round(currentAbove)}% above break-even</>
                  ) : breakEven !== null ? (
                    <span className="text-amber-600">Current pace is {Math.round(Math.abs(currentAbove))}% below break-even</span>
                  ) : (
                    <span className="text-amber-600">price − variable cost − transport</span>
                  )}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Form 1 — As per past data */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-violet-500/10 p-2">
                <BarChart3 className="h-5 w-5 text-violet-600" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">As per past data</h2>
                <p className="text-xs text-muted-foreground">Your actual economics from production cost sheets</p>
              </div>
            </div>
            <Select value={String(basisMonths)} onValueChange={(v) => setBasisMonths(v === "6" ? 6 : 3)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">Last 3 months</SelectItem>
                <SelectItem value="6">Last 6 months</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Avg bricks / day</p>
              <p className="text-xl font-bold mt-1">{Math.round(basis!.avgDaily).toLocaleString()}</p>
              <p className="text-2xs text-muted-foreground">{basis!.workingDays} working days · {basis!.units.toLocaleString()} bricks</p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Variable cost / brick</p>
              <p className="text-xl font-bold mt-1">{formatCurrency(effVarPerUnit)}</p>
              <p className="text-2xs text-muted-foreground">
                {applied ? (
                  <span className="text-sky-600 font-medium">using time-series forecast</span>
                ) : (
                  "materials + labour + electricity"
                )}
              </p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Fixed cost / month</p>
              <p className="text-xl font-bold mt-1">{formatCurrency(basis!.fixedMonthly)}</p>
              <p className="text-2xs text-muted-foreground">rent + EMI (doesn&apos;t change with volume)</p>
            </div>
            <div className="rounded-xl border bg-muted/30 p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wider">Profit / brick (actual)</p>
              <p className={cn("text-xl font-bold mt-1", sellingPrice - basis!.costPerUnit >= 0 ? "text-emerald-600" : "text-red-600")}>
                {sellingPrice - basis!.costPerUnit >= 0 ? "+" : "−"}
                {formatCurrency(Math.abs(sellingPrice - basis!.costPerUnit))}
              </p>
              <p className="text-2xs text-muted-foreground">at {formatCurrency(sellingPrice)} selling price</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Month</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Bricks</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Cost / brick</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Profit / brick</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Total profit</th>
                </tr>
              </thead>
              <tbody>
                {[...data.history].reverse().map((m) => {
                  const p = sellingPrice - m.costPerUnit
                  return (
                    <tr key={m.monthKey} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-2 pr-3 font-medium">{m.monthKey}{m.monthKey === data.currentMonth.monthKey && " (this month)"}</td>
                      <td className="py-2 pr-3 text-right">{m.units.toLocaleString()}</td>
                      <td className="py-2 pr-3 text-right">{formatCurrency(m.costPerUnit)}</td>
                      <td className={cn("py-2 pr-3 text-right font-medium", p >= 0 ? "text-emerald-600" : "text-red-600")}>
                        {p >= 0 ? "+" : "−"}{formatCurrency(Math.abs(p))}
                      </td>
                      <td className={cn("py-2 pr-3 text-right", p >= 0 ? "text-emerald-600" : "text-red-600")}>
                        {formatCurrency(p * m.units)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5" />
            Fixed costs don&apos;t change with volume — cost per brick falls as production rises. That&apos;s the leverage below.
          </p>
        </CardContent>
      </Card>

      {/* Time-series model — daily cost sheet */}
      <Card className="border-violet-200 dark:border-violet-950/60">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-sky-500/10 p-2">
                <Activity className="h-5 w-5 text-sky-600" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Time-series model</h2>
                <p className="text-xs text-muted-foreground">
                  Predicts brick production &amp; manufacturing cost from the daily cost sheet trend
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {applied && (
                <button
                  onClick={() => {
                    setApplied(null)
                    toast.success("Reset to monthly-average cost")
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                >
                  Reset to monthly average
                </button>
              )}
              <Select value={model} onValueChange={(v) => v && setModel(v as ModelId)}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (best fit)</SelectItem>
                  <SelectItem value="holt">Holt linear trend</SelectItem>
                  <SelectItem value="ses">Exponential smoothing</SelectItem>
                  <SelectItem value="regression">Linear regression</SelectItem>
                  <SelectItem value="naive">Last day</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {ts && ts.n < 14 && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-700 dark:text-amber-400">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Only {ts.n} recorded production day{ts.n === 1 ? "" : "s"} so far — treat this as a rough
                estimate. Keep updating the daily cost sheet; the model gets more reliable with more data.
              </span>
            </div>
          )}

          {ts ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-5">
                <div className="rounded-xl border bg-muted/30 p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Predicted bricks / day</p>
                  <p className="text-xl font-bold mt-1">{Math.round(ts.u.forecast).toLocaleString()}</p>
                  <p className="text-2xs text-muted-foreground">
                    {MODEL_LABELS[ts.u.model]} · range {Math.round(ts.u.low).toLocaleString()}–{Math.round(ts.u.high).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Predicted variable cost / brick</p>
                  <p className="text-xl font-bold mt-1">{formatCurrency(Math.max(0, ts.c.forecast))}</p>
                  <p className="text-2xs text-muted-foreground">{MODEL_LABELS[ts.c.model]} · materials + labour + electricity</p>
                </div>
                <div className="rounded-xl border bg-muted/30 p-4">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Predicted month-end production</p>
                  <p className="text-xl font-bold mt-1">{ts.monthEnd.toLocaleString()} bricks</p>
                  <p className="text-2xs text-muted-foreground">
                    {data.currentMonth.units.toLocaleString()} done + {Math.round(ts.u.forecast).toLocaleString()}/day × {ts.remaining} more days
                  </p>
                </div>
                <div className={cn("rounded-xl border p-4", ts.monthForecast.profit >= 0 ? "bg-emerald-500/10 border-emerald-500/30" : "bg-red-500/5 border-red-500/30")}>
                  <p className={cn("text-xs uppercase tracking-wider", ts.monthForecast.profit >= 0 ? "text-emerald-700" : "text-red-600")}>
                    Predicted profit
                  </p>
                  <p className={cn("text-xl font-bold mt-1", ts.monthForecast.profit >= 0 ? "text-emerald-600" : "text-red-600")}>
                    {ts.monthForecast.profit >= 0 ? "+" : "−"}{formatCurrency(Math.abs(ts.monthForecast.profit))}
                  </p>
                  <p className="text-2xs text-muted-foreground">
                    at model cost {formatCurrency(Math.max(0, ts.c.forecast))}/brick + transport + fixed
                  </p>
                </div>
              </div>

              <div className="mb-5">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">
                  Daily production — last {Math.min(ts.n, 30)} entries
                </p>
                <div className="flex items-end gap-1 h-20 rounded-lg border bg-muted/20 p-2">
                  {data.daily.slice(-30).map((d) => {
                    const max = Math.max(...data.daily.slice(-30).map((x) => x.units), 1)
                    const isLast = d.date === data.daily[data.daily.length - 1].date
                    return (
                      <div
                        key={d.date}
                        title={`${d.date}: ${d.units.toLocaleString()} bricks · ₹${Math.round(d.variablePerUnit * 100) / 100}/brick`}
                        className={cn(
                          "flex-1 rounded-sm transition-all",
                          isLast ? "bg-sky-500" : "bg-violet-400/60 dark:bg-violet-500/50"
                        )}
                        style={{ height: `${Math.max((d.units / max) * 100, 4)}%` }}
                      />
                    )
                  })}
                </div>
                <p className="mt-1.5 text-2xs text-muted-foreground">
                  Hover a bar for that day&apos;s bricks and manufacturing cost per brick.
                </p>
              </div>

              <button
                onClick={() => {
                  setApplied({ units: ts.monthEnd, varPerUnit: Math.max(0, ts.c.forecast) })
                  setExpectedBricks(ts.monthEnd)
                  toast.success(`Prediction applied — expected bricks set to ${ts.monthEnd.toLocaleString()}`)
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-600 text-white text-sm font-medium px-4 py-2 hover:bg-sky-700 transition-colors"
              >
                <TrendingUp className="h-4 w-4" />
                Use this prediction: {ts.monthEnd.toLocaleString()} bricks
              </button>
              {applied && (
                <p className="mt-2 text-2xs text-amber-600">
                  Model cost {formatCurrency(applied.varPerUnit)}/brick is now driving the forecast below.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              No daily cost sheet entries yet — add production on the Stock Production tab to unlock the
              model.
            </p>
          )}
        </CardContent>
      </Card>

      {/* What's driving the prediction — factors */}
      <Card className="border-sky-200 dark:border-sky-950/60">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-amber-500/10 p-2">
                <CloudSun className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">What&apos;s driving the prediction</h2>
                <p className="text-xs text-muted-foreground">
                  Seasonality · weather · holidays · local demand — adjusts the model above day by day
                </p>
              </div>
            </div>
            {factors?.offline && (
              <span className="inline-flex items-center gap-1.5 text-2xs text-muted-foreground border rounded-full px-2 py-1">
                <CloudOff className="h-3 w-3" /> weather feed offline — neutral weather factors
              </span>
            )}
          </div>

          {factorsLoading || !factors ? (
            <div className="py-8 text-center text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
              Loading factors...
            </div>
          ) : (
            <div className="space-y-5">
              {/* Local demand */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 p-4">
                <div>
                  <p className="text-sm font-medium">Local demand for bricks</p>
                  <p className="text-2xs text-muted-foreground mt-0.5">
                    {factors.demand.autoIndex ? (
                      <>auto-learned ×{factors.demand.autoIndex} from {factors.demand.invoices} invoices in the last 90 days · combined ×{factors.demand.factor}</>
                    ) : (
                      <>no invoice history yet (needs ≥10 invoices in 90 days to auto-learn) · manual ×{factors.demand.factor}</>
                    )}
                  </p>
                </div>
                <div className="flex rounded-lg border bg-card p-0.5">
                  {(["LOW", "NORMAL", "HIGH"] as DemandLevel[]).map((l) => (
                    <button
                      key={l}
                      onClick={() => setDemand(l)}
                      disabled={demandSaving}
                      className={cn(
                        "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                        factors.demand.level === l
                          ? "bg-sky-600 text-white"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {DEMAND_LABELS[l]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Seasonality */}
              <div>
                <p className="text-sm font-medium mb-1.5">
                  Seasonality <span className="text-xs text-muted-foreground font-normal">(× per month — construction demand cycle)</span>
                </p>
                <div className="flex items-end gap-1.5 h-24 rounded-lg border bg-muted/20 p-2">
                  {factors.seasonality.months.map((f, i) => {
                    const max = Math.max(...factors.seasonality.months, 1.15)
                    const current = new Date().getUTCMonth()
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={`${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]}: ×${f}`}>
                        <div
                          className={cn("w-full rounded-sm", current === i ? "bg-sky-500" : "bg-sky-400/50 dark:bg-sky-500/40")}
                          style={{ height: `${(f / max) * 80}%` }}
                        />
                        <span className={cn("text-2xs", current === i ? "text-sky-600 font-semibold" : "text-muted-foreground")}>
                          ×{f}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-1 text-2xs text-muted-foreground">
                  {factors.seasonality.learned
                    ? "Blended 50% with your production history — updates as you record more days."
                    : "Default construction-season curve (monsoon dip Jul–Aug, peak Nov–Jan). Blends with your history once a month has ≥2 recorded days."}
                </p>
              </div>

              {/* Weather */}
              <div>
                <p className="text-sm font-medium mb-1.5">Next 15 days of weather at the plant</p>
                <div className="overflow-x-auto">
                  <div className="grid grid-cols-5 sm:grid-cols-8 xl:grid-cols-15 gap-1.5 min-w-[560px]">
                    {factors.weather.slice(0, 15).map((w) => {
                      const meta = weatherMeta(w.weathercode)
                      const Icon = meta.Icon
                      const df = factors.dayFactors.find((d) => d.date === w.date)
                      const factor = df?.factor ?? 1
                      return (
                        <div
                          key={w.date}
                          title={df?.reasons.join(", ") || "normal day"}
                          className={cn(
                            "rounded-lg border p-2 text-center",
                            factor < 1 ? "border-amber-500/40 bg-amber-50 dark:bg-amber-950/20" : "bg-muted/20"
                          )}
                        >
                          <p className="text-2xs text-muted-foreground font-medium">
                            {new Date(w.date + "T00:00:00.000Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })}
                          </p>
                          <Icon className={cn("h-4 w-4 mx-auto my-1", factor === 0 ? "text-red-500" : "text-amber-500")} />
                          <p className="text-2xs font-medium">{meta.label}</p>
                          <p className="text-2xs text-muted-foreground">
                            {w.tempMax != null ? `${Math.round(w.tempMax)}°C` : "—"}
                            {w.rainMm != null && w.rainMm > 0 && ` · ${w.rainMm}mm`}
                          </p>
                          <span className={cn("mt-1 inline-block rounded px-1 text-2xs font-semibold", factor < 1 ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>
                            ×{factor}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
                <p className="mt-1 text-2xs text-muted-foreground">
                  Weather covers ~16 days — later days use seasonality &amp; demand only.
                </p>
              </div>

              {/* Holidays */}
              <div>
                <p className="text-sm font-medium mb-1.5 flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" /> Upcoming holidays (×0 — closed)
                </p>
                {factors.holidays.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {factors.holidays.map((h) => (
                      <span key={h.date} className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-50 dark:bg-red-950/20 px-2.5 py-1 text-2xs font-medium text-red-700 dark:text-red-400">
                        <CalendarDays className="h-3 w-3" />
                        {h.date} — {h.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-2xs text-muted-foreground">No holidays in the next two months.</p>
                )}
              </div>

              {/* Adjusted month-end */}
              {adjusted && ts && (
                <div className="rounded-xl border border-sky-500/30 bg-sky-50 dark:bg-sky-950/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-4">
                      <div>
                        <p className="text-xs text-muted-foreground uppercase tracking-wider">Model month-end</p>
                        <p className="text-lg font-bold">{ts.monthEnd.toLocaleString()} bricks</p>
                        <p className="text-2xs text-muted-foreground">
                          {Math.round(adjusted.baseline).toLocaleString()}/day × {ts.remaining} days (weather-blind)
                        </p>
                      </div>
                      <Zap className="h-4 w-4 text-sky-500" />
                      <div>
                        <p className="text-xs text-sky-700 dark:text-sky-400 uppercase tracking-wider">Factor-adjusted</p>
                        <p className={cn("text-lg font-bold", adjusted.monthEnd !== ts.monthEnd ? "text-sky-600" : "")}>
                          {adjusted.monthEnd.toLocaleString()} bricks
                        </p>
                        <p className="text-2xs text-sky-700/70 dark:text-sky-400/70">
                          {adjusted.extra >= 0 ? "+" : "−"}{Math.abs(adjusted.extra).toLocaleString()} vs model · {adjusted.monthForecast.profit >= 0 ? "+" : "−"}{formatCurrency(Math.abs(adjusted.monthForecast.profit))} profit
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setApplied({ units: adjusted.monthEnd, varPerUnit: adjusted.varPerUnit })
                        setExpectedBricks(adjusted.monthEnd)
                        toast.success(`Adjusted prediction applied — expected bricks set to ${adjusted.monthEnd.toLocaleString()}`)
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-sky-600 text-white text-sm font-medium px-4 py-2 hover:bg-sky-700 transition-colors"
                    >
                      <CloudSun className="h-4 w-4" />
                      Use adjusted: {adjusted.monthEnd.toLocaleString()}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Form 2 — Prediction for this month */}
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-3 mb-5">
            <div className="rounded-lg bg-emerald-500/10 p-2">
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Prediction for this month</h2>
              <p className="text-xs text-muted-foreground">
                If this much brick is produced — based on {basisMonths}-month average cost & pace
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 mb-5">
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Factory className="h-3.5 w-3.5 text-muted-foreground" /> Expected bricks this month
              </label>
              <Input
                type="number"
                min="0"
                step="1000"
                value={expectedBricks || ""}
                onChange={(e) => setExpectedBricks(parseInt(e.target.value) || 0)}
              />
              <input
                type="range"
                min="0"
                max={sliderMax}
                step="1000"
                value={Math.min(expectedBricks, sliderMax)}
                onChange={(e) => setExpectedBricks(parseInt(e.target.value) || 0)}
                className="w-full accent-emerald-600"
              />
              <p className="text-2xs text-muted-foreground">
                pace {Math.round(data.basis.avgDaily).toLocaleString()}/day × {workingDays} days ={" "}
                {Math.round(data.basis.avgDaily * workingDays).toLocaleString()}
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-muted-foreground" /> Working days
              </label>
              <Input
                type="number"
                min="1"
                max="31"
                value={workingDays || ""}
                onChange={(e) => setWorkingDays(parseInt(e.target.value) || 0)}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-muted-foreground" /> Selling price / brick
              </label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={sellingPrice || ""}
                onChange={(e) => setSellingPrice(parseFloat(e.target.value) || 0)}
              />
              <p className="text-2xs text-muted-foreground">default from {data.defaults.productName}</p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-muted-foreground" /> Transport fee / trip
              </label>
              <Input
                type="number"
                min="0"
                step="1"
                value={transportFee || ""}
                onChange={(e) => setTransportFee(parseFloat(e.target.value) || 0)}
              />
              <p className="text-2xs text-muted-foreground">{TRANSPORT_CAPACITY.toLocaleString()}-brick vehicle</p>
            </div>
          </div>

          {sellingPrice <= 0 && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-700 dark:text-amber-400">
              <Info className="h-4 w-4 shrink-0" />
              Set a selling price on the Products page (or enter one above) to see profit.
            </div>
          )}

          {forecast && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6 mb-5">
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Revenue</p>
                <p className="text-lg font-bold mt-1">{formatCurrency(forecast.revenue)}</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Variable cost</p>
                <p className="text-lg font-bold mt-1">{formatCurrency(forecast.variableCost)}</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Transport</p>
                <p className="text-lg font-bold mt-1">{formatCurrency(forecast.transportCost)}</p>
                <p className="text-2xs text-muted-foreground">{forecast.trips} trips × {formatCurrency(transportFee)}</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Fixed (rent+EMI)</p>
                <p className="text-lg font-bold mt-1">{formatCurrency(forecast.fixed)}</p>
                <p className="text-2xs text-muted-foreground">rent {formatCurrency(data.defaults.rentMonthly)} · EMI {formatCurrency(data.defaults.emiMonthly)}</p>
              </div>
              <div className="rounded-xl border bg-emerald-500/10 border-emerald-500/30 p-4">
                <p className="text-xs text-emerald-700 uppercase tracking-wider">Profit</p>
                <p className={cn("text-lg font-bold mt-1", forecast.profit >= 0 ? "text-emerald-600" : "text-red-600")}>
                  {forecast.profit >= 0 ? "+" : "−"}{formatCurrency(Math.abs(forecast.profit))}
                </p>
                <p className="text-2xs text-emerald-700/80">{formatCurrency(forecast.profitPerUnit)} / brick</p>
              </div>
              <div className="rounded-xl border bg-muted/30 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider">Break-even</p>
                {breakEven !== null ? (
                  <>
                    <p className="text-lg font-bold mt-1">{breakEven.toLocaleString()}</p>
                    <p className="text-2xs text-muted-foreground">bricks / month</p>
                  </>
                ) : (
                  <>
                    <p className="text-lg font-bold mt-1 text-amber-600">—</p>
                    <p className="text-2xs text-muted-foreground">not reachable</p>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 4-target ladder */}
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-1.5">
            <Target className="h-4 w-4 text-emerald-600" />
            Your 4 targets — break-even first, then grow
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Target</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Bricks</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Revenue</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Total cost</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Profit</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Profit / brick</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Extra bricks</th>
                  <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Extra profit</th>
                </tr>
              </thead>
              <tbody>
                {targets.map((t) => {
                  const current = targets.find((r) => r.key === "current")
                  const extraProfit = current && t.key !== "current" ? t.profit - current.profit : null
                  const extraBricks = current && t.key !== "current" ? t.bricks - current.bricks : null
                  return (
                    <tr
                      key={t.key}
                      className={cn(
                        "border-b last:border-0 hover:bg-muted/30",
                        t.key === "breakEven" && "bg-amber-50/60 dark:bg-amber-950/10"
                      )}
                    >
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{t.label}</p>
                        <p className="text-2xs text-muted-foreground">{t.subtitle}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                        {t.key === "breakEven" && t.bricks === 0 && !t.reachable ? (
                          <span className="text-amber-600">—</span>
                        ) : (
                          t.bricks.toLocaleString()
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right">{formatCurrency(t.revenue)}</td>
                      <td className="py-2.5 pr-3 text-right">{formatCurrency(t.totalCost)}</td>
                      <td className={cn("py-2.5 pr-3 text-right font-semibold", t.profit >= 0 ? "text-emerald-600" : "text-red-600")}>
                        {t.profit >= 0 ? "+" : "−"}{formatCurrency(Math.abs(t.profit))}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-muted-foreground">{formatCurrency(t.profitPerUnit)}</td>
                      <td className="py-2.5 pr-3 text-right text-muted-foreground">
                        {extraBricks !== null && t.key !== "breakEven" && <>+{extraBricks.toLocaleString()}</>}
                        {t.key === "breakEven" && "—"}
                      </td>
                      <td className={cn("py-2.5 pr-3 text-right font-medium", extraProfit !== null && extraProfit >= 0 ? "text-emerald-600" : "text-muted-foreground")}>
                        {extraProfit !== null && t.key !== "breakEven" && <>+{formatCurrency(extraProfit)}</>}
                        {t.key === "breakEven" && "—"}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-3 text-xs text-emerald-700 dark:text-emerald-400">
              <Zap className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <span className="font-medium">The leverage.</span>{" "}
                {breakEven !== null ? (
                  <>After {breakEven.toLocaleString()} bricks, every extra brick adds ≈{formatCurrency(marginalPerBrick)} profit (price − variable cost − transport share) because rent and EMI are already covered.</>
                ) : (
                  <>At current price/cost every brick loses ≈{formatCurrency(Math.abs(marginalPerBrick))} — producing more only adds to the loss. Increase selling price or cut variable cost first.</>
                )}
              </span>
            </div>
            <div className="flex items-start gap-2.5 rounded-lg border border-muted p-3 text-xs text-muted-foreground">
              <Package className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Assumes <span className="font-medium">all produced bricks are sold</span> at{" "}
                {formatCurrency(sellingPrice)}/brick. Stock on hand: {data.defaults.stockOnHand.toLocaleString()} units.
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
