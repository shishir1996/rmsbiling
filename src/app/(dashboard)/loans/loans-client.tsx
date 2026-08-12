"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Plus,
  Banknote,
  ChevronRight,
  CheckCircle2,
  Circle,
  XCircle,
  Wallet,
  Calendar,
  Clock,
  Trash2,
  ReceiptText,
  TrendingUp,
} from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import {
  createLoan,
  recordEmi,
  deleteBankEmi,
  closeLoan,
  deleteLoan as deleteLoanAction,
} from "@/actions/loans"
import { toast } from "sonner"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

import { hasPerm } from "@/hooks/use-current-role"
type BankEmiExpense = {
  id: string
  date: Date
  amount: number
  description: string | null
  notes: string | null
  loanRepaymentId: string | null
}

type Repayment = {
  id: string
  loanId: string
  monthNumber: number
  dueDate: Date
  paidDate: Date | null
  amount: number
  principal: number
  interest: number
  status: string
}

type Loan = {
  id: string
  disbursementAmount: number
  emiPerMonth: number
  loanType: string
  tenure: number
  startDate: Date
  monthlyRate: number
  totalInterest: number
  status: string
  remarks: string | null
  repayments: Repayment[]
  bankEmiExpenses: BankEmiExpense[]
}

export function LoansClient({ loans, permissions }: { loans: Loan[]; permissions: string[] }) {
  const router = useRouter()
  const recordAnchorRef = useRef<HTMLDivElement | null>(null)

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  const [selected, setSelected] = useState<Loan | null>(null)
  const [deleteLoanTarget, setDeleteLoanTarget] = useState<Loan | null>(null)
  const [deleteEmi, setDeleteEmi] = useState<BankEmiExpense | null>(null)

  // New loan form
  const [loanType, setLoanType] = useState<"FIXED" | "VARIABLE">("FIXED")
  const [disbursementAmount, setDisbursementAmount] = useState(0)
  const [emiPerMonth, setEmiPerMonth] = useState(0)
  const [tenure, setTenure] = useState(0)
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0])
  const [remarks, setRemarks] = useState("")

  // Record EMI form
  const [emiAmount, setEmiAmount] = useState(0)
  const [emiDate, setEmiDate] = useState(new Date().toISOString().split("T")[0])
  const [emiNotes, setEmiNotes] = useState("")

  const totalRepayable = emiPerMonth * tenure
  const estimatedInterest = Math.max(0, totalRepayable - disbursementAmount)

  function resetForm() {
    setLoanType("FIXED")
    setDisbursementAmount(0)
    setEmiPerMonth(0)
    setTenure(0)
    setStartDate(new Date().toISOString().split("T")[0])
    setRemarks("")
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await createLoan({
        disbursementAmount,
        loanType,
        emiPerMonth: loanType === "FIXED" ? emiPerMonth : 0,
        tenure,
        startDate,
        remarks,
      })
      toast.success("Loan created")
      setOpen(false)
      resetForm()
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to create loan")
    } finally {
      setLoading(false)
    }
  }

  function focusRecord(loan: Loan) {
    setEmiAmount(loan.loanType === "FIXED" ? loan.emiPerMonth || 0 : 0)
    setEmiDate(new Date().toISOString().split("T")[0])
    setEmiNotes("")
    requestAnimationFrame(() => recordAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }))
  }

  async function handleRecordEmi(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    setLoading(true)
    try {
      await recordEmi({ loanId: selected.id, amount: emiAmount, date: emiDate, notes: emiNotes })
      toast.success("Bank EMI recorded as expense + bank debit")
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed to record EMI")
    } finally {
      setLoading(false)
    }
  }

  async function handleDeleteEmi() {
    if (!deleteEmi) return
    try {
      await deleteBankEmi(deleteEmi.id)
      toast.success("Bank EMI record removed")
      setDeleteEmi(null)
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed")
    }
  }

  async function handleClose(loanId: string) {
    try {
      await closeLoan(loanId)
      toast.success("Loan closed")
      setSelected(null)
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed")
    }
  }

  async function handleDeleteLoan() {
    if (!deleteLoanTarget) return
    try {
      await deleteLoanAction(deleteLoanTarget.id)
      toast.success("Loan deleted")
      setDeleteLoanTarget(null)
      setSelected(null)
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Failed")
    }
  }

  // ── derived helpers ──
  const paidCount = (loan: Loan) => loan.repayments.filter((r) => r.status === "PAID").length
  const actualPaid = (loan: Loan) => loan.bankEmiExpenses.reduce((s, e) => s + e.amount, 0)
  const nextDue = (loan: Loan) => loan.repayments.find((r) => r.status === "PENDING")?.dueDate ?? null
  const repaidPrincipal = (loan: Loan) =>
    loan.repayments.filter((r) => r.status === "PAID").reduce((s, r) => s + r.principal, 0)
  const remainingPrincipal = (loan: Loan) => Math.max(0, loan.disbursementAmount - repaidPrincipal(loan))
  const recordedFor = (loan: Loan, repaymentId: string) =>
    loan.bankEmiExpenses.find((e) => e.loanRepaymentId === repaymentId) ?? null

  function typeBadge(loan: Loan) {
    return (
      <span
        className={`rounded px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide ${
          loan.loanType === "FIXED"
            ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200"
            : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200"
        }`}
      >
        {loan.loanType === "FIXED" ? "Fixed" : "Variable"}
      </span>
    )
  }

  return (
    <PageShell
      title="Loans Tracker"
      description="Track loan disbursements, EMIs, and outstanding balances"
      actions={hasPerm(permissions, "loan.create") ? <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />New Loan</Button> : undefined}
    >
      {/* ── New Loan dialog ── */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 pt-6 pb-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <Banknote className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-white">Add Loan</DialogTitle>
                <DialogDescription className="text-sm text-blue-100 mt-0.5">Record a new loan and its EMI type</DialogDescription>
              </div>
            </div>
          </div>
          <form onSubmit={handleCreate} className="px-6 pt-5 pb-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">EMI Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLoanType("FIXED")}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    loanType === "FIXED"
                      ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                      : "border-border hover:border-blue-300"
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5"><TrendingUp className="h-4 w-4" /> Fixed EMI</p>
                  <p className="text-xs text-muted-foreground mt-1">Same amount every month — full schedule shown.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setLoanType("VARIABLE")}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    loanType === "VARIABLE"
                      ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                      : "border-border hover:border-emerald-300"
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5"><TrendingUp className="h-4 w-4 rotate-90" /> Variable EMI</p>
                  <p className="text-xs text-muted-foreground mt-1">Rate floats — record the actual amount each month.</p>
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Disbursement Amount</label>
              <div className="relative">
                <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input type="number" step="0.01" value={disbursementAmount} onChange={(e) => setDisbursementAmount(parseFloat(e.target.value) || 0)} className="pl-9" placeholder="e.g. 500000" required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {loanType === "FIXED" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">EMI per Month</label>
                  <div className="relative">
                    <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input type="number" step="0.01" value={emiPerMonth} onChange={(e) => setEmiPerMonth(parseFloat(e.target.value) || 0)} className="pl-9" placeholder="e.g. 15000" />
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tenure (months)</label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input type="number" step="1" value={tenure} onChange={(e) => setTenure(parseInt(e.target.value) || 0)} className="pl-9" placeholder="e.g. 60" required />
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Start Date</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Remarks</label>
              <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Bank name, loan purpose" />
            </div>
            {loanType === "FIXED" && disbursementAmount > 0 && emiPerMonth > 0 && tenure > 0 && (
              <div className="rounded-lg bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 border p-3 text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Repayable</span>
                  <span className="font-medium">{formatCurrency(totalRepayable)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Estimated Interest</span>
                  <span className="text-amber-600 font-medium">{formatCurrency(estimatedInterest)}</span>
                </div>
                <div className="flex justify-between font-semibold border-t pt-1">
                  <span>Principal</span>
                  <span>{formatCurrency(disbursementAmount)}</span>
                </div>
              </div>
            )}
            {loanType === "VARIABLE" && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-muted-foreground">
                No EMI amount is assumed. You record what the bank actually deducts each month on the loan page.
              </div>
            )}
            <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={loading}
                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm">
                {loading ? (
                  <><span className="animate-spin mr-2 inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />Creating...</>
                ) : "Create Loan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Summary cards ── */}
      <div className="space-y-6">
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {loans.map((loan) => {
            const due = nextDue(loan)
            const paid = paidCount(loan)
            return (
              <button
                key={loan.id}
                type="button"
                onClick={() => setSelected(loan)}
                className="group text-left"
              >
                <Card className={`h-full border-t-4 ${loan.status === "ACTIVE" ? "border-t-blue-500" : "border-t-gray-400"} hover:shadow-md transition-shadow`}>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Banknote className="h-4 w-4 text-muted-foreground" />
                        <span className="text-lg sm:text-xl font-bold">{formatCurrency(loan.disbursementAmount)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {typeBadge(loan)}
                        <Badge variant={loan.status === "ACTIVE" ? "default" : "secondary"}>{loan.status}</Badge>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                      <span className="truncate">{loan.remarks || "No description"}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="rounded-lg bg-muted/30 p-2">
                        <p className="text-xs text-muted-foreground">Months Paid</p>
                        <p className="font-semibold text-emerald-600">{paid} / {loan.tenure}</p>
                      </div>
                      <div className="rounded-lg bg-muted/30 p-2">
                        <p className="text-xs text-muted-foreground">Next EMI</p>
                        <p className="font-semibold">{due ? formatDate(due) : "—"}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </button>
            )
          })}
        </div>

        {loans.length === 0 && (
          <Card>
            <CardContent>
              <EmptyState
                icon={Wallet}
                title="No loans tracked yet"
                description="Add your first loan by entering the disbursement amount, EMI type, and tenure"
              />
            </CardContent>
          </Card>
        )}
      </div>

      {/* ── Loan detail (landscape) ── */}
      <Dialog open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        {selected && (
          <DialogContent className="sm:max-w-5xl p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <DialogTitle className="text-xl font-bold text-white">{formatCurrency(selected.disbursementAmount)}</DialogTitle>
                    {typeBadge(selected)}
                    <Badge variant={selected.status === "ACTIVE" ? "default" : "secondary"} className="bg-white/20 text-white border-0">{selected.status}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-blue-100 mt-1.5">
                    <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Started {formatDate(selected.startDate)}</span>
                    <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {selected.tenure} months</span>
                  </div>
                  {selected.remarks && <p className="text-sm text-blue-100/80 mt-1">{selected.remarks}</p>}
                </div>
              </div>
            </div>

            <div className="max-h-[75vh] overflow-y-auto">
              {/* Stats strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-px bg-border">
                {[
                  { label: "EMI", value: selected.loanType === "FIXED" ? formatCurrency(selected.emiPerMonth) : "Variable", sub: selected.loanType === "FIXED" ? "per month" : "record each month" },
                  { label: "Rate", value: selected.monthlyRate > 0 ? `${selected.monthlyRate.toFixed(2)}%` : "—" },
                  { label: "Months Paid", value: `${paidCount(selected)} / ${selected.tenure}` },
                  { label: "Next EMI", value: nextDue(selected) ? formatDate(nextDue(selected)!) : "—" },
                  {
                    label: "Remaining",
                    value: selected.loanType === "VARIABLE" ? `${selected.tenure - paidCount(selected)} of ${selected.tenure} months` : formatCurrency(remainingPrincipal(selected)),
                    sub: selected.loanType === "FIXED" ? "principal est." : undefined,
                  },
                  {
                    label: "Recorded from Bank",
                    value: selected.bankEmiExpenses.length > 0 ? formatCurrency(actualPaid(selected)) : "—",
                    sub: selected.bankEmiExpenses.length > 0 ? `${selected.bankEmiExpenses.length} entries` : undefined,
                  },
                ].map((s) => (
                  <div key={s.label} className="bg-background px-4 py-3">
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className="font-semibold text-sm">{s.value}</p>
                    {s.sub && <p className="text-2xs text-muted-foreground">{s.sub}</p>}
                  </div>
                ))}
              </div>

              {/* Record EMI callout */}
              <div className="px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm" onClick={() => focusRecord(selected)} className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-sm">
                    <Banknote className="h-4 w-4 mr-2" />Record Bank EMI
                  </Button>
                  <p className="text-2xs text-muted-foreground max-w-md">
                    Use this when the deduction actually appears on your bank account — it records the full amount as one Bank EMI expense and creates the matching bank debit.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selected.status === "ACTIVE" && (
                    <Button variant="outline" size="sm" className="text-xs" onClick={() => handleClose(selected.id)}>Close Loan</Button>
                  )}
                  {hasPerm(permissions, "loan.delete") && <Button variant="outline" size="sm" className="text-xs text-destructive" onClick={() => setDeleteLoanTarget(selected)}>Delete</Button>}
                </div>
              </div>

              {/* Record EMI form */}
              <div ref={recordAnchorRef} className="px-6 py-4 border-b bg-muted/20">
                <form onSubmit={handleRecordEmi} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Deducted Amount</label>
                    <div className="relative">
                      <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input type="number" step="0.01" min="0.01" value={emiAmount || ""} onChange={(e) => setEmiAmount(parseFloat(e.target.value) || 0)} className="pl-9" placeholder="e.g. 17500" required />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Date Deducted</label>
                    <Input type="date" value={emiDate} onChange={(e) => setEmiDate(e.target.value)} required />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes (optional)</label>
                    <div className="flex gap-2">
                      <Input value={emiNotes} onChange={(e) => setEmiNotes(e.target.value)} placeholder="e.g. floating rate month, late charges" />
                      <Button type="submit" disabled={loading} className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-sm shrink-0">
                        {loading ? <span className="animate-spin inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" /> : "Record"}
                      </Button>
                    </div>
                  </div>
                </form>
              </div>

              {/* Landscape body */}
              <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{selected.loanType === "FIXED" ? "EMI Schedule" : "Payment Tracker"}</h3>
                    <span className="text-xs text-muted-foreground">
                      {selected.repayments.filter((r) => r.status === "PAID").length} paid · {selected.repayments.filter((r) => r.status === "PENDING").length} remaining
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto rounded-lg border divide-y divide-border">
                    {selected.repayments.map((r) => {
                      const rec = recordedFor(selected, r.id)
                      const isPaid = r.status === "PAID"
                      const isSkipped = r.status === "SKIPPED"
                      return (
                        <div key={r.id} className={`flex items-center justify-between px-3 py-2 text-sm ${
                          isPaid ? "bg-emerald-50 dark:bg-emerald-950/20" : isSkipped ? "bg-gray-50 dark:bg-gray-800/20" : ""
                        }`}>
                          <div className="flex items-center gap-2 min-w-0">
                            {isPaid ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : isSkipped ? (
                              <XCircle className="h-4 w-4 shrink-0 text-gray-400" />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
                            )}
                            <div className="min-w-0">
                              <p className={`font-medium ${isPaid ? "text-emerald-700 dark:text-emerald-400" : ""}`}>
                                Month #{r.monthNumber}
                                <span className="ml-2 text-xs font-normal text-muted-foreground">{formatDate(r.dueDate)}</span>
                              </p>
                              {rec && (
                                <p className="text-2xs text-muted-foreground truncate">
                                  recorded {formatDate(rec.date)}
                                  {rec.notes ? ` · ${rec.notes}` : ""}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isPaid ? (
                              <span className={`font-semibold ${rec ? "text-emerald-600" : "text-muted-foreground"}`}>
                                {rec ? formatCurrency(rec.amount) : formatCurrency(r.amount)}
                              </span>
                            ) : isSkipped ? (
                              <span className="text-xs text-muted-foreground">—</span>
                            ) : (
                              <>
                                {selected.loanType === "FIXED" && (
                                  <span className="text-xs text-muted-foreground">P:{formatCurrency(r.principal)} I:{formatCurrency(r.interest)}</span>
                                )}
                                <span className={selected.loanType === "FIXED" ? "font-medium" : ""}>
                                  {selected.loanType === "FIXED" ? formatCurrency(r.amount) : "—"}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Recorded bank EMIs */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">Recorded Bank EMIs</h3>
                  {selected.bankEmiExpenses.length === 0 ? (
                    <p className="text-xs text-muted-foreground rounded-lg border border-dashed p-4 text-center">
                      No EMIs recorded yet. Record the amount when the bank deducts it on your account.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {selected.bankEmiExpenses.map((e) => (
                        <div key={e.id} className="flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2 text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <ReceiptText className="h-4 w-4 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="font-medium">{formatCurrency(e.amount)}</p>
                              <p className="text-2xs text-muted-foreground">
                                {formatDate(e.date)}
                                {e.notes ? ` · ${e.notes}` : ""}
                              </p>
                            </div>
                          </div>
                          {hasPerm(permissions, "loan.delete") && <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive shrink-0" onClick={() => setDeleteEmi(e)} title="Remove record">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>

      {/* Confirm remove bank EMI */}
      <AlertDialog open={!!deleteEmi} onOpenChange={(v) => !v && setDeleteEmi(null)}>
        <AlertDialogContent className="p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
              <Trash2 className="h-6 w-6 text-white" />
            </div>
            <AlertDialogTitle className="text-lg font-semibold text-white">Remove Bank EMI record?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-rose-100 mt-1">
              {deleteEmi ? `${formatCurrency(deleteEmi.amount)} on ${formatDate(deleteEmi.date)}` : ""} — the expense and its bank debit will be deleted, and the month will be unmarked.
            </AlertDialogDescription>
          </div>
          <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 rounded-b-xl">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteEmi} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm delete loan */}
      <AlertDialog open={!!deleteLoanTarget} onOpenChange={(v) => !v && setDeleteLoanTarget(null)}>
        <AlertDialogContent className="p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
              <Trash2 className="h-6 w-6 text-white" />
            </div>
            <AlertDialogTitle className="text-lg font-semibold text-white">Delete Loan?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-rose-100 mt-1">
              {deleteLoanTarget ? formatCurrency(deleteLoanTarget.disbursementAmount) : ""} — this permanently removes all repayment records. This action cannot be undone.
            </AlertDialogDescription>
          </div>
          <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 rounded-b-xl">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLoan} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete Loan</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  )
}