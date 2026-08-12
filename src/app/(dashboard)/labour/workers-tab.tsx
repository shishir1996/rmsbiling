"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
import { toast } from "sonner"
import {
  Search,
  Plus,
  Users,
  Pencil,
  Trash2,
  Clock,
  Briefcase,
  Phone,
  IndianRupee,
  UserPlus,
  Landmark,
  CreditCard,
  FileText,
  Power,
  Wallet,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { createWorker, deleteWorker, updateWorker, getOutstandingAdvances } from "@/actions/labour"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn } from "@/components/shared/motion"
import { useCan } from "@/hooks/use-current-role"
import type { Worker } from "./types"

import { hasPerm } from "@/hooks/use-current-role"
type WorkerForm = {
  name: string
  type: "LABOUR" | "OPERATOR"
  wageType: "DAILY" | "FIXED"
  dailyWage: number
  fixedSalary: number
  phone: string
  payCycle: "WEEKLY" | "MONTHLY"
  address: string
  aadhaar: string
  pan: string
  bankName: string
  bankAccount: string
  ifsc: string
  joiningDate: string
  notes: string
}

const emptyForm: WorkerForm = {
  name: "",
  type: "LABOUR",
  wageType: "DAILY",
  dailyWage: 0,
  fixedSalary: 0,
  phone: "",
  payCycle: "WEEKLY",
  address: "",
  aadhaar: "",
  pan: "",
  bankName: "",
  bankAccount: "",
  ifsc: "",
  joiningDate: "",
  notes: "",
}

function workerToForm(w: Worker): WorkerForm {
  return {
    name: w.name,
    type: w.type as WorkerForm["type"],
    wageType: w.wageType as WorkerForm["wageType"],
    dailyWage: w.dailyWage,
    fixedSalary: w.fixedSalary,
    phone: w.phone || "",
    payCycle: (w.payCycle as WorkerForm["payCycle"]) || "WEEKLY",
    address: w.address || "",
    aadhaar: w.aadhaar || "",
    pan: w.pan || "",
    bankName: w.bankName || "",
    bankAccount: w.bankAccount || "",
    ifsc: w.ifsc || "",
    joiningDate: w.joiningDate ? w.joiningDate.toISOString().slice(0, 10) : "",
    notes: w.notes || "",
  }
}

function FormField({
  icon: Icon,
  label,
  children,
  className,
}: {
  icon: React.ElementType
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={`space-y-1.5 ${className || ""}`}>
      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</label>
      <div className="relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        {children}
      </div>
    </div>
  )
}

