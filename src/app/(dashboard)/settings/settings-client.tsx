"use client"

import { useState, useRef } from "react"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { Loader2, Save, Stamp, Signature, Upload, X, Plus, Pencil, Trash2, ListTree } from "lucide-react"
import { updateSettings } from "@/actions/settings"
import { createExpenseCategory, updateExpenseCategory, deleteExpenseCategory } from "@/actions/expense-categories"
import { DEFAULT_SETTINGS, EXPENSE_GROUPS } from "@/config/constants"
import { PageShell } from "@/components/layout/page-shell"
import { UsersManager } from "./users-manager"

type ExpenseCategory = {
  id: string
  name: string
  description: string | null
  group: string
  gstEligible: boolean
  incomeTaxDeductible: boolean
  capitalAsset: boolean
  cashOutflow: boolean
  manufacturingCost: boolean
  isBankDeposit: boolean
  defaultGstRate: number
  active: boolean
  sortOrder: number
}

const settingFields = [
  { key: "companyName", label: "Company Name", type: "text" },
  { key: "brandName", label: "Brand Name", type: "text" },
  { key: "address", label: "Address", type: "textarea" },
  { key: "phone", label: "Phone (one per line or comma-separated)", type: "textarea" },
  { key: "email", label: "Email", type: "email" },
  { key: "gstin", label: "GSTIN", type: "text" },
  { key: "bankDetails", label: "Bank Details", type: "textarea" },
  { key: "upiQr", label: "UPI QR Code URL", type: "text" },
  { key: "invoicePrefix", label: "Invoice Number Prefix", type: "text" },
  { key: "nonGstDocumentType", label: "Non-GST Document Type", type: "text" },
  { key: "termsAndConditions", label: "Terms & Conditions", type: "textarea" },
  { key: "authorisedSignatory", label: "Authorised Signatory", type: "text" },
]

const gstConfigFields = [
  { key: "gstCgstRate", label: "CGST Rate (%)", type: "number" },
  { key: "gstSgstRate", label: "SGST Rate (%)", type: "number" },
  { key: "gstIgstRate", label: "IGST Rate (%)", type: "number" },
]

const plantFields = [
  { key: "plantLatitude", label: "Plant Latitude", type: "number" },
  { key: "plantLongitude", label: "Plant Longitude", type: "number" },
  { key: "lightRainMm", label: "Slow-rain limit (mm/h)", type: "number" },
  { key: "heavyRainMm", label: "Speedy-rain threshold (mm/h)", type: "number" },
  { key: "profitBand", label: "Profit threshold (%)", type: "number" },
  { key: "bearableBand", label: "Bearable (%)", type: "number" },
  { key: "stopBand", label: "Stop below (%)", type: "number" },
]

