"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import {
  Loader2,
  Download,
  CalendarRange,
  Factory,
  Users,
  PiggyBank,
  Landmark,
  Zap,
  TrendingUp,
  Truck,
  Boxes,
  Tag,
  Layers,
  Package,
  Info,
} from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { getCostSheetRange } from "@/actions/production-costs"
import { cn } from "@/lib/utils"

type RangeReport = Awaited<ReturnType<typeof getCostSheetRange>>

function keyFromDate(d: Date) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function thisMonthRange() {
  const now = new Date()
  const from = keyFromDate(new Date(now.getFullYear(), now.getMonth(), 1))
  const to = keyFromDate(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  return { from, to }
}

function thisWeekRange() {
  const now = new Date()
  const day = (now.getDay() + 6) % 7 // Monday = 0
  const monday = new Date(now)
  monday.setDate(now.getDate() - day)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  return { from: keyFromDate(monday), to: keyFromDate(sunday) }
}

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
] as const

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  toast.success("CSV downloaded")
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

/* ── KPI tile ─────────────────────────────────────────── */
function StatTile({
  icon,
  tone,
  label,
  value,
  caption,
  valueClassName,
}: {
  icon: ReactNode
  tone: string
  label: string
  value: string
  caption: string
  valueClassName?: string
}) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", tone)}>{icon}</span>
      </div>
      <p className={cn("mt-2 text-2xl font-bold tabular-nums tracking-tight", valueClassName)}>{value}</p>
      <p className="mt-1 text-2xs text-muted-foreground">{caption}</p>
    </div>
  )
}

/* ── Cost breakdown row ───────────────────────────────── */
function CostRow({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-dashed pb-2 last:border-0">
      <span className="flex items-center gap-1.5 text-2xs font-medium text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="text-sm font-semibold tabular-nums">{formatCurrency(value)}</span>
    </div>
  )
}