export function WorkersTab({
  workers,
  setWorkers,
  permissions,
}: {
  workers: Worker[]
  setWorkers: React.Dispatch<React.SetStateAction<Worker[]>>
  permissions: string[]
}) {
  const router = useRouter()
  const canDelete = useCan("deleteAny")
  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null)
  const [form, setForm] = useState<WorkerForm>(emptyForm)
  const [submitting, setSubmitting] = useState(false)
  const [advanceBalances, setAdvanceBalances] = useState<Map<string, number>>(new Map())

  useEffect(() => {
    getOutstandingAdvances().then(setAdvanceBalances).catch(() => {})
  }, [])

  const filtered = workers.filter((w) => !search || w.name.toLowerCase().includes(search.toLowerCase()))

  function openAdd() {
    setEditingWorker(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  function openEdit(w: Worker) {
    setEditingWorker(w)
    setForm(workerToForm(w))
    setDialogOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    try {
      if (editingWorker) {
        const updated = await updateWorker(editingWorker.id, { ...form, active: editingWorker.active })
        setWorkers((prev) => prev.map((w) => (w.id === editingWorker.id ? { ...w, ...updated } : w)))
        toast.success("Worker updated")
      } else {
        const created = await createWorker({ ...form, active: true })
        const fullWorker: Worker = { ...created, _count: { attendances: 0, labourPayments: 0 } }
        setWorkers((prev) => [...prev, fullWorker])
        toast.success("Worker added")
      }
      setDialogOpen(false)
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleToggleActive(w: Worker) {
    try {
      await updateWorker(w.id, { ...workerToForm(w), active: !w.active })
      setWorkers((prev) => prev.map((x) => (x.id === w.id ? { ...x, active: !w.active } : x)))
      toast.success(w.active ? `${w.name} deactivated` : `${w.name} activated`)
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteWorker(id)
      setWorkers((prev) => prev.filter((w) => w.id !== id))
      toast.success("Worker deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search workers..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        {hasPerm(permissions, "labour.write") && <Button size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-2" />Add Worker</Button>}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border bg-card shadow-sm">
          <EmptyState
            icon={Users}
            title="No workers yet"
            description="Add your first labour or operator"
          />
        </div>
      ) : (
        <FadeIn delay={0.05}>
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Name</th>
                  <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Type</th>
                  <th className="text-left p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Pay Cycle</th>
                  <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Rate</th>
                  <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Att.</th>
                  <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Pmts</th>
                  <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Advance O/S</th>
                  <th className="text-center p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Status</th>
                  <th className="text-right p-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((w) => {
                  const outstanding = advanceBalances.get(w.id) || 0
                  return (
                    <tr key={w.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-2 h-2 rounded-full ${w.active ? "bg-emerald-500" : "bg-gray-300"}`} />
                          <span className="font-medium">{w.name}</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant={w.type === "LABOUR" ? "default" : "secondary"} className="text-2xs">
                          {w.type}
                        </Badge>
                      </td>
                      <td className="p-3 text-muted-foreground">{w.payCycle === "MONTHLY" ? "Monthly" : "Weekly"}</td>
                      <td className="p-3 text-right">
                        {w.wageType === "DAILY" ? formatCurrency(w.dailyWage) + "/day" : formatCurrency(w.fixedSalary) + "/mo"}
                      </td>
                      <td className="p-3 text-center">{w._count.attendances}</td>
                      <td className="p-3 text-center">{w._count.labourPayments}</td>
                      <td className="p-3 text-right">
                        {outstanding > 0 ? (
                          <Badge variant="outline" className="text-2xs text-amber-600 border-amber-300">
                            {formatCurrency(outstanding)}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {w.active ? (
                          <Badge variant="outline" className="text-2xs text-emerald-600">Active</Badge>
                        ) : (
                          <Badge variant="outline" className="text-2xs text-muted-foreground">Inactive</Badge>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(w)} title="Edit">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => handleToggleActive(w)}
                            title={w.active ? "Deactivate" : "Activate"}
                          >
                            <Power className={`h-3.5 w-3.5 ${w.active ? "text-amber-500" : "text-emerald-500"}`} />
                          </Button>
                          {canDelete && (
                            <AlertDialog>
                              <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>} />
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete {w.name}?</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    This will permanently delete the worker along with their attendance, advance and payment history. This action cannot be undone.
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(w.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        </FadeIn>
      )}

      <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) setEditingWorker(null) }}>
        <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-600 to-emerald-500 px-6 pt-6 pb-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                {editingWorker ? <Pencil className="h-5 w-5 text-white" /> : <UserPlus className="h-5 w-5 text-white" />}
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-white">{editingWorker ? "Edit Worker" : "Add Worker"}</DialogTitle>
                <DialogDescription className="text-sm text-emerald-100 mt-0.5">
                  {editingWorker ? "Update worker details" : "Register a new worker"}
                </DialogDescription>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="px-6 pt-5 pb-4 space-y-4 max-h-[70vh] overflow-y-auto">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Full Name</label>
              <div className="relative">
                <Users className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="pl-9" placeholder="e.g. Ram Kumar" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Type</label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: (v ?? "LABOUR") as "LABOUR" | "OPERATOR" })}>
                  <SelectTrigger><Briefcase className="h-4 w-4 mr-2 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LABOUR">Labour</SelectItem>
                    <SelectItem value="OPERATOR">Operator</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Wage Type</label>
                <Select value={form.wageType} onValueChange={(v) => setForm({ ...form, wageType: (v ?? "DAILY") as "DAILY" | "FIXED" })}>
                  <SelectTrigger><Clock className="h-4 w-4 mr-2 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DAILY">Daily Wage</SelectItem>
                    <SelectItem value="FIXED">Fixed (Monthly)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField icon={IndianRupee} label={form.wageType === "DAILY" ? "Daily Wage (₹)" : "Monthly Salary (₹)"}>
                <Input type="number" step="0.01" value={form.wageType === "DAILY" ? form.dailyWage : form.fixedSalary}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0
                    setForm({ ...form, ...(form.wageType === "DAILY" ? { dailyWage: val } : { fixedSalary: val }) })
                  }}
                  className="pl-9" placeholder={form.wageType === "DAILY" ? "e.g. 500" : "e.g. 15000"} />
              </FormField>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Pay Cycle</label>
                <Select value={form.payCycle} onValueChange={(v) => setForm({ ...form, payCycle: (v ?? "WEEKLY") as "WEEKLY" | "MONTHLY" })}>
                  <SelectTrigger><Wallet className="h-4 w-4 mr-2 text-muted-foreground" /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WEEKLY">Weekly</SelectItem>
                    <SelectItem value="MONTHLY">Monthly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField icon={Phone} label="Phone">
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="pl-9" placeholder="e.g. 9876543210" />
              </FormField>
              <FormField icon={FileText} label="Joining Date">
                <Input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className="pl-9" />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField icon={CreditCard} label="Aadhaar Number">
                <Input value={form.aadhaar} onChange={(e) => setForm({ ...form, aadhaar: e.target.value })} className="pl-9" placeholder="e.g. 1234 5678 9012" />
              </FormField>
              <FormField icon={FileText} label="PAN">
                <Input value={form.pan} onChange={(e) => setForm({ ...form, pan: e.target.value })} className="pl-9" placeholder="e.g. ABCDE1234F" />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField icon={Landmark} label="Bank Name">
                <Input value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })} className="pl-9" placeholder="e.g. SBI" />
              </FormField>
              <FormField icon={Landmark} label="IFSC">
                <Input value={form.ifsc} onChange={(e) => setForm({ ...form, ifsc: e.target.value })} className="pl-9" placeholder="e.g. SBIN0000000" />
              </FormField>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Bank Account No.</label>
              <div className="relative">
                <Landmark className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={form.bankAccount} onChange={(e) => setForm({ ...form, bankAccount: e.target.value })} className="pl-9" placeholder="Account number" />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Address</label>
              <Textarea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Village, district..." />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes</label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Any remarks" />
            </div>

            {editingWorker && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="text-xs text-muted-foreground">
                  Tip: use the power icon in the list to activate/deactivate this worker instead of deleting.
                  Deleting removes all attendance and payment history permanently.
                </p>
              </div>
            )}

            <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}
                className="bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white shadow-sm">
                {submitting ? (
                  <><span className="animate-spin mr-2 inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />Saving...</>
                ) : editingWorker ? "Update Worker" : "Add Worker"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
