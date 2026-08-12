"use client"

import { useRouter } from "next/navigation"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency, formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import {
  createBankDeposit,
  createBankCharge,
  createBankWithdrawal,
  deleteBankTransaction,
  migrateDepositExpenses,
  updateBankTransaction,
} from "@/actions/bank"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Trash2,
  Download,
  Wallet,
  Receipt,
  PiggyBank,
  Pencil,
  Percent,
} from "lucide-react"

const OWNERS = [
  "Shishir Kumar Mandal",
  "Rishikesh Singh",
  "Binod Kumar Singh",
  "Manindra Mandal",
  "Vishnu Enterprise",
]

type Overview = {
  account: { id: string; name: string; openingBalance: number }
  totals: { deposits: number; expenseDebits: number; bankCharges: number; withdrawals: number; balance: number }
  ownerLedger: { name: string; amount: number }[]
  transactions: {
    id: string
    type: string
    date: Date
    amount: number
    ownerName: string | null
    description: string | null
    notes: string | null
    linkedExpenseId: string | null
    isCharge: boolean
    balance: number
  }[]
}

export function BankClient({
  overview,
  isOwner,
  canWrite,
}: {
  overview: Overview
  isOwner: boolean
  canWrite: boolean
}) {
  const router = useRouter()
  const [typeFilter, setTypeFilter] = useState("")
  const [ownerFilter, setOwnerFilter] = useState("")
  const [month, setMonth] = useState("")
  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState<null | "deposit" | "withdrawal" | "charge">(null)
  const [editingTx, setEditingTx] = useState<Overview["transactions"][number] | null>(null)
  const [form, setForm] = useState({ ownerName: OWNERS[0], amount: "", date: "", notes: "" })
  const [submitting, setSubmitting] = useState(false)
  const [migrating, setMigrating] = useState(false)

  const filtered = useMemo(() => {
    let rows = overview.transactions
    if (typeFilter === "charge") rows = rows.filter((t) => t.isCharge)
    else if (typeFilter) rows = rows.filter((t) => t.type === typeFilter)
    if (ownerFilter) rows = rows.filter((t) => t.ownerName === ownerFilter)
    if (month) rows = rows.filter((t) => t.date.toISOString().slice(0, 7) === month)
    if (search) {
      const q = search.toLowerCase()
      rows = rows.filter(
        (t) =>
          (t.description || "").toLowerCase().includes(q) ||
          (t.notes || "").toLowerCase().includes(q) ||
          (t.ownerName || "").toLowerCase().includes(q)
      )
    }
    return rows
  }, [overview.transactions, typeFilter, ownerFilter, month, search])

  const openDialog = (kind: "deposit" | "withdrawal" | "charge") => {
    setEditingTx(null)
    setForm({
      ownerName: kind === "charge" ? "Vishnu Enterprise" : OWNERS[0],
      amount: "",
      date: new Date().toISOString().slice(0, 10),
      notes: "",
    })
    setDialogOpen(kind)
  }

  const openEdit = (tx: Overview["transactions"][number]) => {
    const isChargeEdit = tx.type === "DEBIT" && tx.isCharge
    setEditingTx(tx)
    setForm({
      ownerName: tx.ownerName || (isChargeEdit ? "Vishnu Enterprise" : OWNERS[0]),
      amount: String(tx.amount),
      date: tx.date.toISOString().slice(0, 10),
      notes: tx.notes || "",
    })
    setDialogOpen(tx.type === "CREDIT" ? "deposit" : isChargeEdit ? "charge" : "withdrawal")
  }

  const submit = async () => {
    if (!form.amount || Number(form.amount) <= 0) {
      toast.error("Enter a valid amount")
      return
    }
    if (!form.date) {
      toast.error("Date is required")
      return
    }
    setSubmitting(true)
    try {
      if (editingTx) {
        await updateBankTransaction(editingTx.id, {
          ownerName: form.ownerName,
          amount: Number(form.amount),
          date: form.date,
          notes: form.notes,
        })
        toast.success("Transaction updated")
      } else {
        const action =
          dialogOpen === "deposit"
            ? createBankDeposit
            : dialogOpen === "charge"
              ? createBankCharge
              : createBankWithdrawal
        const tx = await action({
          ownerName: form.ownerName,
          amount: Number(form.amount),
          date: form.date,
          notes: form.notes,
        })
        toast.success(
          dialogOpen === "deposit"
            ? `Deposit of ${formatCurrency(tx.amount)} recorded`
            : dialogOpen === "charge"
              ? `Bank charge of ${formatCurrency(tx.amount)} recorded`
              : `Withdrawal of ${formatCurrency(tx.amount)} recorded`
        )
      }
      setDialogOpen(null)
      setEditingTx(null)
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || "Something went wrong")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteBankTransaction(id)
      toast.success("Transaction deleted")
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || "Something went wrong")
    }
  }

  const handleMigrate = async () => {
    setMigrating(true)
    try {
      const migrated = await migrateDepositExpenses()
      toast.success(`Migrated ${migrated.length} deposit entries to Bank`)
      router.refresh()
    } catch (err: any) {
      toast.error(err.message || "Something went wrong")
    } finally {
      setMigrating(false)
    }
  }

  return (
    <PageShell
      title="Bank Wallet"
      description={`${overview.account.name} — Opening balance ${formatCurrency(overview.account.openingBalance)}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {canWrite && <Button variant="outline" onClick={() => openDialog("deposit")}>
            <ArrowDownLeft className="h-4 w-4" />
            Deposit
          </Button>}
          {canWrite && <Button variant="outline" onClick={() => openDialog("withdrawal")}>
            <ArrowUpRight className="h-4 w-4" />
            Withdrawal
          </Button>}
          {canWrite && <Button variant="outline" onClick={() => openDialog("charge")}>
            <Percent className="h-4 w-4" />
            Bank Charges
          </Button>}
          {isOwner && (
            <AlertDialog>
              <AlertDialogTrigger
                render={
                  <Button variant="destructive" disabled={migrating}>
                    <Download className="h-4 w-4" />
                    {migrating ? "Migrating..." : "Migrate Old Deposits"}
                  </Button>
                }
              />
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Migrate deposit entries?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Finds old expenses recorded as bank deposits (category/description/notes containing
                    &quot;deposit&quot;, including Vishnu Enterprise-funded ones), moves them to the Bank
                    as credits, and deletes them from Expenses. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleMigrate}>Migrate</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mb-6">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Landmark className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Current Balance</p>
                <p className="text-xl sm:text-2xl font-bold">{formatCurrency(overview.totals.balance)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <ArrowDownLeft className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Total Deposits</p>
                <p className="text-xl sm:text-2xl font-bold">{formatCurrency(overview.totals.deposits)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center">
                <Receipt className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Expense Payments (Bank)</p>
                <p className="text-xl sm:text-2xl font-bold">{formatCurrency(overview.totals.expenseDebits)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <PiggyBank className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Manual Withdrawals</p>
                <p className="text-xl sm:text-2xl font-bold">{formatCurrency(overview.totals.withdrawals)}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-red-500/10 text-red-500 flex items-center justify-center">
                <Percent className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Bank Charges Deducted</p>
                <p className="text-xl sm:text-2xl font-bold">{formatCurrency(overview.totals.bankCharges)}</p>
                <p className="text-2xs text-muted-foreground">fees, interest, service charges</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 mb-6">
        <div className="min-w-0 lg:col-span-2">
          <Card>
            <CardContent className="p-5">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <h2 className="text-base font-semibold flex-1">Transactions</h2>
                <Select value={typeFilter} onValueChange={(v) => v && setTypeFilter(v)}>
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CREDIT">Credits</SelectItem>
                    <SelectItem value="DEBIT">Debits</SelectItem>
                    <SelectItem value="charge">Bank Charges</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={ownerFilter} onValueChange={(v) => v && setOwnerFilter(v)}>
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="Owner" />
                  </SelectTrigger>
                  <SelectContent>
                    {OWNERS.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="month"
                  className="w-40"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
                <Input
                  placeholder="Search..."
                  className="w-48"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground border-b">
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Type</th>
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Description</th>
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Owner</th>
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Amount</th>
                      <th className="py-2 pr-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Balance</th>
                      <th className="py-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-muted-foreground">
                          No transactions found
                        </td>
                      </tr>
                    )}
                    {filtered.map((t) => (
                      <tr key={t.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(t.date)}</td>
                        <td className="py-2.5 pr-3">
                          {t.type === "CREDIT" ? (
                            <Badge variant="outline" className="text-emerald-600 border-emerald-600/30">
                              DEPOSIT
                            </Badge>
                          ) : t.isCharge ? (
                            <Badge variant="outline" className="text-red-600 border-red-600/30">
                              BANK CHARGE
                            </Badge>
                          ) : (
                            <Badge variant="destructive">
                              {t.linkedExpenseId ? "EXPENSE" : "WITHDRAWAL"}
                            </Badge>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 max-w-72">
                          <p className="truncate">{t.description || "—"}</p>
                          {t.notes && <p className="text-xs text-muted-foreground truncate">{t.notes}</p>}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                          {t.ownerName || "—"}
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-medium whitespace-nowrap ${
                            t.type === "CREDIT" ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          {t.type === "CREDIT" ? "+" : "−"}
                          {formatCurrency(t.amount)}
                        </td>
                        <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                          {formatCurrency(t.balance)}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {isOwner && (!t.linkedExpenseId || t.isCharge) && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                onClick={() => openEdit(t)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  }
                                />
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      This will permanently remove the{" "}
                                      {t.type === "CREDIT"
                                        ? "deposit"
                                        : t.isCharge
                                          ? "bank charge"
                                          : "withdrawal"}{" "}
                                      of {formatCurrency(t.amount)} on {formatDate(t.date)}.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(t.id)}>
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-5">
            <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
              <Wallet className="h-4 w-4 text-muted-foreground" />
              Owner Ledger
            </h2>
            {overview.ownerLedger.length === 0 && (
              <p className="text-sm text-muted-foreground">No deposits yet.</p>
            )}
            <div className="space-y-3">
              {overview.ownerLedger.map((o) => (
                <div key={o.name} className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{o.name}</span>
                  <span className="font-medium">{formatCurrency(o.amount)}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Total deposits per owner. Bank-paid expenses and withdrawals reduce the balance but are
              not attributed to an owner.
            </p>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen !== null} onOpenChange={(o) => !o && (setDialogOpen(null), setEditingTx(null))}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingTx
                ? `Edit ${editingTx.type === "CREDIT" ? "Deposit" : editingTx.isCharge ? "Bank Charge" : "Withdrawal"}`
                : dialogOpen === "deposit"
                  ? "Bank Deposit"
                  : dialogOpen === "charge"
                    ? "Bank Charges Deducted"
                    : "Bank Withdrawal"}
            </DialogTitle>
            <DialogDescription>
              {editingTx
                ? "Update owner, amount, date or notes. The balance recalculates automatically."
                : dialogOpen === "deposit"
                  ? "Record money an owner put into the company bank. This is a credit — not an expense."
                  : dialogOpen === "charge"
                    ? "Record charges the bank deducted from the account (fees, interest, service charges). This is a debit and keeps your bank balance accurate."
                    : "Record money taken out of the company bank. Use this only for non-expense withdrawals."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Owner</Label>
              <Select
                value={form.ownerName}
                onValueChange={(v) => setForm({ ...form, ownerName: v ?? OWNERS[0] })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OWNERS.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Amount (₹)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Notes (optional)</Label>
              <Input
                placeholder={dialogOpen === "charge" ? "e.g. SMS/cheque/loan-processing fee" : "e.g. cash brought in"}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDialogOpen(null); setEditingTx(null) }}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={submitting}>
              {submitting ? "Saving..." : editingTx ? "Save Changes" : dialogOpen === "deposit" ? "Record Deposit" : dialogOpen === "charge" ? "Record Bank Charge" : "Record Withdrawal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
