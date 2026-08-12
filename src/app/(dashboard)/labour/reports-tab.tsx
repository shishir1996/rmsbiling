"use client"

import { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { Loader2, Download, Zap, FileBarChart } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { getLabourCostReport, getAttendanceSummaryReport } from "@/actions/labour"

function thisMonthKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
}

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

export function ReportsTab() {
  const [monthKey, setMonthKey] = useState(thisMonthKey())
  const [cost, setCost] = useState<Awaited<ReturnType<typeof getLabourCostReport>> | null>(null)
  const [att, setAtt] = useState<Awaited<ReturnType<typeof getAttendanceSummaryReport>> | null>(null)
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [c, a] = await Promise.all([getLabourCostReport(monthKey), getAttendanceSummaryReport(monthKey)])
      setCost(c)
      setAtt(a)
    } catch (error: any) {
      toast.error(error.message || "Failed to load reports")
    } finally {
      setLoading(false)
    }
  }, [monthKey])

  useEffect(() => {
    load()
  }, [load])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Month</label>
          <Input type="month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className="w-44" />
        </div>
        <Button onClick={load} variant="outline" disabled={loading}>
          {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Loading...</> : "Load"}
        </Button>
      </div>

      {loading || !cost || !att ? (
        <div className="rounded-xl border bg-card py-16 text-center shadow-sm">
          <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading {monthKey} reports...</p>
        </div>
      ) : (
        <>
          {/* ─── Labour cost ───────────────────────── */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2">
                <FileBarChart className="h-4 w-4" />Labour Cost Report — {monthKey}
              </CardTitle>
              <Button size="sm" variant="outline" onClick={() =>
                downloadCsv(
                  `labour_cost_${monthKey}.csv`,
                  ["Worker", "Type", "Payments", "Days", "Gross", "Advances Given", "Advance Recovered", "Deductions", "Net Paid"],
                  cost.rows.map((r) => [r.workerName, r.workerType, r.payments, r.days, r.gross, r.advancesGiven, r.advanceRecovered, r.deductions, r.netPaid])
                )
              }>
                <Download className="h-4 w-4 mr-2" />CSV
              </Button>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Worker</th>
                        <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Type</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Pmts</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Days</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Gross</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Adv. Given</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Adv. Recovered</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Deduct.</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Net Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cost.rows.map((r) => (
                        <tr key={r.workerId} className={`border-b last:border-0 ${!r.active ? "text-muted-foreground" : "hover:bg-muted/30"}`}>
                          <td className="p-2.5 font-medium">{r.workerName}{!r.active && " (inactive)"}</td>
                          <td className="p-2.5">{r.workerType}</td>
                          <td className="p-2.5 text-right">{r.payments}</td>
                          <td className="p-2.5 text-right">{r.days}</td>
                          <td className="p-2.5 text-right">{formatCurrency(r.gross)}</td>
                          <td className="p-2.5 text-right">{r.advancesGiven > 0 ? formatCurrency(r.advancesGiven) : "—"}</td>
                          <td className="p-2.5 text-right">{r.advanceRecovered > 0 ? formatCurrency(r.advanceRecovered) : "—"}</td>
                          <td className="p-2.5 text-right">{r.deductions > 0 ? formatCurrency(r.deductions) : "—"}</td>
                          <td className="p-2.5 text-right font-semibold text-emerald-700">{formatCurrency(r.netPaid)}</td>
                        </tr>
                      ))}
                      <tr className="border-t bg-muted/50 font-semibold">
                        <td className="p-2.5" colSpan={3}>TOTAL</td>
                        <td className="p-2.5 text-right">{cost.totals.days}</td>
                        <td className="p-2.5 text-right">{formatCurrency(cost.totals.gross)}</td>
                        <td className="p-2.5 text-right">{formatCurrency(cost.totals.advancesGiven)}</td>
                        <td className="p-2.5 text-right">{formatCurrency(cost.totals.advanceRecovered)}</td>
                        <td className="p-2.5 text-right">{formatCurrency(cost.totals.deductions)}</td>
                        <td className="p-2.5 text-right text-emerald-700">{formatCurrency(cost.totals.netPaid)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ─── Attendance summary ────────────────── */}
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2">
                <FileBarChart className="h-4 w-4" />Attendance Summary — {monthKey}
              </CardTitle>
              <Button size="sm" variant="outline" onClick={() =>
                downloadCsv(
                  `attendance_${monthKey}.csv`,
                  ["Worker", "Type", "Present", "Half", "Absent", "Paid Days", "Working Days", "Attendance %"],
                  att.rows.map((r) => [r.workerName, r.workerType, r.present, r.half, r.absent, r.paidDays, att.workingDayCount, r.attendancePct])
                )
              }>
                <Download className="h-4 w-4 mr-2" />CSV
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Working days this month: <b>{att.workingDayCount}</b> (Sundays and {att.shutdownCount} shutdown day{att.shutdownCount === 1 ? "" : "s"} excluded)
              </p>
              <div className="rounded-lg border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Worker</th>
                        <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Type</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-emerald-600">Present</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-amber-600">Half</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-red-600">Absent</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Paid Days</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Attendance %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {att.rows.map((r) => (
                        <tr key={r.workerId} className={`border-b last:border-0 ${!r.active ? "text-muted-foreground" : "hover:bg-muted/30"}`}>
                          <td className="p-2.5 font-medium">{r.workerName}{!r.active && " (inactive)"}</td>
                          <td className="p-2.5">{r.workerType}</td>
                          <td className="p-2.5 text-right">{r.present}</td>
                          <td className="p-2.5 text-right">{r.half}</td>
                          <td className="p-2.5 text-right">{r.absent}</td>
                          <td className="p-2.5 text-right font-medium">{r.paidDays}</td>
                          <td className="p-2.5 text-right">
                            <span className={`font-semibold ${r.attendancePct >= 90 ? "text-emerald-600" : r.attendancePct >= 75 ? "text-amber-600" : "text-red-600"}`}>
                              {r.attendancePct}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ─── Shutdown days ─────────────────────── */}
          {att.shutdownCount > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><Zap className="h-4 w-4 text-amber-500" />Shutdown Days — {monthKey}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">These days are excluded from all salary calculations. Manage them in the Attendance tab.</p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
