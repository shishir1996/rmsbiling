"use client"

import { useRouter } from "next/navigation"
import { useState, useMemo, useRef, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { expenseSchema, type ExpenseFormData } from "@/lib/validations"
import { createExpense, updateExpense } from "@/actions/expenses"
import { getExpenseCategories } from "@/actions/expense-categories"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Loader2, Upload, X, FileText, Info } from "lucide-react"
import { EXPENSE_GROUPS, FUNDED_BY_OPTIONS, PAYMENT_MODES } from "@/config/constants"
import { formatCurrency } from "@/lib/utils"

type ExpenseCategory = {
  id: string
  name: string
  group: string
  gstEligible: boolean
  incomeTaxDeductible: boolean
  capitalAsset: boolean
  cashOutflow: boolean
  manufacturingCost: boolean
  isBankDeposit: boolean
  defaultGstRate: number
}

export function ExpenseForm({
  defaultValues,
  expenseId,
  existingAttachment,
  existingAttachmentName,
}: {
  defaultValues?: Partial<ExpenseFormData>
  expenseId?: string
  existingAttachment?: string
  existingAttachmentName?: string
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [removeAttachment, setRemoveAttachment] = useState(false)
  const [categories, setCategories] = useState<ExpenseCategory[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getExpenseCategories().then(setCategories)
  }, [])

  const form = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      date: new Date().toISOString().split("T")[0],
      category: "",
      expenseCategoryId: "",
      amount: 0,
      gstAmount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      vendorName: "",
      vendorGstin: "",
      invoiceNumber: "",
      description: "",
      paymentMode: "CASH",
      fundedBy: "",
      fundingSource: "BANK",
      collectedAmount: 0,
      selfFundedAmount: 0,
      deductFromBank: false,
      notes: "",
      ...defaultValues,
    },
  })

  const watchExpenseCategoryId = form.watch("expenseCategoryId")
  const watchAmount = Number(form.watch("amount")) || 0
  const watchCgst = Number(form.watch("cgst")) || 0
  const watchSgst = Number(form.watch("sgst")) || 0
  const watchIgst = Number(form.watch("igst")) || 0
  const watchFundedBy = form.watch("fundedBy")
  const watchFundingSource = form.watch("fundingSource")
  const watchSelfFundedAmount = Number(form.watch("selfFundedAmount")) || 0
  const watchCollectedAmount = Number(form.watch("collectedAmount")) || 0

  useEffect(() => {
    form.setValue("deductFromBank", watchFundingSource === "BANK")
  }, [watchFundingSource])

  const selectedCat = useMemo(
    () => categories.find((c) => c.id === watchExpenseCategoryId),
    [categories, watchExpenseCategoryId],
  )

  const showGst = selectedCat?.gstEligible ?? false
  const isDepositCat = selectedCat?.isBankDeposit ?? false
  const isVishnuFunded = watchFundedBy === "Vishnu Enterprise"
  const totalGst = (watchCgst || 0) + (watchSgst || 0) + (watchIgst || 0)
  const totalWithGst = (watchAmount || 0) + totalGst
  const isMixed = watchFundingSource === "MIXED"
  const isCollectedCash = watchFundingSource === "COLLECTED_CASH"
  const isBankFunding = watchFundingSource === "BANK"

  function autoCalcGst() {
    if (!showGst || !watchAmount) return
    const rate = (watchAmount * (selectedCat?.defaultGstRate || 18)) / 2 / 100
    form.setValue("cgst", Math.round(rate * 100) / 100)
    form.setValue("sgst", Math.round(rate * 100) / 100)
    form.setValue("igst", 0)
  }

  async function onSubmit(data: ExpenseFormData) {
    setLoading(true)
    try {
      data.deductFromBank = data.fundingSource === "BANK"
      data.collectedAmount = data.collectedAmount || 0
      data.selfFundedAmount = data.selfFundedAmount || 0
      const formData = new FormData()
      Object.entries(data).forEach(([key, value]) => {
        formData.append(key, String(value ?? ""))
      })
      if (file) formData.append("attachment", file)
      if (removeAttachment) formData.append("removeAttachment", "true")

      if (expenseId) {
        await updateExpense(expenseId, formData)
        toast.success(isDepositCat ? "Deposit updated on Bank" : "Expense updated successfully")
      } else {
        await createExpense(formData)
        toast.success(isDepositCat ? "Deposit recorded to Bank" : "Expense created successfully")
      }

      router.push("/expenses")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save expense")
    } finally {
      setLoading(false)
    }
  }

  const groupedCats = useMemo(() => {
    const map: Record<string, ExpenseCategory[]> = {}
    for (const cat of categories) {
      const group = EXPENSE_GROUPS[cat.group as keyof typeof EXPENSE_GROUPS] || cat.group
      if (!map[group]) map[group] = []
      map[group].push(cat)
    }
    return map
  }, [categories])

  return (
    <Card>
      <CardContent className="pt-6">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expenseCategoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select
                      onValueChange={(v) => {
                        const cat = categories.find((c) => c.id === v)
                        field.onChange(v ?? "")
                        form.setValue("category", cat?.name || "")
                      }}
                      value={field.value ?? ""}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(groupedCats).map(([group, cats]) => (
                          <div key={group}>
                            <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                              {group}
                            </div>
                            {cats.map((cat) => (
                              <SelectItem key={cat.id} value={cat.id}>
                                <div className="flex items-center gap-2">
                                  {cat.name}
                                  {cat.isBankDeposit && (
                                    <Badge variant="outline" className="text-2xs px-1 py-0 h-4 text-emerald-600 border-emerald-600/30">DEP</Badge>
                                  )}
                                  {cat.capitalAsset && (
                                    <Badge variant="outline" className="text-2xs px-1 py-0 h-4">CA</Badge>
                                  )}
                                </div>
                              </SelectItem>
                            ))}
                          </div>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Category Tax Flags (info) */}
              {selectedCat && !isDepositCat && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedCat.gstEligible && <Badge variant="secondary" className="text-2xs">GST Eligible</Badge>}
                  {selectedCat.incomeTaxDeductible && <Badge variant="secondary" className="text-2xs">IT Deductible</Badge>}
                  {selectedCat.capitalAsset && <Badge variant="secondary" className="text-2xs">Capital Asset</Badge>}
                  {selectedCat.manufacturingCost && <Badge variant="secondary" className="text-2xs">Mfg Cost</Badge>}
                  {selectedCat.defaultGstRate > 0 && (
                    <Badge variant="secondary" className="text-2xs">GST: {selectedCat.defaultGstRate}%</Badge>
                  )}
                </div>
              )}

              {isDepositCat && (
                <div className="md:col-span-2 flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-3 text-xs">
                  <Info className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span className="text-emerald-700 dark:text-emerald-400">
                    <span className="font-medium">Bank Deposit category.</span>{" "}
                    This entry is recorded as a deposit (credit) on the Bank page — it will{" "}
                    <span className="font-semibold">not</span> appear in expenses or reports.
                    The deposit amount is the amount entered (GST is not added).
                  </span>
                </div>
              )}

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{isDepositCat ? "Deposit Amount" : "Amount Before GST"}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {showGst && !isDepositCat && (
                <>
                  <div className="md:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-sm font-medium">GST Split (CGST + SGST + IGST)</label>
                      <span className="text-xs text-muted-foreground">
                        Total GST: {formatCurrency(totalGst)}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      <FormField
                        control={form.control}
                        name="cgst"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">CGST</FormLabel>
                            <FormControl>
                              <Input type="number" step="0.01" min="0" placeholder="0" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="sgst"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">SGST</FormLabel>
                            <FormControl>
                              <Input type="number" step="0.01" min="0" placeholder="0" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="igst"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">IGST</FormLabel>
                            <FormControl>
                              <Input type="number" step="0.01" min="0" placeholder="0" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <div className="flex items-end">
                        <Button type="button" variant="outline" size="sm" onClick={autoCalcGst} className="w-full text-xs">
                          Auto-fill
                        </Button>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {!isDepositCat && (
                <FormField
                  control={form.control}
                  name="vendorName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Vendor / Party Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Optional" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {/* Vendor GSTIN & Invoice — shown when GST eligible */}
              {showGst && !isDepositCat && (
                <>
                  <FormField
                    control={form.control}
                    name="vendorGstin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Vendor GSTIN</FormLabel>
                        <FormControl>
                          <Input placeholder="15-character GSTIN" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="invoiceNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Invoice Number</FormLabel>
                        <FormControl>
                          <Input placeholder="Vendor invoice no." {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              <FormField
                control={form.control}
                name="paymentMode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{isDepositCat ? "Payment Mode" : "Payment Mode"}</FormLabel>
                    <Select onValueChange={(v) => field.onChange(v ?? "")} value={field.value ?? ""}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select mode" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(PAYMENT_MODES).map(([key, val]) => (
                          <SelectItem key={key} value={key}>
                            {val}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="fundedBy"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{isDepositCat ? "Deposited By" : "Funded By"}</FormLabel>
                      <Select
                        onValueChange={(v) => field.onChange(v ?? "")}
                        value={field.value ?? ""}
                      >
                      <SelectTrigger>
                        <SelectValue placeholder={isDepositCat ? "Who deposited the money?" : "Who funded this?"} />
                      </SelectTrigger>
                      <SelectContent>
                        {FUNDED_BY_OPTIONS.map((name) => (
                          <SelectItem key={name} value={name}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!isDepositCat && (
                <FormField
                  control={form.control}
                  name="fundingSource"
                  render={({ field }) => (
                    <FormItem className="md:col-span-2">
                      <FormLabel>Payment Source</FormLabel>
                      <div className="flex gap-2">
                        {[
                          { value: "COLLECTED_CASH", label: "Collected Cash", desc: "Deduct from owner wallet" },
                          { value: "BANK", label: "Bank / UPI", desc: "Deduct from bank" },
                          { value: "MIXED", label: "Mixed", desc: "Collected cash + self-funded" },
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => field.onChange(opt.value)}
                            className={`flex-1 rounded-lg border p-3 text-left transition-colors ${
                              field.value === opt.value
                                ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                                : "border-muted bg-muted/30 hover:bg-muted/50"
                            }`}
                          >
                            <span className="text-sm font-medium block">{opt.label}</span>
                            <span className="text-xs text-muted-foreground">{opt.desc}</span>
                          </button>
                        ))}
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {!isDepositCat && (isCollectedCash || isMixed) && (
                <FormField
                  control={form.control}
                  name="fundedBy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{isMixed ? "Owner (Collected Cash)" : "Deduct From"}</FormLabel>
                      <Select
                        onValueChange={(v) => field.onChange(v ?? "")}
                        value={field.value ?? ""}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select owner" />
                        </SelectTrigger>
                        <SelectContent>
                          {FUNDED_BY_OPTIONS.map((name) => (
                            <SelectItem key={name} value={name}>
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              {!isDepositCat && isMixed && (
                <>
                  <FormField
                    control={form.control}
                    name="collectedAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Collected Cash (₹)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" placeholder="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="selfFundedAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Self-Funded (₹)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" placeholder="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {totalWithGst > 0 && (watchCollectedAmount + watchSelfFundedAmount) > 0 && (
                    <div className="md:col-span-2">
                      {Math.abs(watchCollectedAmount + watchSelfFundedAmount - totalWithGst) > 0.01 ? (
                        <p className="text-xs text-red-500">
                          Total must equal {formatCurrency(totalWithGst)} — currently {formatCurrency(watchCollectedAmount + watchSelfFundedAmount)}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          Collected: {formatCurrency(watchCollectedAmount)} + Self-Funded: {formatCurrency(watchSelfFundedAmount)} = {formatCurrency(totalWithGst)} ✓
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {!isDepositCat && isBankFunding && (
                <div className="md:col-span-2 flex items-start gap-2.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs text-foreground/80">
                  <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>
                    <span className="font-medium">Bank / UPI payment.</span>{" "}
                    The full amount (incl. GST) will be deducted from the bank balance.
                  </span>
                </div>
              )}

              {!isDepositCat && isCollectedCash && (
                <div className="md:col-span-2 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs">
                  <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="text-amber-700 dark:text-amber-400">
                    <span className="font-medium">Collected Cash.</span>{" "}
                    This amount will be deducted from the selected owner's cash wallet.
                  </span>
                </div>
              )}

              {!isDepositCat && isMixed && (
                <div className="md:col-span-2 flex items-start gap-2.5 rounded-lg border border-blue-500/30 bg-blue-50 dark:bg-blue-950/20 p-3 text-xs">
                  <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span className="text-blue-700 dark:text-blue-400">
                    <span className="font-medium">Mixed payment — two sources.</span>{" "}
                    <span className="font-semibold">Collected Cash</span> = money the owner collected from customers (deducted from wallet).
                    <span className="font-semibold"> Self-Funded</span> = owner&apos;s own personal money (not from wallet).
                    Both amounts must sum to the total expense.
                  </span>
                </div>
              )}

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Optional" className="resize-none" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Notes</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Optional" className="resize-none" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {!isDepositCat && (
                <div className="md:col-span-2 space-y-2">
                  <FormLabel>Attachment (Bill / Receipt)</FormLabel>
                  {existingAttachment && !removeAttachment && (
                    <div className="flex items-center justify-between rounded-lg border bg-muted/30 p-3">
                      <a
                        href={existingAttachment}
                        target="_blank"
                        className="flex items-center gap-2 text-sm font-medium hover:underline"
                      >
                        <FileText className="h-4 w-4 text-primary" />
                        {existingAttachmentName || "View Attachment"}
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setRemoveAttachment(true)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {(!existingAttachment || removeAttachment) && (
                    <div className="flex items-center gap-3">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*,.pdf"
                        className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground cursor-pointer"
                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                      />
                      {file && (
                        <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                          {file.name}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-4">
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                {expenseId ? (isDepositCat ? "Update Deposit" : "Update Expense") : isDepositCat ? "Record Deposit" : "Save Expense"}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