/* ── With/without fixed cost card ─────────────────────── */
function CostPerspectiveCard({
  tone,
  title,
  badge,
  icon,
  perUnit,
  total,
  profitPerUnit,
  totalProfit,
  units,
  sellingPrice,
  items,
}: {
  tone: { border: string; bar: string; badge: string; value: string }
  title: string
  badge: string
  icon: ReactNode
  perUnit: number
  total: number
  profitPerUnit: number
  totalProfit: number
  units: number
  sellingPrice: number
  items: { icon: ReactNode; label: string; value: number }[]
}) {
  const positive = profitPerUnit >= 0
  return (
    <Card className={cn("overflow-hidden shadow-sm", tone.border)}>
      <div className={cn("h-1", tone.bar)} />
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm flex items-center gap-2">{icon}{title}</CardTitle>
        <Badge variant="outline" className={tone.badge}>{badge}</Badge>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid items-center gap-5 lg:grid-cols-[1fr_auto_1fr]">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Cost / unit</p>
            <p className={cn("mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight", tone.value)}>{formatCurrency(perUnit)}</p>
            <p className="mt-1 text-2xs text-muted-foreground">
              Total {formatCurrency(total)} for {units.toLocaleString()} bricks
            </p>
          </div>
          <div className="hidden h-16 w-px bg-border lg:block" />
          <div
            className={cn(
              "rounded-xl border p-3",
              positive
                ? "border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/25"
                : "border-red-500/25 bg-red-50/60 dark:bg-red-950/25"
            )}
          >
            <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
              Profit / unit if sold
            </p>
            <p className={cn("mt-1 text-2xl sm:text-3xl font-bold tabular-nums tracking-tight", positive ? "text-emerald-600" : "text-red-600")}>
              {positive ? "+" : "−"}{formatCurrency(Math.abs(profitPerUnit))}
            </p>
            <p className="mt-1 text-2xs text-muted-foreground">
              Total {totalProfit >= 0 ? "+" : "−"}{formatCurrency(Math.abs(totalProfit))} · at {formatCurrency(sellingPrice)}/brick
            </p>
          </div>
        </div>
        <div className="border-t pt-4">
          <p className="mb-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Cost breakdown</p>
          <div className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {items.map((i) => (
              <CostRow key={i.label} icon={i.icon} label={i.label} value={i.value} />
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

/* ── Page ─────────────────────────────────────────────── */
export function DetailedCostTab() {
  const [from, setFrom] = useState(() => thisMonthRange().from)
  const [to, setTo] = useState(() => thisMonthRange().to)
  const [preset, setPreset] = useState<string | null>("month")
  const [report, setReport] = useState<RangeReport | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async (fromKey: string, toKey: string) => {
    setLoading(true)
    try {
      setReport(await getCostSheetRange(fromKey, toKey))
    } catch (error: any) {
      toast.error(error.message || "Failed to load report")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(from, to)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function applyPreset(value: string) {
    setPreset(value)
    if (value === "today") {
      const k = keyFromDate(new Date())
      setFrom(k)
      setTo(k)
      load(k, k)
    } else if (value === "week") {
      const r = thisWeekRange()
      setFrom(r.from)
      setTo(r.to)
      load(r.from, r.to)
    } else {
      const r = thisMonthRange()
      setFrom(r.from)
      setTo(r.to)
      load(r.from, r.to)
    }
  }

  function applyRange() {
    if (!from || !to) {
      toast.error("Select both dates")
      return
    }
    if (from > to) {
      toast.error("From date cannot be after To date")
      return
    }
    setPreset(null)
    load(from, to)
  }

  const t = report?.totals
  const units = t?.units || 0
  const sellingPrice = report?.sellingPrice || 0
  const varTotal = t ? round2(t.dailyTotal - t.rentShare - t.emiShare - t.fixedCostsShare) : 0
  const fixedTotal = (t?.rentShare || 0) + (t?.emiShare || 0) + (t?.fixedCostsShare || 0)
  const withFixedPerUnit = t?.costPerUnit || 0
  const noFixedPerUnit = units > 0 ? round2(varTotal / units) : 0
  const revenue = round2(sellingPrice * units)
  const profitWithFixed = round2(sellingPrice - withFixedPerUnit)
  const profitNoFixed = round2(sellingPrice - noFixedPerUnit)
  const totalProfitWithFixed = round2(profitWithFixed * units)
  const totalProfitNoFixed = round2(profitNoFixed * units)

  const EMERALD = {
    border: "border-emerald-200/70 dark:border-emerald-900/40",
    bar: "bg-gradient-to-r from-emerald-500 to-teal-400",
    badge: "border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400",
    value: "text-emerald-700 dark:text-emerald-400",
  }
  const SKY = {
    border: "border-sky-200/70 dark:border-sky-900/40",
    bar: "bg-gradient-to-r from-sky-500 to-cyan-400",
    badge: "border-sky-500/30 bg-sky-50 text-sky-700 dark:bg-sky-950/30 dark:text-sky-400",
    value: "text-sky-700 dark:text-sky-400",
  }

  const breakItems = (withFixed: boolean) => {
    const base = [
      { icon: <Layers className="h-3 w-3" />, label: "Materials", value: t?.materialCost || 0 },
      { icon: <Users className="h-3 w-3" />, label: "Labour", value: t?.labourCost || 0 },
      { icon: <Zap className="h-3 w-3" />, label: "Electricity", value: t?.electricityCost || 0 },
      { icon: <Truck className="h-3 w-3" />, label: "Transport", value: report?.transport.cost || 0 },
      { icon: <Package className="h-3 w-3" />, label: "Other", value: t?.otherMaterialCost || 0 },
    ]
    return withFixed ? [...base, { icon: <PiggyBank className="h-3 w-3" />, label: "Rent + EMI + Extra", value: fixedTotal }] : base
  }

  return (
    <div className="space-y-6">
      {/* ── Filter bar ── */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-2">
          <span className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Period</span>
          <div className="flex rounded-lg border bg-muted/40 p-1">
            {PRESETS.map((p) => (
              <button
                key={p.value}
                onClick={() => applyPreset(p.value)}
                className={cn(
                  "px-4 py-1.5 rounded-md text-sm font-medium transition-all",
                  preset === p.value ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-end gap-2">
            <div>
              <label className="text-2xs font-medium text-muted-foreground mb-1 block">From</label>
              <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreset(null) }} className="w-40" />
            </div>
            <span className="pb-2.5 text-muted-foreground">—</span>
            <div>
              <label className="text-2xs font-medium text-muted-foreground mb-1 block">To</label>
              <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreset(null) }} className="w-40" />
            </div>
          </div>
          <Button onClick={applyRange} disabled={loading}>
            {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Loading...</> : <><CalendarRange className="h-4 w-4 mr-2" />Apply Range</>}
          </Button>
        </div>
      </div>

      {!report ? (
        <div className="rounded-xl border bg-card py-20 text-center shadow-sm">
          <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading {from} → {to}...</p>
        </div>
      ) : (
        <>
          {/* ── KPI strip ── */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <StatTile
              icon={<Factory className="h-4 w-4" />}
              tone="bg-primary/10 text-primary"
              label="Production days"
              value={String(report.rows.length)}
              caption={`${report.workingDayCount} working days in range`}
            />
            <StatTile
              icon={<Boxes className="h-4 w-4" />}
              tone="bg-violet-500/10 text-violet-600"
              label="Units produced"
              value={units.toLocaleString()}
              caption={`across ${report.rows.length} production day${report.rows.length === 1 ? "" : "s"}`}
            />
            <StatTile
              icon={<Tag className="h-4 w-4" />}
              tone="bg-sky-500/10 text-sky-600"
              label="Selling price / brick"
              value={formatCurrency(sellingPrice)}
              caption={report.productName}
            />
            <StatTile
              icon={<TrendingUp className="h-4 w-4" />}
              tone={profitWithFixed >= 0 ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}
              label="Profit / brick"
              value={`${profitWithFixed >= 0 ? "+" : "−"}${formatCurrency(Math.abs(profitWithFixed))}`}
              caption="after rent + EMI"
              valueClassName={profitWithFixed >= 0 ? "text-emerald-600" : "text-red-600"}
            />
            <StatTile
              icon={<PiggyBank className="h-4 w-4" />}
              tone={totalProfitWithFixed >= 0 ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"}
              label="Total profit if sold"
              value={`${totalProfitWithFixed >= 0 ? "+" : "−"}${formatCurrency(Math.abs(totalProfitWithFixed))}`}
              caption={`revenue ${formatCurrency(revenue)} for ${units.toLocaleString()} bricks`}
              valueClassName={totalProfitWithFixed >= 0 ? "text-emerald-600" : "text-red-600"}
            />
          </div>

          {/* ── With / without fixed cost ── */}
          <div className="grid gap-4 xl:grid-cols-2">
            <CostPerspectiveCard
              tone={EMERALD}
              title="With Fixed Cost"
              badge="Rent + EMI included"
              icon={<Landmark className="h-4 w-4 text-emerald-600" />}
              perUnit={withFixedPerUnit}
              total={t?.dailyTotal || 0}
              profitPerUnit={profitWithFixed}
              totalProfit={totalProfitWithFixed}
              units={units}
              sellingPrice={sellingPrice}
              items={breakItems(true)}
            />
            <CostPerspectiveCard
              tone={SKY}
              title="Without Fixed Cost"
              badge="Variable only"
              icon={<Zap className="h-4 w-4 text-sky-600" />}
              perUnit={noFixedPerUnit}
              total={varTotal}
              profitPerUnit={profitNoFixed}
              totalProfit={totalProfitNoFixed}
              units={units}
              sellingPrice={sellingPrice}
              items={breakItems(false)}
            />
          </div>

          {/* ── Detailed table ── */}
          <Card className="shadow-sm">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-sm flex items-center gap-2">
                  <CalendarRange className="h-4 w-4 text-primary" />Detailed Production Cost
                </CardTitle>
                <p className="text-2xs text-muted-foreground mt-0.5">
                  Daily costs &amp; fixed allocation · {formatDate(from)} to {formatDate(to)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={report.rows.length === 0}
                onClick={() =>
                  downloadCsv(
                    `production_cost_detail_${from}_to_${to}.csv`,
                    ["Date", "Units", "Cement bags", "Cement ₹", "Hardener kg", "Hardener ₹", "Fly ash T", "Fly ash ₹", "Stone dust T", "Stone dust ₹", "Elec units", "Elec ₹", "Materials", "Labour", "Transport", "Other", "Rent share", "EMI share", "Extra fixed share", "Total", "Cost/unit", "Cost/unit (no fixed)"],
                    report.rows.map((r) => [r.date, r.units, r.cement.qty, r.cement.cost, r.hardener.qty, r.hardener.cost, r.flyAsh.qty, r.flyAsh.cost, r.stoneDust.qty, r.stoneDust.cost, r.electricity.qty, r.electricity.cost, r.materialCost, r.labourCost, r.transportCost, r.otherMaterialCost, r.rentShare, r.emiShare, r.fixedCostsShare, r.dailyTotal, r.costPerUnit, r.units > 0 ? round2((r.dailyTotal - r.rentShare - r.emiShare - r.fixedCostsShare) / r.units) : 0])
                  )
                }
              >
                <Download className="h-4 w-4 mr-2" />CSV
              </Button>
            </CardHeader>
            <CardContent>
              {report.rows.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
                  <CalendarRange className="h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm font-medium">No cost sheets recorded in this range</p>
                  <p className="text-xs text-muted-foreground">
                    Record them on the <b>Daily Cost Sheet</b> tab to see detailed costs here.
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-hidden rounded-xl border">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b bg-muted/50 text-2xs uppercase tracking-wider text-muted-foreground">
                            <th className="p-3 text-left font-semibold">Date</th>
                            <th className="p-3 text-right font-semibold">Units</th>
                            <th className="p-3 text-center font-semibold">Cement<br /><span className="text-2xs font-normal">bags (50kg)</span></th>
                            <th className="p-3 text-center font-semibold">Hardener<br /><span className="text-2xs font-normal">kg</span></th>
                            <th className="p-3 text-center font-semibold">Fly ash<br /><span className="text-2xs font-normal">tonnes</span></th>
                            <th className="p-3 text-center font-semibold">Stone dust<br /><span className="text-2xs font-normal">tonnes</span></th>
                            <th className="p-3 text-center font-semibold">Electricity<br /><span className="text-2xs font-normal">units</span></th>
                            <th className="p-3 text-right font-semibold border-l border-border/70">Materials ₹</th>
                            <th className="p-3 text-right font-semibold">Labour ₹</th>
                            <th className="p-3 text-right font-semibold">Trnsp ₹</th>
                            <th className="p-3 text-right font-semibold">Other ₹</th>
                            <th className="p-3 text-right font-semibold border-l border-border/70">Rent ₹</th>
                            <th className="p-3 text-right font-semibold">EMI ₹</th>
                            <th className="p-3 text-right font-semibold">Extra ₹</th>
                            <th className="p-3 text-right font-semibold border-l border-border/70">Total ₹</th>
                            <th className="p-3 text-right font-semibold border-l border-border/70">₹/unit<br /><span className="text-2xs font-normal">with fixed</span></th>
                            <th className="p-3 text-right font-semibold">₹/unit<br /><span className="text-2xs font-normal">no fixed</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.rows.map((r) => (
                            <tr key={r.id} className="border-b last:border-0 hover:bg-muted/30">
                              <td className="p-3 whitespace-nowrap text-xs text-muted-foreground tabular-nums">{formatDate(r.date)}</td>
                              <td className="p-3 text-right font-medium tabular-nums">{r.units.toLocaleString()}</td>
                              <td className="p-3 text-center text-xs tabular-nums">{r.cement.qty || "—"}<div className="text-2xs text-muted-foreground">{r.cement.qty ? formatCurrency(r.cement.cost) : ""}</div></td>
                              <td className="p-3 text-center text-xs tabular-nums">{r.hardener.qty || "—"}<div className="text-2xs text-muted-foreground">{r.hardener.qty ? formatCurrency(r.hardener.cost) : ""}</div></td>
                              <td className="p-3 text-center text-xs tabular-nums">{r.flyAsh.qty || "—"}<div className="text-2xs text-muted-foreground">{r.flyAsh.qty ? formatCurrency(r.flyAsh.cost) : ""}</div></td>
                              <td className="p-3 text-center text-xs tabular-nums">{r.stoneDust.qty || "—"}<div className="text-2xs text-muted-foreground">{r.stoneDust.qty ? formatCurrency(r.stoneDust.cost) : ""}</div></td>
                              <td className="p-3 text-center text-xs tabular-nums">{r.electricity.qty || "—"}<div className="text-2xs text-muted-foreground">{r.electricity.qty ? formatCurrency(r.electricity.cost) : ""}</div></td>
                              <td className="p-3 text-right tabular-nums border-l border-border/70">{formatCurrency(r.materialCost)}</td>
                              <td className="p-3 text-right tabular-nums">{formatCurrency(r.labourCost)}</td>
                              <td className="p-3 text-right tabular-nums text-amber-700">{formatCurrency(r.transportCost)}</td>
                              <td className="p-3 text-right tabular-nums">{r.otherMaterialCost ? formatCurrency(r.otherMaterialCost) : "—"}</td>
                              <td className="p-3 text-right tabular-nums border-l border-border/70">{formatCurrency(r.rentShare)}</td>
                              <td className="p-3 text-right tabular-nums">{formatCurrency(r.emiShare)}</td>
                              <td className="p-3 text-right tabular-nums">{r.fixedCostsShare ? formatCurrency(r.fixedCostsShare) : "—"}</td>
                              <td className="p-3 text-right font-semibold tabular-nums border-l border-border/70">{formatCurrency(r.dailyTotal)}</td>
                              <td className="p-3 text-right font-semibold tabular-nums text-emerald-700 border-l border-border/70">{formatCurrency(r.costPerUnit)}</td>
                              <td className="p-3 text-right tabular-nums text-muted-foreground">{r.units > 0 ? formatCurrency(round2((r.dailyTotal - r.rentShare - r.emiShare - r.fixedCostsShare) / r.units)) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 bg-muted/50 font-semibold">
                            <td className="p-3 text-xs uppercase tracking-wider text-muted-foreground">Total</td>
                            <td className="p-3 text-right tabular-nums">{units.toLocaleString()}</td>
                            <td className="p-3 text-center text-xs tabular-nums">{t?.cementQty || "—"}</td>
                            <td className="p-3 text-center text-xs tabular-nums">{t?.hardenerQty || "—"}</td>
                            <td className="p-3 text-center text-xs tabular-nums">{t?.flyAshQty || "—"}</td>
                            <td className="p-3 text-center text-xs tabular-nums">{t?.stoneDustQty || "—"}</td>
                            <td className="p-3 text-center text-xs tabular-nums">{t?.electricityQty || "—"}</td>
                            <td className="p-3 text-right tabular-nums border-l border-border/70">{formatCurrency(t?.materialCost || 0)}</td>
                            <td className="p-3 text-right tabular-nums">{formatCurrency(t?.labourCost || 0)}</td>
                            <td className="p-3 text-right tabular-nums text-amber-700">{formatCurrency(t?.transportCost || 0)}</td>
                            <td className="p-3 text-right tabular-nums">{formatCurrency(t?.otherMaterialCost || 0)}</td>
                            <td className="p-3 text-right tabular-nums border-l border-border/70">{formatCurrency(t?.rentShare || 0)}</td>
                            <td className="p-3 text-right tabular-nums">{formatCurrency(t?.emiShare || 0)}</td>
                            <td className="p-3 text-right tabular-nums">{t?.fixedCostsShare ? formatCurrency(t.fixedCostsShare) : "—"}</td>
                            <td className="p-3 text-right tabular-nums border-l border-border/70">{formatCurrency(t?.dailyTotal || 0)}</td>
                            <td className="p-3 text-right tabular-nums text-emerald-700 border-l border-border/70">{formatCurrency(t?.costPerUnit || 0)}</td>
                            <td className="p-3 text-right tabular-nums text-muted-foreground">{units > 0 ? formatCurrency(round2(varTotal / units)) : "—"}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                  <p className="mt-3 flex items-start gap-1.5 text-2xs text-muted-foreground">
                    <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Range: {report.daysInRange} days · {report.workingDayCount} working days (excl. Sundays
                      {report.shutdownCount > 0 ? ` + ${report.shutdownCount} shutdown` : ""}) · rent {formatCurrency(report.landRentMonthly)}/mo
                      {report.rent.source === "EXPECTED" ? " (expected)" : ""} and EMI {report.emi.source === "EXPECTED" ? "(expected) " : ""}{formatCurrency(report.emi.amount)}
                      {report.fixedCosts.amount > 0 ? ` and extra fixed ${formatCurrency(report.fixedCosts.amount)}/mo` : ""}
                      {" "}÷ days · transport: 1500-brick vehicle, {report.transport.trips} trip{report.transport.trips !== 1 ? "s" : ""} × {formatCurrency(report.transport.feePerTrip)} = {formatCurrency(report.transport.cost)} (fee editable per day on the Daily Cost Sheet)
                    </span>
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
