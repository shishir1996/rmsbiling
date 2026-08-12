"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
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
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { Plus, Wallet, Loader2, HandCoins, TrendingUp, Info, Pencil } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { getAdvanceLimit } from "@/lib/payroll-utils"
import { createWorkerAdvance, getOutstandingAdvances, getWorkerAdvances, updateWorkerAdvance } from "@/actions/labour"
import { FUNDED_BY_OPTIONS } from "@/config/constants"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn } from "@/components/shared/motion"
import type { Worker } from "./types"

import { hasPerm } from "@/hooks/use-current-role"
type Advance = Awaited<ReturnType<typeof getWorkerAdvances>>[number]

function todayKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function thisMonthStart() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-01"
}

export function AdvancesTab({ workers, permissions, isSuperAdmin }: { workers: Worker[]; permissions: string[]; isSuperAdmin: boolean }) {
  const router = useRouter()
  const activeWorkers = workers.filter((w) => w.active)

  const [advances, setAdvances] = useState<Advance[]>([])
  const [balances, setBalances] = useState<Map<string, number>>(new Map())
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Advance | null>(null)
  const [workerId, setWorkerId] = useState("")
  const [amount, setAmount] = useState("")
  const [date, setDate] = useState(todayKey())
  const [fundedBy, setFundedBy] = useState("Vishnu Enterprise")
  const [notes, setNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    const [adv, bal] = await Promise.all([getWorkerAdvances(), getOutstandingAdvances()])
    setAdvances(adv)
    setBalances(bal)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const selectedWorker = activeWorkers.find((w) => w.id === workerId)
  const outstanding = selectedWorker ? balances.get(selectedWorker.id) || 0 : 0
  const netOutstanding = editing ? outstanding - editing.amount : outstanding
  const limit = selectedWorker ? getAdvanceLimit(selectedWorker.wageType, selectedWorker.dailyWage, selectedWorker.fixedSalary, 50) : 0
  const amountNum = parseFloat(amount) || 0
  const wouldExceed = selectedWorker && netOutstanding + amountNum > limit

  const totalOutstanding = useMemo(() => Array.from(balances.values()).reduce((s, v) => s + v, 0), [balances])
  const monthAdvances = advances.filter((a) => a.date.toISOString().slice(0, 10) >= thisMonthStart())

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!workerId || amountNum <= 0) {
      toast.error("Select a worker and enter an amount")
      return
    }
    setSubmitting(true)
    try {
      if (editing) {
        await updateWorkerAdvance({ id: editing.id, workerId, amount: amountNum, date, fundedBy, notes })
        toast.success("Advance updated")
      } else {
        await createWorkerAdvance({ workerId, amount: amountNum, date, fundedBy, notes })
        toast.success("Advance recorded")
      }
      setDialogOpen(false)
      setEditing(null)
      setWorkerId("")
      setAmount("")
      setFundedBy("Vishnu Enterprise")
      setNotes("")
      load()
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setSubmitting(false)
    }
  }

  function openCreate() {
    setEditing(null)
    setWorkerId("")
    setAmount("")
    setDate(todayKey())
    setFundedBy("Vishnu Enterprise")
    setNotes("")
    setDialogOpen(true)
  }

  function openEdit(a: Advance) {
    setEditing(a)
    setWorkerId(a.workerId)
    setAmount(String(a.amount))
    setDate(a.date.toISOString().slice(0, 10))
    setFundedBy(a.fundedBy)
    setNotes(a.notes || "")
    setDialogOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Total Outstanding"
          value={formatCurrency(totalOutstanding)}
          icon={HandCoins}
          gradient="amber"
          delay={0}
        />
        <StatCard
          title="Advances This Month"
          value={formatCurrency(monthAdvances.reduce((s, a) => s + a.amount, 0))}
          icon={TrendingUp}
          gradient="blue"
          delay={0.05}
        />
        <StatCard
          title="Workers With Outstanding"
          value={Array.from(balances.values()).filter((v) => v > 0).length}
          icon={Wallet}
          gradient="green"
          delay={0.1}
        />
      </div>

      <div className="flex justify-end">
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />Give Advance
        </Button>
      </div>

      {advances.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={HandCoins}
              title="No advances recorded"
              description="Advances given to workers are recovered from their weekly/monthly pay"
            />
          </CardContent>
        </Card>
      ) : (
        <FadeIn delay={0.05}>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Advance History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Worker</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Amount</th>
                      <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Outstanding</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Funded By</th>
                      <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Notes</th>
                      {isSuperAdmin && <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground"></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {advances.map((a) => (
                      <tr key={a.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="p-2.5 text-muted-foreground">{formatDate(a.date)}</td>
                        <td className="p-2.5 font-medium">{a.worker.name}</td>
                        <td className="p-2.5 text-right font-semibold">{formatCurrency(a.amount)}</td>
                        <td className="p-2.5 text-right">
                          <Badge variant="outline" className="text-2xs text-amber-600">{formatCurrency(balances.get(a.workerId) || 0)}</Badge>
                        </td>
                        <td className="p-2.5">
                          <Badge variant="outline" className={a.fundedBy === "Vishnu Enterprise" ? "text-2xs text-blue-600" : "text-2xs text-muted-foreground"}>{a.fundedBy}</Badge>
                        </td>
                        <td className="p-2.5 text-muted-foreground text-xs">{a.notes || "—"}</td>
                        {isSuperAdmin && (
                          <td className="p-2.5 text-right">
                            <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground hover:text-amber-600" onClick={() => openEdit(a)} title="Edit advance">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>
        </FadeIn>
      )}

      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) { setEditing(null); setWorkerId(""); setAmount(""); setNotes("") } }}>
        <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 pt-6 pb-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                <Wallet className="h-5 w-5 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-white">{editing ? "Edit Advance" : "Give Advance"}</DialogTitle>
                <DialogDescription className="text-sm text-amber-100 mt-0.5">
                  {editing ? "Correct details of an existing advance — expense and bank books update automatically" : "Money paid to a worker against future wages"}
                </DialogDescription>
              </div>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="px-6 pt-5 pb-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Worker</label>
              <Select value={workerId} onValueChange={(v) => setWorkerId(v ?? "")}>
                <SelectTrigger><SelectValue placeholder="Select worker" /></SelectTrigger>
                <SelectContent>
                  {activeWorkers.map((w) => (
                    <SelectItem key={w.id} value={w.id}>{w.name} ({w.type})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedWorker && (
              <div className="flex items-center justify-between rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                <span>Outstanding: <b>{formatCurrency(netOutstanding)}</b>{editing ? " (excl. this advance)" : ""}</span>
                <span>Limit: <b>{formatCurrency(limit)}</b> (50% of monthly wages)</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Amount (₹)</label>
                <Input type="number" step="0.01" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 1000" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Date</label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            {wouldExceed && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                <Info className="h-4 w-4 mt-0.5 shrink-0" />
                Outstanding {formatCurrency(netOutstanding)} + this advance {formatCurrency(amountNum)} exceeds the limit of {formatCurrency(limit)}.
              </div>
            )}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Funded By</label>
              <Select value={fundedBy} onValueChange={(v) => setFundedBy(v ?? "Vishnu Enterprise")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FUNDED_BY_OPTIONS.map((name) => (
                    <SelectItem key={name} value={name}>{name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-2xs text-muted-foreground">
                {fundedBy === "Vishnu Enterprise"
                  ? "Vishnu Enterprise = company bank — deducted from bank balance and counted as an expense."
                  : `Funded by ${fundedBy} — recorded as an expense, no bank debit.`}
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. family emergency" />
            </div>
            <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              {hasPerm(permissions, "labour.write") &&               <Button type="submit" disabled={submitting || !workerId || amountNum <= 0 || wouldExceed}
                className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm">
                {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : editing ? <><Pencil className="h-4 w-4 mr-2" />Save Changes</> : <><TrendingUp className="h-4 w-4 mr-2" />Record Advance</>}
              </Button>}
            
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
