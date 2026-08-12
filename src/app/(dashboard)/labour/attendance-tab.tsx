"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { CalendarDays, Check, CheckCircle2, Copy, Zap, ZapOff, Loader2, ChevronRight } from "lucide-react"
import {
  getAttendance,
  bulkMarkAttendance,
  getMonthAttendance,
  getWorkerAttendanceMonth,
  getShutdownDays,
  markShutdownDay,
  deleteShutdownDay,
} from "@/actions/labour"
import { cn, formatCurrency } from "@/lib/utils"
import { EmptyState } from "@/components/ui/empty-state"
import type { AttendanceRow } from "./types"

import { hasPerm } from "@/hooks/use-current-role"
const STATUSES = [
  { value: "PRESENT", label: "Present", active: "bg-emerald-500 text-white border-emerald-500", idle: "text-emerald-600 border-emerald-300 hover:bg-emerald-50", dot: "bg-emerald-500" },
  { value: "HALF_DAY", label: "Half", active: "bg-amber-500 text-white border-amber-500", idle: "text-amber-600 border-amber-300 hover:bg-amber-50", dot: "bg-amber-500" },
  { value: "ABSENT", label: "Absent", active: "bg-red-500 text-white border-red-500", idle: "text-red-600 border-red-300 hover:bg-red-50", dot: "bg-red-500" },
] as const

const DOW_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function todayKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function thisMonthKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
}

