"use client"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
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
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Plus, Landmark, Trash2, IndianRupee } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { createGstPayment, deleteGstPayment } from "@/actions/gst-payments"
import { toast } from "sonner"
import { useEffect } from "react"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

import { hasPerm } from "@/hooks/use-current-role"
type GstPayment = {
  id: string
  date: Date
  challanNo: string
  periodMonth: number
  periodYear: number
  amount: number
  paymentMode: string
  remarks: string | null
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

const PAYMENT_MODES = {
  ONLINE: "Online",
  BANK: "Bank",
  CASH: "Cash",
  CHEQUE: "Cheque",
}

export function GstPaymentsClient({ payments: initial, permissions }: { payments: GstPayment[]; permissions: string[] }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [payments, setPayments] = useState(initial)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [month, setMonth] = useState(searchParams.get("month") || "")
  const [year, setYear] = useState(searchParams.get("year") || "")

  const [date, setDate] = useState(new Date().toISOString().split("T")[0])
  const [challanNo, setChallanNo] = useState("")
  const [periodMonth, setPeriodMonth] = useState(String(new Date().getMonth() + 1))
  const [periodYear, setPeriodYear] = useState(String(new Date().getFullYear()))
  const [amount, setAmount] = useState(0)
  const [paymentMode, setPaymentMode] = useState("ONLINE")
  const [remarks, setRemarks] = useState("")

  useEffect(() => {
    const params = new URLSearchParams()
    if (month) params.set("month", month)
    if (year) params.set("year", year)
    router.push(`/gst-payments?${params.toString()}`)
  }, [month, year, router])

  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await createGstPayment({
        date,
        challanNo,
        periodMonth: parseInt(periodMonth),
        periodYear: parseInt(periodYear),
        amount,
        paymentMode,
        remarks,
      })
      toast.success("GST Payment recorded")
      setOpen(false)
      setChallanNo("")
      setAmount(0)
      setRemarks("")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to record")
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteGstPayment(id)
      setPayments((prev) => prev.filter((p) => p.id !== id))
      toast.success("Deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    }
  }

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))

  return (
    <PageShell
      title="GST Payment Register"
      description="Track challan payments made to the GST department"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-muted/50 rounded-lg p-1">
            <Select value={month} onValueChange={(v) => setMonth(v?.trim() || "")}>
              <SelectTrigger className="w-[120px] border-0 bg-transparent">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value=" ">All</SelectItem>
                {MONTHS.map((name, i) => (
                  <SelectItem key={i + 1} value={String(i + 1)}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={year} onValueChange={(v) => setYear(v?.trim() || "")}>
              <SelectTrigger className="w-[100px] border-0 bg-transparent">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value=" ">All</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={y}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {hasPerm(permissions, "gst.write") && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />Record Payment</Button>}
        </div>
      }
    >
      <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
              <div className="bg-gradient-to-r from-blue-600 to-cyan-600 px-6 pt-6 pb-8">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                    <Landmark className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold text-white">Record GST Payment</DialogTitle>
                    <DialogDescription className="text-sm text-blue-100 mt-0.5">Track a challan payment to the GST department</DialogDescription>
                  </div>
                </div>
              </div>
              <form onSubmit={handleSubmit} className="px-6 pt-5 pb-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Payment Date</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Challan Number</label>
                  <Input value={challanNo} onChange={(e) => setChallanNo(e.target.value)} placeholder="e.g. SBIN123456789" required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tax Period (Month)</label>
                    <Select value={periodMonth} onValueChange={(v) => setPeriodMonth(v ?? "")}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {MONTHS.map((name, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>{name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Year</label>
                    <Select value={periodYear} onValueChange={(v) => setPeriodYear(v ?? "")}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {years.map((y) => (
                          <SelectItem key={y} value={y}>{y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Amount</label>
                  <div className="relative">
                    <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(parseFloat(e.target.value) || 0)} className="pl-9" required />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Payment Mode</label>
                  <Select value={paymentMode} onValueChange={(v) => setPaymentMode(v ?? "")}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(PAYMENT_MODES).map(([key, val]) => (
                        <SelectItem key={key} value={key}>{val}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Remarks</label>
                  <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional" />
                </div>
                <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={loading}
                    className="bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white shadow-sm">
                    {loading ? (
                      <><span className="animate-spin mr-2 inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />Recording...</>
                    ) : "Record Payment"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

      <div className="space-y-6">
      {payments.length > 0 && (
        <div className="rounded-xl border bg-gradient-to-r from-blue-500/10 to-emerald-500/10 p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-100 dark:bg-blue-900/30 p-2.5">
              <Landmark className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total GST Paid</p>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight">{formatCurrency(totalPaid)}</p>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">{payments.length} payment{payments.length !== 1 ? "s" : ""}</span>
        </div>
      )}

      {payments.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Landmark}
              title="No GST payments recorded"
              description="Record challan payments to track your GST liability"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Challan No</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Tax Period</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Amount</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Mode</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Remarks</th>
                  <th className="w-16"></th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p, i) => (
                  <tr key={p.id} className={`border-b last:border-0 transition-colors hover:bg-blue-500/5 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="py-3 px-4 whitespace-nowrap">{formatDate(p.date)}</td>
                    <td className="py-3 px-4 font-mono text-xs font-medium">{p.challanNo}</td>
                    <td className="py-3 px-4">{MONTHS[p.periodMonth - 1]} {p.periodYear}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatCurrency(p.amount)}</td>
                    <td className="py-3 px-4">{PAYMENT_MODES[p.paymentMode as keyof typeof PAYMENT_MODES] || p.paymentMode}</td>
                    <td className="py-3 px-4 text-muted-foreground max-w-[150px] truncate">{p.remarks || "—"}</td>
                    <td className="py-3 px-4">
                      <AlertDialog>
                        <AlertDialogTrigger render={<Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button>} />
                        <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                          <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
                            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                              <Trash2 className="h-6 w-6 text-white" />
                            </div>
                            <AlertDialogTitle className="text-lg font-semibold text-white">Delete Payment?</AlertDialogTitle>
                            <AlertDialogDescription className="text-sm text-rose-100 mt-1">This cannot be undone.</AlertDialogDescription>
                          </div>
                          <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(p.id)} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
    </PageShell>
  )
}
