"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { Search, Loader2, Calculator, Trash2, Zap, Landmark, ShieldAlert } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { calculateGross } from "@/lib/payroll-utils"
import {
  createLabourPayment,
  getLabourPayments,
  getWorkerAttendanceForPeriod,
  deleteLabourPayment,
} from "@/actions/labour"
import { FUNDED_BY_OPTIONS, PAYMENT_MODES } from "@/config/constants"
import { EmptyState } from "@/components/ui/empty-state"
import { useCan } from "@/hooks/use-current-role"
import type { Worker } from "./types"

import { hasPerm } from "@/hooks/use-current-role"
type PayInfo = Awaited<ReturnType<typeof getWorkerAttendanceForPeriod>>
type LabourPayment = Awaited<ReturnType<typeof getLabourPayments>>[number]

function todayKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function weekAgoKey() {
  const d = new Date()
  d.setDate(d.getDate() - 7)
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

export function PaymentsTab({ workers, permissions }: { workers: Worker[]; permissions: string[] }) {
  const router = useRouter()
  const canDelete = useCan("deleteAny")
  const activeWorkers = workers.filter((w) => w.active)

  // ─── Single payment ────────────────────────────
  const [payWorkerId, setPayWorkerId] = useState("")
  const [payStart, setPayStart] = useState("")
  const [payEnd, setPayEnd] = useState("")
  const [payInfo, setPayInfo] = useState<PayInfo | null>(null)
  const [calcLoading, setCalcLoading] = useState(false)
  const [rate, setRate] = useState(0)
  const [gross, setGross] = useState(0)
  const [recovery, setRecovery] = useState(0)
  const [deductions, setDeductions] = useState(0)
  const [deductionNotes, setDeductionNotes] = useState("")
  const [payDate, setPayDate] = useState(todayKey())
  const [payMode, setPayMode] = useState("CASH")
  const [payFundedBy, setPayFundedBy] = useState("Vishnu Enterprise")
  const [payNotes, setPayNotes] = useState("")
  const [paySubmitting, setPaySubmitting] = useState(false)

  // ─── Batch payment ─────────────────────────────
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchStart, setBatchStart] = useState(weekAgoKey())
  const [batchEnd, setBatchEnd] = useState(todayKey())
  const [batchDate, setBatchDate] = useState(todayKey())
  const [batchMode, setBatchMode] = useState("CASH")
  const [batchFundedBy, setBatchFundedBy] = useState("Vishnu Enterprise")
  const [batchRows, setBatchRows] = useState<
    {
      workerId: string
      name: string
      wageType: string
      paidDays: number
      workingDays: number
      gross: number
      outstanding: number
      selected: boolean
      recovery: number
      deductions: number
      paidOn: string | null
    }[]
  >([])
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchSubmitting, setBatchSubmitting] = useState(false)

  // ─── History ───────────────────────────────────
  const [allPayments, setAllPayments] = useState<LabourPayment[]>([])
  const [paySearch, setPaySearch] = useState("")

  const loadPayments = useCallback(async () => {
    setAllPayments(await getLabourPayments())
  }, [])

  useEffect(() => {
    loadPayments()
  }, [loadPayments])

  async function loadPayInfo() {
    if (!payWorkerId || !payStart || !payEnd) return
    setCalcLoading(true)
    try {
      const result = await getWorkerAttendanceForPeriod(payWorkerId, payStart, payEnd)
      if (!result.worker) {
        toast.error("Worker not found")
        return
      }
      setPayInfo(result)
      setRate(result.rate)
      setGross(result.gross)
      setRecovery(round2(Math.min(result.outstandingAdvance, result.gross)))
      setDeductions(0)
      setDeductionNotes("")
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setCalcLoading(false)
    }
  }

  function handleRateChange(v: number) {
    setRate(v)
    if (!payInfo?.worker) return
    const newGross = calculateGross(
      payInfo.worker.wageType,
      payInfo.worker.wageType === "DAILY" ? v : payInfo.worker.dailyWage,
      payInfo.worker.wageType === "FIXED" ? v : payInfo.worker.fixedSalary,
      payInfo.paidDays,
      payInfo.workingDayCount
    )
    setGross(newGross)
    setRecovery((prev) => round2(Math.min(prev, newGross)))
  }

  const net = round2(gross - recovery - deductions)

  async function handlePaySubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!payInfo?.worker) return
    setPaySubmitting(true)
    try {
      await createLabourPayment({
        workerId: payInfo.worker.id,
        periodStart: payStart,
        periodEnd: payEnd,
        totalDays: payInfo.paidDays,
        rate,
        amount: gross,
        advanceRecovered: recovery,
        otherDeductions: deductions,
        deductionNotes,
        payCycle: payInfo.worker.payCycle || "WEEKLY",
        paymentDate: payDate,
        paymentMode: payMode,
        fundedBy: payFundedBy,
        notes: payNotes,
      })
      toast.success(`Payment of ${formatCurrency(net)} recorded`)
      loadPayments()
      setPayWorkerId("")
      setPayStart("")
      setPayEnd("")
      setPayInfo(null)
      setRate(0)
      setGross(0)
      setRecovery(0)
      setDeductions(0)
      setDeductionNotes("")
      setPayNotes("")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setPaySubmitting(false)
    }
  }

  async function previewBatch() {
    if (!batchStart || !batchEnd) return
    setBatchLoading(true)
    try {
      const rows = await Promise.all(
        activeWorkers.map(async (w) => {
          const r = await getWorkerAttendanceForPeriod(w.id, batchStart, batchEnd)
          const recovery = round2(Math.min(r.outstandingAdvance, r.gross))
          const paidOn = r.overlapPayments[0] ? formatDate(r.overlapPayments[0].paymentDate) : null
          return {
            workerId: w.id,
            name: w.name,
            wageType: w.wageType,
            paidDays: r.paidDays,
            workingDays: r.workingDayCount,
            gross: r.gross,
            outstanding: r.outstandingAdvance,
            selected: r.gross > 0 && paidOn === null,
            recovery,
            deductions: 0,
            paidOn,
          }
        })
      )
      setBatchRows(rows)
      setBatchOpen(true)
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setBatchLoading(false)
    }
  }

  async function paySelected() {
    const selected = batchRows.filter((r) => r.selected && r.gross > 0)
    if (selected.length === 0) {
      toast.error("No workers selected")
      return
    }
    setBatchSubmitting(true)
    let done = 0
    const skipped: string[] = []
    try {
      for (const r of selected) {
        try {
          await createLabourPayment({
            workerId: r.workerId,
            periodStart: batchStart,
            periodEnd: batchEnd,
            totalDays: r.paidDays,
            rate: r.wageType === "DAILY" ? r.gross / (r.paidDays || 1) : r.gross,
            amount: r.gross,
            advanceRecovered: r.recovery,
            otherDeductions: r.deductions,
            payCycle: "WEEKLY",
            paymentDate: batchDate,
            paymentMode: batchMode,
            fundedBy: batchFundedBy,
          })
          done++
        } catch (error: any) {
          skipped.push(r.name)
        }
      }
      toast.success(
        `${done} payment${done > 1 ? "s" : ""} recorded` +
          (skipped.length > 0 ? ` — ${skipped.length} skipped (already paid): ${skipped.join(", ")}` : "")
      )
      setBatchOpen(false)
      setBatchRows([])
      loadPayments()
      router.refresh()
    } catch (error: any) {
      toast.error(`${error.message || "Failed"} (${done} of ${selected.length} recorded)`)
    } finally {
      setBatchSubmitting(false)
    }
  }

  function updateBatchRow(workerId: string, patch: Partial<(typeof batchRows)[number]>) {
    setBatchRows((prev) => prev.map((r) => (r.workerId === workerId ? { ...r, ...patch } : r)))
  }

  const filteredPayments = allPayments.filter((p) => !paySearch || p.worker.name.toLowerCase().includes(paySearch.toLowerCase()))

  async function handleDeletePayment(id: string) {
    try {
      await deleteLabourPayment(id)
      toast.success("Payment deleted")
      loadPayments()
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* ─── Single payment ─────────────────────── */}
        {hasPerm(permissions, "labour.write") && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2"><Calculator className="h-4 w-4" />Record Payment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium">Worker</label>
              <Select value={payWorkerId} onValueChange={(v) => { setPayWorkerId(v ?? ""); setPayInfo(null) }}>
                <SelectTrigger><SelectValue placeholder="Select worker" /></SelectTrigger>
                <SelectContent>
                  {activeWorkers.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {w.name} ({w.type}) — {w.payCycle === "MONTHLY" ? "Monthly" : "Weekly"} — {w.wageType === "DAILY" ? `₹${w.dailyWage}/day` : `₹${w.fixedSalary}/mo`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium">Period From</label>
                <Input type="date" value={payStart} onChange={(e) => setPayStart(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Period To</label>
                <Input type="date" value={payEnd} onChange={(e) => setPayEnd(e.target.value)} />
              </div>
            </div>
            <Button onClick={loadPayInfo} variant="outline" size="sm" disabled={!payWorkerId || !payStart || !payEnd || calcLoading}>
              {calcLoading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Calculating...</> : "Calculate"}
            </Button>

            {payInfo && payInfo.worker && (
              <form onSubmit={handlePaySubmit} className="space-y-4 pt-2 border-t">
                {payInfo.overlapPayments.length > 0 && (
                  <div className="rounded-lg border border-red-500/30 bg-red-50 dark:bg-red-950/20 p-3 text-xs text-red-700 dark:text-red-400 space-y-1.5">
                    <p className="font-medium flex items-center gap-1.5">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {payInfo.worker.name} is already paid for this period — payment is blocked
                    </p>
                    {payInfo.overlapPayments.map((p) => (
                      <p key={p.id} className="pl-5">
                        {formatCurrency(p.netAmount)} for {formatDate(p.periodStart)} — {formatDate(p.periodEnd)} on {formatDate(p.paymentDate)} ({p.paymentMode})
                      </p>
                    ))}
                    <p className="pl-5 text-2xs">Delete that payment first to re-pay this period (owner only).</p>
                  </div>
                )}
                <div className="rounded-lg bg-muted/30 p-3 space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Present / Half / Paid days</span>
                    <span>{payInfo.presentDays} / {payInfo.halfDays} / <b>{payInfo.paidDays}</b></span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Working days (excl. Sun & shutdown)</span>
                    <span>{payInfo.workingDayCount}</span>
                  </div>
                  {payInfo.excludedDays.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {payInfo.excludedDays.map((d) => (
                        <span key={d.date} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-2xs text-amber-700">
                          <Zap className="h-2.5 w-2.5" />{d.date}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex justify-between font-medium border-t pt-1.5">
                    <span className="text-muted-foreground">Wage rate</span>
                    <span>{formatCurrency(rate)}{payInfo.worker.wageType === "DAILY" ? "/day" : "/mo"}</span>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium">Rate (editable)</label>
                  <Input type="number" step="0.01" value={rate} onChange={(e) => handleRateChange(parseFloat(e.target.value) || 0)} />
                </div>

                <div className="rounded-lg bg-primary/5 p-3 flex justify-between items-center">
                  <span className="font-semibold text-sm">Gross Wages</span>
                  <span className="text-lg font-bold">{formatCurrency(gross)}</span>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-amber-800 font-medium">Outstanding Advance</span>
                    <span className="font-bold text-amber-700">{formatCurrency(payInfo.outstandingAdvance)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Advance Recovery</label>
                      <Input type="number" step="0.01" min={0} max={gross} value={recovery} onChange={(e) => setRecovery(Math.min(round2(parseFloat(e.target.value) || 0), gross))} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Other Deductions (damages etc.)</label>
                      <Input type="number" step="0.01" min={0} value={deductions} onChange={(e) => setDeductions(round2(parseFloat(e.target.value) || 0))} />
                    </div>
                  </div>
                  {deductions > 0 && (
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Deduction Reason</label>
                      <Input value={deductionNotes} onChange={(e) => setDeductionNotes(e.target.value)} placeholder="e.g. damaged goods" />
                    </div>
                  )}
                </div>

                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex justify-between items-center">
                  <span className="font-semibold text-sm text-emerald-800">Net Amount (to pay)</span>
                  <span className="text-xl font-bold text-emerald-700">{formatCurrency(net)}</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-sm font-medium">Payment Date</label>
                    <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
                  </div>
                  <div>
                    <label className="text-sm font-medium">Payment Mode</label>
                    <Select value={payMode} onValueChange={(v) => setPayMode(v ?? "CASH")}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(PAYMENT_MODES).map(([key, val]) => (
                          <SelectItem key={key} value={key}>{val}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">Funded By</label>
                  <Select value={payFundedBy} onValueChange={(v) => setPayFundedBy(v ?? "Vishnu Enterprise")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FUNDED_BY_OPTIONS.map((name) => (
                        <SelectItem key={name} value={name}>{name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-2xs text-muted-foreground mt-1">
                    {payFundedBy === "Vishnu Enterprise"
                      ? "Vishnu Enterprise = company bank — deducted from bank balance and counted as an expense."
                      : `Expense funded by ${payFundedBy} — recorded as an expense, no bank debit.`}
                  </p>
                </div>
                <div>
                  <label className="text-sm font-medium">Notes</label>
                  <Textarea value={payNotes} onChange={(e) => setPayNotes(e.target.value)} />
                </div>
                <Button type="submit" disabled={paySubmitting || net < 0 || payInfo.overlapPayments.length > 0} className="w-full">
                  {paySubmitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Recording...</> : `Record Payment — ${formatCurrency(net)}`}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        )}

        {/* ─── Batch payment ──────────────────────── */}
        {hasPerm(permissions, "labour.write") && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2"><Landmark className="h-4 w-4" />Batch Pay</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Select a period once, review every worker&apos;s calculated pay, then pay all selected workers in one go.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-sm font-medium">Period From</label>
                <Input type="date" value={batchStart} onChange={(e) => setBatchStart(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Period To</label>
                <Input type="date" value={batchEnd} onChange={(e) => setBatchEnd(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Payment Date</label>
                <Input type="date" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium">Payment Mode</label>
                <Select value={batchMode} onValueChange={(v) => setBatchMode(v ?? "CASH")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PAYMENT_MODES).map(([key, val]) => (
                      <SelectItem key={key} value={key}>{val}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <label className="text-sm font-medium">Funded By</label>
                <Select value={batchFundedBy} onValueChange={(v) => setBatchFundedBy(v ?? "Vishnu Enterprise")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FUNDED_BY_OPTIONS.map((name) => (
                      <SelectItem key={name} value={name}>{name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-2xs text-muted-foreground mt-1">
                  {batchFundedBy === "Vishnu Enterprise"
                    ? "Vishnu Enterprise = company bank — deducted from bank balance and counted as an expense."
                    : `Expenses funded by ${batchFundedBy} — recorded as expenses, no bank debit.`}
                </p>
              </div>
            </div>
            <Button onClick={previewBatch} variant="outline" disabled={!batchStart || !batchEnd || batchLoading || activeWorkers.length === 0}>
              {batchLoading ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Calculating all...</> : "Preview All Workers"}
            </Button>

            {batchOpen && (
              <div className="space-y-3">
                <div className="rounded-lg border overflow-hidden">
                  <div className="max-h-80 overflow-auto">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-muted/50">
                        <tr>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-left"><input type="checkbox" className="ml-1" checked={batchRows.length > 0 && batchRows.every((r) => r.selected || r.gross <= 0 || r.paidOn !== null)} onChange={(e) => setBatchRows((prev) => prev.map((r) => ({ ...r, selected: e.target.checked && r.gross > 0 && r.paidOn === null })))} /></th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-left">Worker</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Days</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Gross</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-center">Adv.</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-center">Ded.</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchRows.map((r) => {
                          const net = round2(r.gross - r.recovery - r.deductions)
                          const blocked = r.gross <= 0 || r.paidOn !== null
                          return (
                            <tr key={r.workerId} className="border-t">
                              <td className="p-2"><input type="checkbox" checked={r.selected} disabled={blocked} onChange={(e) => updateBatchRow(r.workerId, { selected: e.target.checked })} /></td>
                              <td className="p-2">
                                <div className="font-medium">{r.name}</div>
                                <div className="text-2xs text-muted-foreground">
                                  {r.wageType === "DAILY" ? "Daily" : "Fixed"} · o/s adv {formatCurrency(r.outstanding)}
                                  {r.paidOn && <span className="text-red-600 font-medium"> · paid {r.paidOn}</span>}
                                </div>
                              </td>
                              <td className="p-2 text-right">{r.paidDays}</td>
                              <td className="p-2 text-right font-medium">{formatCurrency(r.gross)}</td>
                              <td className="p-2 w-20">
                                <Input type="number" step="0.01" min={0} max={r.gross} value={r.recovery} disabled={blocked}
                                  onChange={(e) => updateBatchRow(r.workerId, { recovery: Math.min(round2(parseFloat(e.target.value) || 0), r.gross) })} className="h-7 text-xs text-center" />
                              </td>
                              <td className="p-2 w-20">
                                <Input type="number" step="0.01" min={0} value={r.deductions} disabled={blocked}
                                  onChange={(e) => updateBatchRow(r.workerId, { deductions: round2(parseFloat(e.target.value) || 0) })} className="h-7 text-xs text-center" />
                              </td>
                              <td className="p-2 text-right font-semibold text-emerald-700">{formatCurrency(net)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                <Button onClick={paySelected} disabled={batchSubmitting} className="w-full">
                  {batchSubmitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Recording...</> : `Pay Selected (${batchRows.filter((r) => r.selected && r.gross > 0 && r.paidOn === null).length})`}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Search className="h-4 w-4" />Payment History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search by worker..." value={paySearch} onChange={(e) => setPaySearch(e.target.value)} className="pl-8" />
          </div>
          {filteredPayments.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No payments recorded"
              description="Record a single or batch payment to see it here"
            />
          ) : (
            <div className="rounded-lg border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Worker</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Period</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Days</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Gross</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Advance</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Deduct</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Net</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Funded By</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayments.map((p) => (
                      <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="p-2.5 text-muted-foreground">{formatDate(p.paymentDate)}</td>
                        <td className="p-2.5 font-medium">{p.worker.name}</td>
                        <td className="p-2.5 text-muted-foreground text-xs">{formatDate(p.periodStart)} — {formatDate(p.periodEnd)}</td>
                        <td className="p-2.5 text-right">{p.totalDays}</td>
                        <td className="p-2.5 text-right">{formatCurrency(p.amount)}</td>
                        <td className="p-2.5 text-right">
                          {p.advanceRecovered > 0 ? <Badge variant="outline" className="text-2xs text-amber-600">{formatCurrency(p.advanceRecovered)}</Badge> : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="p-2.5 text-right">
                          {p.otherDeductions > 0 ? <Badge variant="outline" className="text-2xs text-red-500">{formatCurrency(p.otherDeductions)}</Badge> : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="p-2.5 text-right font-semibold">{formatCurrency(p.netAmount)}</td>
                        <td className="p-2.5 text-muted-foreground text-xs">{p.fundedBy}</td>
                        <td className="p-2.5 text-right">
                          {canDelete && (
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDeletePayment(p.id)} title="Delete payment (owner)">
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
