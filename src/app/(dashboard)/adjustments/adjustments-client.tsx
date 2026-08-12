"use client"

import { useState } from "react"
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
import { Plus, FileText, Trash2, ArrowUpCircle, ArrowDownCircle, IndianRupee } from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { createAdjustment, deleteAdjustment } from "@/actions/adjustments"
import { toast } from "sonner"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

import { hasPerm } from "@/hooks/use-current-role"
type Adjustment = {
  id: string
  type: string
  invoiceId: string | null
  customerId: string | null
  date: Date
  reason: string
  taxableValue: number
  cgst: number
  sgst: number
  igst: number
  totalAmount: number
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export function AdjustmentsClient({ adjustments: initial, permissions }: { adjustments: Adjustment[]; permissions: string[] }) {
  const router = useRouter()
  const [adjustments, setAdjustments] = useState(initial)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  // Form state
  const [type, setType] = useState<"CREDIT" | "DEBIT">("CREDIT")
  const [date, setDate] = useState(new Date().toISOString().split("T")[0])
  const [reason, setReason] = useState("")
  const [taxableValue, setTaxableValue] = useState(0)
  const [cgst, setCgst] = useState(0)
  const [sgst, setSgst] = useState(0)
  const [igst, setIgst] = useState(0)

  const totalGst = cgst + sgst + igst
  const totalAmount = taxableValue + totalGst

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const note = await createAdjustment({
        type,
        invoiceId: "",
        customerId: "",
        date,
        reason,
        taxableValue,
        cgst,
        sgst,
        igst,
      })
      toast.success(`${type === "CREDIT" ? "Credit" : "Debit"} Note created`)
      setOpen(false)
      resetForm()
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to create")
    } finally {
      setLoading(false)
    }
  }

  function resetForm() {
    setType("CREDIT")
    setDate(new Date().toISOString().split("T")[0])
    setReason("")
    setTaxableValue(0)
    setCgst(0)
    setSgst(0)
    setIgst(0)
  }

  async function handleDelete(id: string) {
    try {
      await deleteAdjustment(id)
      setAdjustments((prev) => prev.filter((a) => a.id !== id))
      toast.success("Deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    }
  }

  function autoCalcGst() {
    const rate = taxableValue * 0.09
    setCgst(Math.round(rate * 100) / 100)
    setSgst(Math.round(rate * 100) / 100)
    setIgst(0)
  }

  return (
    <PageShell
      title="Debit & Credit Notes"
      description="Track GST adjustments — credit notes reduce liability, debit notes increase it"
      actions={hasPerm(permissions, "adjustment.create") ? <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4 mr-2" />New Note</Button> : undefined}
    >
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-teal-600 to-emerald-600 px-6 pt-6 pb-8">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                  <FileText className="h-5 w-5 text-white" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-semibold text-white">Create Adjustment Note</DialogTitle>
                  <DialogDescription className="text-sm text-teal-100 mt-0.5">Credit notes reduce liability, debit notes increase it</DialogDescription>
                </div>
              </div>
            </div>
            <form onSubmit={handleSubmit} className="px-6 pt-5 pb-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Type</label>
                  <Select value={type} onValueChange={(v) => setType(v as any)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CREDIT">
                        <span className="flex items-center gap-2"><ArrowUpCircle className="h-4 w-4 text-emerald-600" />Credit Note (−)</span>
                      </SelectItem>
                      <SelectItem value="DEBIT">
                        <span className="flex items-center gap-2"><ArrowDownCircle className="h-4 w-4 text-rose-600" />Debit Note (+)</span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Date</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Reason</label>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Rate difference, Returns" required />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Taxable Value</label>
                <div className="relative">
                  <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input type="number" step="0.01" value={taxableValue} onChange={(e) => setTaxableValue(parseFloat(e.target.value) || 0)} className="pl-9" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-muted-foreground uppercase tracking-wider">CGST</label>
                  <Input type="number" step="0.01" value={cgst} onChange={(e) => setCgst(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-muted-foreground uppercase tracking-wider">SGST</label>
                  <Input type="number" step="0.01" value={sgst} onChange={(e) => setSgst(parseFloat(e.target.value) || 0)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-muted-foreground uppercase tracking-wider">IGST</label>
                  <Input type="number" step="0.01" value={igst} onChange={(e) => setIgst(parseFloat(e.target.value) || 0)} />
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={autoCalcGst} className="text-xs">
                Auto-fill @9+9
              </Button>
              {taxableValue > 0 && (
                <div className="rounded-lg bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/20 dark:to-emerald-950/20 border p-3 text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Taxable</span>
                    <span>{formatCurrency(taxableValue)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GST</span>
                    <span>{formatCurrency(totalGst)}</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t pt-1">
                    <span>Total {type === "CREDIT" ? "(Credit −)" : "(Debit +)"}</span>
                    <span>{formatCurrency(totalAmount)}</span>
                  </div>
                </div>
              )}
              <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={loading}
                  className="bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-sm">
                  {loading ? (
                    <><span className="animate-spin mr-2 inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />Creating...</>
                  ) : "Create Note"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

      <div className="space-y-6">
      {adjustments.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={FileText}
              title="No adjustment notes yet"
              description="Create credit/debit notes for GST adjustments"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {adjustments.map((adj) => (
            <Card key={adj.id} className={`border-l-4 ${adj.type === "CREDIT" ? "border-l-emerald-500" : "border-l-rose-500"}`}>
              <CardContent className="py-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {adj.type === "CREDIT"
                        ? <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                        : <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                      }
                      <span className="font-semibold">
                        {adj.type === "CREDIT" ? "Credit Note" : "Debit Note"}
                      </span>
                      <Badge variant={adj.type === "CREDIT" ? "default" : "destructive"}>
                        {formatCurrency(adj.totalAmount)}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{adj.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(adj.date)}
                      {adj.cgst > 0 && ` · CGST: ${formatCurrency(adj.cgst)}`}
                      {adj.sgst > 0 && ` · SGST: ${formatCurrency(adj.sgst)}`}
                      {adj.igst > 0 && ` · IGST: ${formatCurrency(adj.igst)}`}
                    </p>
                  </div>
                  {hasPerm(permissions, "adjustment.delete") && (
                  <AlertDialog>
                    <AlertDialogTrigger render={<Button variant="ghost" size="icon"><Trash2 className="h-4 w-4" /></Button>} />
                    <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                      <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                          <Trash2 className="h-6 w-6 text-white" />
                        </div>
                        <AlertDialogTitle className="text-lg font-semibold text-white">Delete Note?</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm text-rose-100 mt-1">This cannot be undone.</AlertDialogDescription>
                      </div>
                      <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(adj.id)} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      </div>
    </PageShell>
  )
}