function keyPlusDays(key: string, days: number) {
  const d = new Date(key + "T00:00:00.000Z")
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function AttendanceTab({ permissions }: { permissions: string[] }) {
  const router = useRouter()
  const [view, setView] = useState<"day" | "month">("day")

  // Day view
  const [dayDate, setDayDate] = useState(todayKey())
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [shutdownDay, setShutdownDay] = useState<{ id: string; reason: string | null } | null>(null)

  // Month view
  const [monthKey, setMonthKey] = useState(thisMonthKey())
  const [monthData, setMonthData] = useState<Awaited<ReturnType<typeof getMonthAttendance>> | null>(null)

  // Shutdown dialog
  const [shutdownDialogOpen, setShutdownDialogOpen] = useState(false)
  const [shutdownReason, setShutdownReason] = useState("Power outage")

  // Day detail dialog (from month view)
  const [detailDate, setDetailDate] = useState<string | null>(null)
  const [detailRows, setDetailRows] = useState<AttendanceRow[]>([])
  const [detailShutdown, setDetailShutdown] = useState<{ id: string; reason: string | null } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Worker attendance detail dialog
  const [workerDetail, setWorkerDetail] = useState<{ workerId: string; workerName: string } | null>(null)
  const [workerMonth, setWorkerMonth] = useState(thisMonthKey())
  const [workerMonthData, setWorkerMonthData] = useState<Awaited<ReturnType<typeof getWorkerAttendanceMonth>> | null>(null)
  const [workerDetailLoading, setWorkerDetailLoading] = useState(false)

  const loadDay = useCallback(async (date: string) => {
    setLoading(true)
    try {
      const [attRows, shutdowns] = await Promise.all([getAttendance(date), getShutdownDays(date, date)])
      setRows(attRows)
      setShutdownDay(shutdowns[0] || null)
    } catch (error: any) {
      toast.error(error.message || "Failed to load attendance")
    } finally {
      setLoading(false)
    }
  }, [])

  const loadMonth = useCallback(async (key: string) => {
    const [y, m] = key.split("-").map(Number)
    try {
      const data = await getMonthAttendance(y, m)
      setMonthData(data)
    } catch (error: any) {
      toast.error(error.message || "Failed to load month")
    }
  }, [])

  useEffect(() => {
    if (view === "day") loadDay(dayDate)
  }, [view, dayDate, loadDay])

  useEffect(() => {
    if (view === "month") loadMonth(monthKey)
  }, [view, monthKey, loadMonth])

  function setStatus(workerId: string, status: string) {
    setRows((prev) => prev.map((r) => (r.workerId === workerId ? { ...r, status: r.status === status ? null : status } : r)))
  }

  function setDetailStatus(workerId: string, status: string) {
    setDetailRows((prev) => prev.map((r) => (r.workerId === workerId ? { ...r, status: r.status === status ? null : status } : r)))
  }

  async function saveDay(date: string, targetRows: AttendanceRow[], after?: () => void) {
    setSaving(true)
    try {
      const records = targetRows.map((r) => ({ workerId: r.workerId, status: r.status || "UNSET" }))
      await bulkMarkAttendance(date, records)
      toast.success("Attendance saved")
      after?.()
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save")
    } finally {
      setSaving(false)
    }
  }

  async function copyYesterday() {
    const yesterday = keyPlusDays(dayDate, -1)
    try {
      const [yRows, shutdowns] = await Promise.all([getAttendance(yesterday), getShutdownDays(yesterday, yesterday)])
      if (shutdowns.length > 0) {
        toast.info("Yesterday was a shutdown day — nothing copied")
        return
      }
      const map = new Map(yRows.map((r) => [r.workerId, r.status]))
      setRows((prev) => prev.map((r) => ({ ...r, status: map.get(r.workerId) || null })))
      toast.success("Copied from yesterday")
    } catch (error: any) {
      toast.error(error.message || "Failed to copy")
    }
  }

  function markAllPresent() {
    setRows((prev) => prev.map((r) => ({ ...r, status: "PRESENT" })))
  }

  async function handleMarkShutdown(date: string) {
    try {
      await markShutdownDay(date, shutdownReason)
      toast.success("Shutdown day marked")
      setShutdownDialogOpen(false)
      loadDay(date)
      if (view === "month") loadMonth(monthKey)
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  async function handleRemoveShutdown(date: string, id: string) {
    try {
      await deleteShutdownDay(id)
      toast.success("Shutdown removed")
      setShutdownDay(null)
      setDetailShutdown(null)
      if (view === "month") loadMonth(monthKey)
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  function openDayDetail(date: string) {
    setDetailDate(date)
    setDetailLoading(true)
    setDetailShutdown(null)
    Promise.all([getAttendance(date), getShutdownDays(date, date)])
      .then(([attRows, shutdowns]) => {
        setDetailRows(attRows)
        setDetailShutdown(shutdowns[0] || null)
      })
      .catch((error: any) => toast.error(error.message || "Failed"))
      .finally(() => setDetailLoading(false))
  }

  async function loadWorkerMonthData(workerId: string, monthKey: string) {
    const [y, m] = monthKey.split("-").map(Number)
    setWorkerDetailLoading(true)
    try {
      setWorkerMonthData(await getWorkerAttendanceMonth(workerId, y, m))
    } catch (error: any) {
      toast.error(error.message || "Failed to load worker details")
    } finally {
      setWorkerDetailLoading(false)
    }
  }

  function openWorkerDetail(workerId: string, workerName: string, monthKey: string) {
    setWorkerDetail({ workerId, workerName })
    setWorkerMonth(monthKey)
    loadWorkerMonthData(workerId, monthKey)
  }

  const summary = {
    present: rows.filter((r) => r.status === "PRESENT").length,
    half: rows.filter((r) => r.status === "HALF_DAY").length,
    absent: rows.filter((r) => r.status === "ABSENT").length,
    unmarked: rows.filter((r) => !r.status).length,
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg border bg-muted/30 p-1">
          {(["day", "month"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                "px-4 py-1.5 rounded-md text-sm font-medium transition-all capitalize",
                view === v ? "bg-card shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {v === "day" ? "Daily" : "Monthly"}
            </button>
          ))}
        </div>
      </div>

      {/* ─── DAY VIEW ─────────────────────────────── */}
      {view === "day" && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Date</label>
              <Input type="date" value={dayDate} onChange={(e) => setDayDate(e.target.value)} className="w-44" />
            </div>
            <Button onClick={() => loadDay(dayDate)} variant="outline" disabled={loading}>
              {loading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Loading...</> : "Load"}
            </Button>
            {hasPerm(permissions, "labour.write") && <>
            <Button onClick={markAllPresent} variant="outline" disabled={loading || rows.length === 0}>
              <CheckCircle2 className="h-4 w-4 mr-2 text-emerald-500" />All Present
            </Button>
            <Button onClick={copyYesterday} variant="outline" disabled={loading || rows.length === 0}>
              <Copy className="h-4 w-4 mr-2" />Copy Yesterday
            </Button>
            <Button onClick={() => setShutdownDialogOpen(true)} variant="outline" className="text-amber-600 border-amber-300 hover:bg-amber-50" disabled={loading || !!shutdownDay}>
              <Zap className="h-4 w-4 mr-2" />Factory Shutdown
            </Button>
            <Button onClick={() => saveDay(dayDate, rows)} disabled={saving || loading || rows.length === 0}>
              {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : <><Check className="h-4 w-4 mr-2" />Save Attendance</>}
            </Button>
            </>}
            
          </div>

          {shutdownDay && (
            <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
              <div className="flex items-center gap-2 text-sm text-amber-800">
                <ZapOff className="h-4 w-4" />
                <span className="font-medium">Factory shutdown day</span>
                {shutdownDay.reason && <span>— {shutdownDay.reason}</span>}
                <span className="text-xs text-amber-600">(no one works, salary excluded)</span>
              </div>
              <Button size="sm" variant="outline" className="border-amber-300 text-amber-700" onClick={() => handleRemoveShutdown(dayDate, shutdownDay.id)}>
                Remove
              </Button>
            </div>
          )}

          {rows.length === 0 ? (
            <div className="rounded-xl border bg-card shadow-sm">
              <EmptyState
                icon={CalendarDays}
                title="No active workers"
                description="Add workers first to mark attendance"
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700"><b>{summary.present}</b> present</span>
                <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-700"><b>{summary.half}</b> half</span>
                <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-red-700"><b>{summary.absent}</b> absent</span>
                <span className="rounded-full bg-muted border px-2.5 py-1"><b>{summary.unmarked}</b> not marked</span>
              </div>

              <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Name</th>
                        <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Type</th>
                        <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Wage</th>
                        <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                        <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr
                          key={r.workerId}
                          onClick={() => openWorkerDetail(r.workerId, r.workerName, dayDate.slice(0, 7))}
                          className="border-b last:border-0 cursor-pointer hover:bg-primary/5 transition-colors group"
                        >
                          <td className="p-3 font-medium">{r.workerName}</td>
                          <td className="p-3">
                            <span className="text-xs text-muted-foreground">{r.workerType === "OPERATOR" ? "Operator" : "Labour"}</span>
                          </td>
                          <td className="p-3 text-sm text-muted-foreground">
                            {r.wageType === "DAILY" ? "Daily" : "Fixed"}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                              {STATUSES.map((s) => (
                                <button
                                  key={s.value}
                                  onClick={() => setStatus(r.workerId, s.value)}
                                  className={cn(
                                    "rounded-md border px-3 py-1 text-xs font-medium transition-all",
                                    r.status === s.value ? s.active : s.idle
                                  )}
                                >
                                  {s.label}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <ChevronRight className="h-4 w-4 ml-auto text-muted-foreground/50 group-hover:text-primary transition-colors" />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* ─── MONTH VIEW ────────────────────────────── */}
      {view === "month" && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Month</label>
              <Input type="month" value={monthKey} onChange={(e) => setMonthKey(e.target.value)} className="w-44" />
            </div>
            <Button onClick={() => loadMonth(monthKey)} variant="outline">
              <Loader2 className="h-4 w-4 mr-2" />Refresh
            </Button>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Present</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Half</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-500" />Absent</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-gray-400" />Not marked</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" />Sunday (off)</span>
            <span className="flex items-center gap-1.5"><Zap className="h-3 w-3 text-amber-500" />Shutdown</span>
          </div>

          {!monthData ? (
            <div className="rounded-xl border bg-card py-12 text-center shadow-sm">
              <Loader2 className="h-8 w-8 mx-auto mb-3 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-7 gap-1.5">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div key={d} className="text-center text-2xs font-medium text-muted-foreground uppercase py-1">{d}</div>
                ))}
                {(() => {
                  const [y, m] = monthKey.split("-").map(Number)
                  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
                  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
                  const cells: (string | null)[] = [
                    ...Array.from({ length: firstDow }, () => null),
                    ...Array.from({ length: daysInMonth }, (_, i) => String(i + 1).padStart(2, "0")),
                  ]
                  return cells.map((day, i) => {
                    if (!day) return <div key={`empty-${i}`} />
                    const dateKey = `${monthKey}-${day}`
                    const counts = monthData.days.reduce(
                      (acc, w) => {
                        const s = w.statuses[i - firstDow]
                        if (s === "PRESENT") acc.p++
                        else if (s === "HALF_DAY") acc.h++
                        else if (s === "ABSENT") acc.a++
                        return acc
                      },
                      { p: 0, h: 0, a: 0 }
                    )
                    const shutdown = monthData.shutdowns.find((s) => s.date === dateKey)
                    const isOff = new Date(dateKey + "T00:00:00.000Z").getUTCDay() === 0
                    const isToday = dateKey === todayKey()
                    return (
                      <button
                        key={dateKey}
                        onClick={() => openDayDetail(dateKey)}
                        className={cn(
                          "rounded-lg border p-1.5 text-left transition-all min-h-14 hover:shadow-sm",
                          shutdown
                            ? "bg-amber-50 border-amber-300"
                            : isOff
                              ? "bg-slate-100 border-slate-200"
                              : "bg-card border-border hover:border-primary/40",
                          isToday && "ring-2 ring-primary/50"
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className={cn("text-xs font-medium", shutdown ? "text-amber-700" : isOff ? "text-muted-foreground" : "")}>
                            {Number(day)}
                          </span>
                          {shutdown ? (
                            <span className="text-2xs text-amber-600" title={shutdown.reason || "Shutdown"}>
                              <Zap className="h-3 w-3" /> SHUT
                            </span>
                          ) : isOff ? (
                            <span className="text-2xs uppercase text-muted-foreground">off</span>
                          ) : null}
                        </div>
                        <div className="mt-1 flex gap-1 text-2xs font-medium">
                          {counts.p > 0 && <span className="text-emerald-600">{counts.p}P</span>}
                          {counts.h > 0 && <span className="text-amber-600">{counts.h}H</span>}
                          {counts.a > 0 && <span className="text-red-600">{counts.a}A</span>}
                          {counts.p === 0 && counts.h === 0 && counts.a === 0 && !shutdown && !isOff && (
                            <span className="text-muted-foreground/50">—</span>
                          )}
                        </div>
                      </button>
                    )
                  })
                })()}
              </div>

              {monthData.shutdowns.length > 0 && (
                <div className="rounded-xl border bg-card shadow-sm">
                  <div className="border-b px-4 py-2.5 text-sm font-medium flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-500" /> Shutdown Days
                  </div>
                  <div className="divide-y">
                    {monthData.shutdowns.map((s) => (
                      <div key={s.id} className="flex items-center justify-between px-4 py-2 text-sm">
                        <span className="font-medium">{s.date}</span>
                        <span className="text-muted-foreground">{s.reason || "No reason"}</span>
                        <Button size="sm" variant="ghost" className="h-7 text-destructive" onClick={() => handleRemoveShutdown(s.date, s.id)}>
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ─── Day detail dialog (from month view) ───── */}
      <Dialog open={!!detailDate} onOpenChange={(v) => { if (!v) setDetailDate(null) }}>
        <DialogContent className="sm:max-w-xl p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 to-emerald-500 px-6 pt-6 pb-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <CalendarDays className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-white">Attendance — {detailDate}</DialogTitle>
                <DialogDescription className="text-sm text-emerald-100 mt-0.5">
                  Click status buttons to change, then save
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="px-6 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
            {detailShutdown && (
              <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <span className="flex items-center gap-2">
                  <ZapOff className="h-4 w-4" />
                  Shutdown day{detailShutdown.reason ? ` — ${detailShutdown.reason}` : ""}
                </span>
                <Button size="sm" variant="outline" className="h-7 border-amber-300 text-amber-700" onClick={() => handleRemoveShutdown(detailDate!, detailShutdown.id)}>
                  Remove
                </Button>
              </div>
            )}
            {detailDate && !detailShutdown && (
              <div className="flex items-center justify-between">
                {hasPerm(permissions, "labour.write") && <Button size="sm" variant="outline" className="text-amber-600 border-amber-300 hover:bg-amber-50" onClick={() => setShutdownDialogOpen(true)}>
                  <Zap className="h-3.5 w-3.5 mr-1.5" />Mark Factory Shutdown
                </Button>}
              </div>
            )}
            {detailLoading ? (
              <div className="py-12 text-center"><Loader2 className="h-6 w-6 mx-auto animate-spin text-muted-foreground" /></div>
            ) : (
              <div className="rounded-lg border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody>
                      {detailRows.map((r) => (
                        <tr key={r.workerId} className="border-b last:border-0">
                          <td className="p-2 pl-3 font-medium">{r.workerName}</td>
                          <td className="p-2">
                            <div className="flex justify-end gap-1">
                              {STATUSES.map((s) => (
                                <button
                                  key={s.value}
                                  onClick={() => setDetailStatus(r.workerId, s.value)}
                                  className={cn(
                                    "rounded-md border px-2.5 py-1 text-xs font-medium transition-all",
                                    r.status === s.value ? s.active : s.idle
                                  )}
                                >
                                  {s.label}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="p-2 pr-3 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-muted-foreground"
                              onClick={() => openWorkerDetail(r.workerId, r.workerName, detailDate!.slice(0, 7))}
                            >
                              Details <ChevronRight className="h-3.5 w-3.5 ml-1" />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
          <DialogFooter className="px-6 py-4 border-t bg-muted/30">
            <Button variant="outline" onClick={() => setDetailDate(null)}>Cancel</Button>
            <Button disabled={detailLoading || detailRows.length === 0} onClick={() => saveDay(detailDate!, detailRows, () => { setDetailDate(null); loadMonth(monthKey) })}>
              {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Worker attendance detail dialog ─────── */}
      <Dialog open={!!workerDetail} onOpenChange={(v) => { if (!v) setWorkerDetail(null) }}>
        <DialogContent className="sm:max-w-xl p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-500 px-6 pt-6 pb-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <CalendarDays className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-white">{workerDetail?.workerName}</DialogTitle>
                <DialogDescription className="text-sm text-indigo-100 mt-0.5">
                  Monthly attendance breakdown
                </DialogDescription>
              </div>
            </div>
          </div>
          <div className="px-6 py-4 space-y-4 max-h-[70vh] overflow-y-auto">
            <div className="flex items-end gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Month</label>
                <Input
                  type="month"
                  value={workerMonth}
                  onChange={(e) => {
                    setWorkerMonth(e.target.value)
                    if (workerDetail) loadWorkerMonthData(workerDetail.workerId, e.target.value)
                  }}
                  className="w-44"
                />
              </div>
              {workerMonthData && (
                <div className="text-xs text-muted-foreground pb-1.5">
                  {workerMonthData.worker.type === "OPERATOR" ? "Operator" : "Labour"} ·{" "}
                  {workerMonthData.worker.wageType === "DAILY"
                    ? `${formatCurrency(workerMonthData.worker.dailyWage)}/day`
                    : `${formatCurrency(workerMonthData.worker.fixedSalary)}/mo`}{" "}
                  · {workerMonthData.worker.payCycle === "MONTHLY" ? "Monthly" : "Weekly"} pay
                </div>
              )}
            </div>

            {workerDetailLoading || !workerMonthData ? (
              <div className="py-12 text-center"><Loader2 className="h-6 w-6 mx-auto animate-spin text-muted-foreground" /></div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-emerald-700"><b>{workerMonthData.present}</b> present</span>
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-amber-700"><b>{workerMonthData.half}</b> half</span>
                  <span className="rounded-full bg-red-50 border border-red-200 px-2.5 py-1 text-red-700"><b>{workerMonthData.absent}</b> absent</span>
                  <span className="rounded-full bg-muted border px-2.5 py-1"><b>{workerMonthData.unmarked}</b> not marked</span>
                  <span className="rounded-full bg-primary/5 border border-primary/20 px-2.5 py-1 text-primary"><b>{workerMonthData.paidDays}</b> paid days</span>
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-600"><b>{workerMonthData.workingDayCount}</b> working days</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {workerMonthData.days.map((d) => (
                    <div
                      key={d.date}
                      className={cn(
                        "flex items-center justify-between rounded-lg border px-3 py-1.5 text-sm",
                        d.shutdownReason
                          ? "bg-amber-50 border-amber-200"
                          : d.isOff
                            ? "bg-slate-50 border-slate-200"
                            : "bg-card border-border"
                      )}
                    >
                      <span className="text-muted-foreground text-xs">
                        {DOW_NAMES[d.dow]}, {d.date.slice(8, 10)} {new Date(d.date + "T00:00:00.000Z").toLocaleDateString("en-IN", { month: "short" })}
                      </span>
                      {d.shutdownReason ? (
                        <span className="inline-flex items-center gap-1 text-2xs font-medium text-amber-700" title={d.shutdownReason}>
                          <Zap className="h-3 w-3" /> SHUTDOWN{d.shutdownReason ? `: ${d.shutdownReason.toUpperCase()}` : ""}
                        </span>
                      ) : d.isOff ? (
                        <span className="text-2xs font-medium uppercase text-muted-foreground">Off</span>
                      ) : d.status === "PRESENT" ? (
                        <span className="text-2xs font-semibold uppercase text-emerald-600">Present</span>
                      ) : d.status === "HALF_DAY" ? (
                        <span className="text-2xs font-semibold uppercase text-amber-600">Half day</span>
                      ) : d.status === "ABSENT" ? (
                        <span className="text-2xs font-semibold uppercase text-red-600">Absent</span>
                      ) : (
                        <span className="text-2xs font-medium text-muted-foreground/70">Not marked</span>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <DialogFooter className="px-6 py-4 border-t bg-muted/30">
            <Button variant="outline" onClick={() => setWorkerDetail(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Shutdown dialog ───────────────────────── */}
      <Dialog open={shutdownDialogOpen} onOpenChange={setShutdownDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Mark Factory Shutdown</DialogTitle>
            <DialogDescription>
              {detailDate ? `Mark ${detailDate} as a shutdown day — excluded from all salary calculations.` : `Mark ${dayDate} as a shutdown day — excluded from all salary calculations.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Reason</label>
            <Select value={shutdownReason} onValueChange={(v) => setShutdownReason(v ?? "Power outage")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Power outage">Power outage</SelectItem>
                <SelectItem value="Bad weather">Bad weather</SelectItem>
                <SelectItem value="Machine breakdown">Machine breakdown</SelectItem>
                <SelectItem value="Holiday">Holiday</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShutdownDialogOpen(false)}>Cancel</Button>
            <Button className="bg-amber-500 hover:bg-amber-600 text-white" onClick={() => handleMarkShutdown(detailDate || dayDate)}>
              <Zap className="h-4 w-4 mr-2" />Mark Shutdown
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