export function SettingsClient({
  settings,
  categories: initialCats,
  isOwner,
  canManageUsers,
}: {
  settings: Record<string, string>
  categories: ExpenseCategory[]
  isOwner: boolean
  canManageUsers: boolean
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [stampFile, setStampFile] = useState<File | null>(null)
  const [signatureFile, setSignatureFile] = useState<File | null>(null)
  const [stampPreview, setStampPreview] = useState<string | null>(null)
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null)
  const stampRef = useRef<HTMLInputElement>(null)
  const signatureRef = useRef<HTMLInputElement>(null)
  const [categories, setCategories] = useState(initialCats)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<ExpenseCategory | null>(null)
  const [catForm, setCatForm] = useState({
    name: "",
    description: "",
    group: "OTHER",
    gstEligible: false,
    incomeTaxDeductible: true,
    capitalAsset: false,
    cashOutflow: true,
    manufacturingCost: false,
    isBankDeposit: false,
    defaultGstRate: 0,
    active: true,
  })
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const field of [...settingFields, ...gstConfigFields, ...plantFields]) {
      initial[field.key] = settings[field.key] || DEFAULT_SETTINGS[field.key as keyof typeof DEFAULT_SETTINGS] || ""
    }
    return initial
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const formData = new FormData()
      for (const [key, value] of Object.entries(values)) {
        formData.append(key, value)
      }
      if (stampFile) formData.append("stampImage", stampFile)
      if (signatureFile) formData.append("signatureImage", signatureFile)
      await updateSettings(formData)
      toast.success("Settings saved successfully")
      setStampFile(null)
      setSignatureFile(null)
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save settings")
    } finally {
      setLoading(false)
    }
  }

  function update(key: string, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function handleStampChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      setStampFile(file)
      setStampPreview(URL.createObjectURL(file))
    }
  }

  function handleSignatureChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      setSignatureFile(file)
      setSignaturePreview(URL.createObjectURL(file))
    }
  }

  const existingStamp = settings.stampImage
  const existingSignature = settings.signatureImage
  const [catSubmitting, setCatSubmitting] = useState(false)

  function resetCatForm() {
    setCatForm({
      name: "",
      description: "",
      group: "OTHER",
      gstEligible: false,
      incomeTaxDeductible: true,
      capitalAsset: false,
      cashOutflow: true,
      manufacturingCost: false,
      isBankDeposit: false,
      defaultGstRate: 0,
      active: true,
    })
  }

  function startEditCat(cat: ExpenseCategory) {
    setEditingCat(cat)
    setCatForm({
      name: cat.name,
      description: cat.description || "",
      group: cat.group,
      gstEligible: cat.gstEligible,
      incomeTaxDeductible: cat.incomeTaxDeductible,
      capitalAsset: cat.capitalAsset,
      cashOutflow: cat.cashOutflow,
      manufacturingCost: cat.manufacturingCost,
      isBankDeposit: cat.isBankDeposit,
      defaultGstRate: cat.defaultGstRate,
      active: cat.active,
    })
    setSheetOpen(true)
  }

  async function handleCatSubmit(e: React.FormEvent) {
    e.preventDefault()
    setCatSubmitting(true)
    try {
      if (editingCat) {
        await updateExpenseCategory(editingCat.id, catForm)
        setCategories((prev) => prev.map((c) => c.id === editingCat.id ? { ...c, ...catForm } : c))
        toast.success("Category updated")
      } else {
        const created = await createExpenseCategory(catForm)
        setCategories((prev) => [...prev, created])
        toast.success("Category created")
      }
      setSheetOpen(false)
      setEditingCat(null)
      resetCatForm()
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save category")
    } finally {
      setCatSubmitting(false)
    }
  }

  async function handleDeleteCat(id: string) {
    try {
      await deleteExpenseCategory(id)
      setCategories((prev) => prev.filter((c) => c.id !== id))
      toast.success("Category deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    }
  }

  return (
    <PageShell
      title="Settings"
      description="Manage company information and preferences"
    >
      <div className="space-y-6">
      {canManageUsers && <UsersManager canManage={canManageUsers} />}

      <form onSubmit={handleSubmit}>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="rounded-lg bg-primary/10 p-2">
              <Save className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Company Information</h2>
              <p className="text-xs text-muted-foreground">Update your business details</p>
            </div>
          </div>
          {!isOwner && (
            <p className="mb-4 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              You have read-only access to settings.
            </p>
          )}
          <div className="space-y-4">
            {settingFields.map((field) => (
              <div key={field.key}>
                <label className="text-sm font-medium mb-1 block">
                  {field.label}
                </label>
                {field.type === "textarea" ? (
                  <Textarea
                    value={values[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                    className="resize-none"
                    rows={field.key === "address" ? 4 : field.key === "termsAndConditions" ? 6 : field.key === "phone" ? 2 : 3}
                  />
                ) : (
                  <Input
                    type={field.type}
                    value={values[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                  />
                )}
              </div>
            ))}

            <div className="border-t pt-5 mt-6">
              <h3 className="text-sm font-semibold mb-1">Tax Configuration</h3>
              <p className="text-xs text-muted-foreground mb-4">GST rates applied to all invoices. CGST + SGST used for intra-state (Jharkhand), IGST for inter-state sales.</p>
              <div className="grid gap-4 sm:grid-cols-3">
                {gstConfigFields.map((field) => (
                  <div key={field.key}>
                    <label className="text-sm font-medium mb-1 block">{field.label}</label>
                    <Input
                      type={field.type}
                      value={values[field.key]}
                      onChange={(e) => update(field.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="border-t pt-5 mt-6">
              <h3 className="text-sm font-semibold mb-1">Plant & Prediction</h3>
              <p className="text-xs text-muted-foreground mb-4">
                Weather point for the factory (long-press your site in Google Maps for exact numbers), rain sensitivity, and the shift-utilization bands used by the Tomorrow RUN/CLOSE decision on the Daily Cost Sheet.
              </p>
              <div className="grid gap-4 sm:grid-cols-3">
                {plantFields.map((field) => (
                  <div key={field.key}>
                    <label className="text-sm font-medium mb-1 block">{field.label}</label>
                    <Input
                      type={field.type}
                      value={values[field.key]}
                      onChange={(e) => update(field.key, e.target.value)}
                    />
                  </div>
                ))}
                <div>
                  <label className="text-sm font-medium mb-1 block">Recovery hour after rain</label>
                  <Select
                    value={values.recoveryHour || "true"}
                    onValueChange={(v) => update("recoveryHour", v ?? "true")}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">On — +1h site cleanup after rain</SelectItem>
                      <SelectItem value="false">Off — only the wet hours count</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-2xs text-muted-foreground mt-2">
                Bands: ≥{values.profitBand || 60}% of the 7h shift = profitable (RUN) · ≥{values.bearableBand || 50}% = bearable · below {values.stopBand || 45}% = non-bearable (STOP). Rain speed per shift-hour: below {values.lightRainMm || 1}mm/h = workers continue (0h lost) · {values.lightRainMm || 1}–{values.heavyRainMm || 2.5}mm/h = half hour lost · ≥{values.heavyRainMm || 2.5}mm/h = speedy rain, hour lost. Break 1–2 PM and rain after 5 PM never count.
              </p>
            </div>

            <div className="border-t pt-5 mt-6">
              <h3 className="text-sm font-semibold mb-1">Invoice Signatures</h3>
              <p className="text-xs text-muted-foreground mb-4">Upload company stamp and director signature for automatic placement on GST bills</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border bg-muted/10 p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Stamp className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Company Stamp</span>
                  </div>
                  {(stampPreview || existingStamp) && (
                    <div className="relative mb-3">
                      <img
                        src={stampPreview || existingStamp || ""}
                        alt="Company stamp"
                        className="max-h-28 rounded border object-contain bg-white"
                      />
                      {stampPreview && (
                        <button type="button" onClick={() => { setStampFile(null); setStampPreview(null) }} className="absolute top-1 right-1 rounded-full bg-background/80 p-1 hover:bg-destructive hover:text-destructive-foreground transition-colors">
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                  <input
                    ref={stampRef}
                    type="file"
                    accept="image/*"
                    onChange={handleStampChange}
                    className="hidden"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={() => stampRef.current?.click()} className="w-full">
                    <Upload className="h-3.5 w-3.5 mr-2" />
                    {stampPreview ? "Change" : existingStamp ? "Replace" : "Upload"} Stamp
                  </Button>
                </div>

                <div className="rounded-lg border bg-muted/10 p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Signature className="h-4 w-4 text-primary" />
                    <span className="text-sm font-medium">Director Signature</span>
                  </div>
                  {(signaturePreview || existingSignature) && (
                    <div className="relative mb-3">
                      <img
                        src={signaturePreview || existingSignature || ""}
                        alt="Director signature"
                        className="max-h-28 rounded border object-contain bg-white"
                      />
                      {signaturePreview && (
                        <button type="button" onClick={() => { setSignatureFile(null); setSignaturePreview(null) }} className="absolute top-1 right-1 rounded-full bg-background/80 p-1 hover:bg-destructive hover:text-destructive-foreground transition-colors">
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                  <input
                    ref={signatureRef}
                    type="file"
                    accept="image/*"
                    onChange={handleSignatureChange}
                    className="hidden"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={() => signatureRef.current?.click()} className="w-full">
                    <Upload className="h-3.5 w-3.5 mr-2" />
                    {signaturePreview ? "Change" : existingSignature ? "Replace" : "Upload"} Signature
                  </Button>
                </div>
              </div>
            </div>

            {isOwner ? (
            <Button type="submit" disabled={loading} className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Settings
            </Button>
            ) : (
              <Button type="button" disabled className="opacity-60 cursor-not-allowed">
                <Save className="h-4 w-4 mr-2" />
                Settings are read-only
              </Button>
            )}
          </div>
        </div>
      </form>

      {/* Expense Categories */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2">
              <ListTree className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Expense Categories</h2>
              <p className="text-xs text-muted-foreground">Manage categories and tax classification flags</p>
            </div>
          </div>
          <Dialog open={sheetOpen} onOpenChange={(v) => { setSheetOpen(v); if (!v) { setEditingCat(null); resetCatForm() } }}>
            {isOwner && <Button size="sm" onClick={() => setSheetOpen(true)}><Plus className="h-4 w-4 mr-2" />Add Category</Button>}
            <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
              <div className="bg-gradient-to-r from-violet-600 to-purple-600 px-6 pt-6 pb-8">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
                    <ListTree className="h-5 w-5 text-white" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold text-white">{editingCat ? "Edit Category" : "Add Category"}</DialogTitle>
                    <DialogDescription className="text-sm text-violet-100 mt-0.5">
                      {editingCat ? "Update category details and tax flags" : "Create a new expense category"}
                    </DialogDescription>
                  </div>
                </div>
              </div>
              <form onSubmit={handleCatSubmit} className="px-6 pt-5 pb-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Name</label>
                  <Input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required placeholder="e.g. Rent" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Description</label>
                  <Textarea value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} placeholder="Optional description" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Group</label>
                    <Select value={catForm.group} onValueChange={(v) => setCatForm({ ...catForm, group: v ?? "" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(EXPENSE_GROUPS).map(([key, val]) => (
                          <SelectItem key={key} value={key}>{val}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Default GST Rate (%)</label>
                    <Input type="number" step="0.01" value={catForm.defaultGstRate} onChange={(e) => setCatForm({ ...catForm, defaultGstRate: parseFloat(e.target.value) || 0 })} />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Tax Classification Flags</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { key: "gstEligible", label: "GST Input Tax Credit" },
                      { key: "incomeTaxDeductible", label: "Income Tax Deductible" },
                      { key: "capitalAsset", label: "Capital Asset" },
                      { key: "cashOutflow", label: "Cash Outflow" },
                      { key: "manufacturingCost", label: "Manufacturing Cost" },
                      { key: "active", label: "Active" },
                    ].map(({ key, label }) => (
                      <label key={key} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs cursor-pointer hover:bg-muted/50 transition-colors has-checked:border-violet-400 has-checked:bg-violet-50 dark:has-checked:bg-violet-950/20">
                        <input
                          type="checkbox"
                          checked={(catForm as any)[key]}
                          onChange={(e) => setCatForm({ ...catForm, [key]: e.target.checked })}
                          className="h-3.5 w-3.5 rounded border-gray-300 accent-violet-600"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
                <label className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-3 text-xs cursor-pointer hover:bg-emerald-100/50 transition-colors has-checked:border-emerald-500 has-checked:bg-emerald-100/70 dark:has-checked:bg-emerald-950/40">
                  <input
                    type="checkbox"
                    checked={catForm.isBankDeposit}
                    onChange={(e) => setCatForm({ ...catForm, isBankDeposit: e.target.checked })}
                    className="mt-0.5 h-3.5 w-3.5 rounded accent-emerald-600"
                  />
                  <span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">Bank Deposit category</span>
                    <br />
                    <span className="text-emerald-600/80 dark:text-emerald-500/80">
                      Entries in this category are recorded as bank deposits (credits) on the Bank page —
                      never counted as expenses.
                    </span>
                  </span>
                </label>
                <DialogFooter className="-mx-6 -mb-4 mt-6 px-6 py-4 border-t bg-muted/30">
                  <Button type="button" variant="outline" onClick={() => { setSheetOpen(false); setEditingCat(null); resetCatForm() }}>Cancel</Button>
                  <Button type="submit" disabled={catSubmitting}
                    className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white shadow-sm">
                    {catSubmitting ? (
                      <><span className="animate-spin mr-2 inline-block h-4 w-4 border-2 border-white/30 border-t-white rounded-full" />Saving...</>
                    ) : editingCat ? "Update Category" : "Create Category"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="text-left p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Name</th>
                <th className="text-left p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Group</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">GST</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">IT Deduct</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Capital</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Mfg Cost</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">GST Rate</th>
                <th className="text-center p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Active</th>
                <th className="text-right p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat.id} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="p-2 font-medium">{cat.name}</td>
                  <td className="p-2 text-muted-foreground text-xs">
                    {EXPENSE_GROUPS[cat.group as keyof typeof EXPENSE_GROUPS] || cat.group}
                  </td>
                  <td className="p-2 text-center">{cat.gstEligible ? <Badge variant="default" className="text-2xs">Yes</Badge> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="p-2 text-center">{cat.incomeTaxDeductible ? <Badge variant="default" className="text-2xs">Yes</Badge> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="p-2 text-center">{cat.capitalAsset ? <Badge variant="default" className="text-2xs">Yes</Badge> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="p-2 text-center">{cat.manufacturingCost ? <Badge variant="default" className="text-2xs">Yes</Badge> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="p-2 text-center">{cat.defaultGstRate > 0 ? `${cat.defaultGstRate}%` : "—"}</td>
                  <td className="p-2 text-center">{cat.active ? <Badge variant="outline" className="text-2xs text-emerald-600">Active</Badge> : <Badge variant="outline" className="text-2xs text-muted-foreground">Inactive</Badge>}</td>
                  <td className="p-2 text-right">
                    <div className="flex justify-end gap-1">
                      {isOwner && (
                        <>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => startEditCat(cat)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="h-7 w-7 text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>} />
                        <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                          <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
                            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                              <Trash2 className="h-6 w-6 text-white" />
                            </div>
                            <AlertDialogTitle className="text-lg font-semibold text-white">Delete Category?</AlertDialogTitle>
                            <AlertDialogDescription className="text-sm text-rose-100 mt-1">Expenses in this category will be unlinked but not deleted.</AlertDialogDescription>
                          </div>
                          <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDeleteCat(cat.id)} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete Category</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </PageShell>
  )
}
