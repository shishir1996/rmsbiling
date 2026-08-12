"use client"

import { useRouter } from "next/navigation"
import { useState, useCallback, useRef } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { invoiceSchema, type InvoiceFormData } from "@/lib/validations"
import { createInvoice, updateInvoice } from "@/actions/invoices"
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
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Loader2, Calculator } from "lucide-react"
import { formatCurrency, getGstRateWithConfig, type GstConfig } from "@/lib/utils"
import { PAYMENT_MODES, PAYMENT_STATUS, FUNDED_BY_OPTIONS } from "@/config/constants"

type CustomerType = { id: string; companyName: string | null; type: string; state: string | null; gstin: string | null; billingAddress: string | null; deliveryAddress: string | null }
type VehicleType = { id: string; regNumber: string; type: string; capacity: number | null }
type ProductType = { id: string; name: string; price: number; unit: string }
type SettingsMap = Record<string, string>

const DEFAULT_GST_CONFIG: GstConfig = { cgstRate: 9, sgstRate: 9, igstRate: 18 }

export function InvoiceForm({
  customers,
  vehicles,
  products,
  settings,
  gstConfig,
  defaultValues,
  invoiceId,
}: {
  customers: CustomerType[]
  vehicles: VehicleType[]
  products: ProductType[]
  settings: SettingsMap
  gstConfig?: GstConfig
  defaultValues?: Partial<InvoiceFormData>
  invoiceId?: string
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerType | null>(null)
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<ProductType | null>(null)

  const form = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema) as any,
    defaultValues: {
      date: new Date().toISOString().split("T")[0],
      customerId: "",
      vehicleId: "",
      productId: "",
      quantity: 0,
      rate: 0,
      loadingCharges: 0,
      transportCharges: 0,
      discount: 0,
      paymentMode: "CASH",
      paymentStatus: "PENDING",
      receivedBy: "",
      remarks: "",
      status: "FINAL",
      transportFundedByOwner: false,
      dispatchDate: "",
      dispatchTime: "",
      loadedQuantity: undefined,
      deliveryAddress: "",
      ...defaultValues,
    },
  })

  const quantity = form.watch("quantity")
  const rate = form.watch("rate")
  const loadingCharges = form.watch("loadingCharges")
  const transportCharges = form.watch("transportCharges")
  const discount = form.watch("discount")

  // Bidirectional total: qty × rate = total, user can edit any two
  const [totalInput, setTotalInput] = useState<number | "">("")
  const lastEdited = useRef<"qty" | "rate" | "total">("qty")

  // Sync total when qty/rate change (unless user just edited total)
  const prevQtyRef = useRef(quantity)
  const prevRateRef = useRef(rate)
  if (quantity !== prevQtyRef.current || rate !== prevRateRef.current) {
    if (lastEdited.current !== "total" && quantity > 0 && rate > 0) {
      setTotalInput(Math.round(quantity * rate * 100) / 100)
    } else if (lastEdited.current === "qty" && quantity > 0 && typeof totalInput === "number" && totalInput > 0) {
      const newRate = Math.round((totalInput / quantity) * 100) / 100
      if (newRate !== rate) form.setValue("rate", newRate)
    } else if (lastEdited.current === "rate" && rate > 0 && typeof totalInput === "number" && totalInput > 0) {
      const newQty = Math.round(totalInput / rate)
      if (newQty !== quantity) form.setValue("quantity", newQty)
    }
    prevQtyRef.current = quantity
    prevRateRef.current = rate
  }

  const subtotal = quantity * rate
  const beforeGst = subtotal + loadingCharges + transportCharges - discount
  const isGst = selectedCustomer?.type === "GST"
  const activeConfig = gstConfig || DEFAULT_GST_CONFIG
  const gstRate = getGstRateWithConfig(selectedCustomer?.state, activeConfig)
  const cgst = isGst ? (beforeGst * gstRate.cgst) / 100 : 0
  const sgst = isGst ? (beforeGst * gstRate.sgst) / 100 : 0
  const igst = isGst ? (beforeGst * gstRate.igst) / 100 : 0
  const totalGstPercent = gstRate.cgst + gstRate.sgst + gstRate.igst
  const grandTotal = beforeGst + cgst + sgst + igst

  const onCustomerChange = useCallback(
    (id: string | null) => {
      if (!id) return
      const customer = customers.find((c) => c.id === id) || null
      setSelectedCustomer(customer)
      form.setValue("customerId", id)
      if (customer) {
        const address = customer.deliveryAddress || customer.billingAddress || ""
        const current = form.getValues("deliveryAddress")
        if (!current) form.setValue("deliveryAddress", address)
      }
    },
    [customers, form]
  )

  const onVehicleChange = useCallback(
    (id: string | null) => {
      if (!id) return
      const vehicle = vehicles.find((v) => v.id === id) || null
      setSelectedVehicle(vehicle)
      form.setValue("vehicleId", id)
    },
    [vehicles, form]
  )

  const onProductChange = useCallback(
    (id: string | null) => {
      if (!id) return
      const product = products.find((p) => p.id === id) || null
      setSelectedProduct(product)
      form.setValue("productId", id)
      if (product) form.setValue("rate", product.price)
    },
    [products, form]
  )

  async function onSubmit(data: InvoiceFormData) {
    setLoading(true)
    try {
      if (invoiceId) {
        const invoice = await updateInvoice(invoiceId, data)
        toast.success(`Invoice ${invoice.invoiceNumber} updated`)
        router.push(`/invoices/${invoice.id}`)
      } else {
        const invoice = await createInvoice(data)
        toast.success(`Invoice ${invoice.invoiceNumber} created`)
        router.push(`/invoices/${invoice.id}`)
      }
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save invoice")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Customer & Product</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Invoice Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="customerId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Customer</FormLabel>
                        <SearchableSelect
                          items={customers.map((c) => ({
                            label: `${c.companyName} (${c.type === "GST" ? "GST" : "Non-GST"})`,
                            value: c.id,
                          }))}
                          value={field.value ?? ""}
                          onValueChange={onCustomerChange}
                          placeholder="Select customer"
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="productId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Product</FormLabel>
                        <SearchableSelect
                          items={products.map((p) => ({
                            label: `${p.name} - ${formatCurrency(p.price)}/${p.unit}`,
                            value: p.id,
                          }))}
                          value={field.value ?? ""}
                          onValueChange={onProductChange}
                          placeholder="Select product"
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="vehicleId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Vehicle</FormLabel>
                        <SearchableSelect
                          items={vehicles.map((v) => ({
                            label: `${v.regNumber} (${v.capacity} bricks)`,
                            value: v.id,
                          }))}
                          value={field.value ?? ""}
                          onValueChange={onVehicleChange}
                          placeholder="Select vehicle (optional)"
                        />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Quantity & Pricing</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-4">
                  <FormField
                    control={form.control}
                    name="quantity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Quantity (bricks)</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" {...field}
                            onChange={(e) => {
                              lastEdited.current = "qty"
                              field.onChange(e)
                            }} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="rate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Rate per Brick (₹)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" {...field}
                            onChange={(e) => {
                              lastEdited.current = "rate"
                              field.onChange(e)
                            }} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Total (₹)</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={totalInput}
                      placeholder="0"
                      onChange={(e) => {
                        lastEdited.current = "total"
                        const val = parseFloat(e.target.value) || 0
                        setTotalInput(val || "")
                        if (val > 0) {
                          if (quantity > 0) {
                            const newRate = Math.round((val / quantity) * 100) / 100
                            form.setValue("rate", newRate)
                          } else if (rate > 0) {
                            const newQty = Math.round(val / rate)
                            form.setValue("quantity", newQty)
                          }
                        }
                      }}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="loadingCharges"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Loading Charges</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="transportCharges"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Transport Charges</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Dispatch Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <FormField
                    control={form.control}
                    name="dispatchDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dispatch Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="dispatchTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dispatch Time</FormLabel>
                        <FormControl>
                          <Input type="time" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="loadedQuantity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Loaded Quantity</FormLabel>
                        <FormControl>
                          <Input type="number" min="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="deliveryAddress"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Delivery Address</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Delivery address (auto-filled from customer)"
                          className="resize-none"
                          rows={2}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Payment & Status</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-4">
                  <FormField
                    control={form.control}
                    name="paymentMode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Payment Mode</FormLabel>
                        <Select onValueChange={(v) => field.onChange(v ?? "")} value={field.value ?? ""}>
                          <SelectTrigger>
                            <SelectValue />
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
                    name="paymentStatus"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Payment Status</FormLabel>
                        <Select onValueChange={(v) => field.onChange(v ?? "")} value={field.value ?? ""}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(PAYMENT_STATUS).map(([key, val]) => (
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
                    name="receivedBy"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Received by (Owner)</FormLabel>
                        <Select onValueChange={(v) => field.onChange(v ?? "")} value={field.value ?? ""}>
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

                  <FormField
                    control={form.control}
                    name="discount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Discount</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Invoice Status</FormLabel>
                        <Select onValueChange={(v) => field.onChange(v ?? "")} value={field.value ?? ""}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DRAFT">Draft</SelectItem>
                            <SelectItem value="FINAL">Final</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="remarks"
                  render={({ field }) => (
                    <FormItem className="mt-4">
                      <FormLabel>Remarks</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Optional remarks"
                          className="resize-none"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Calculator className="h-4 w-4" />
                  Calculation Summary
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {selectedCustomer && (
                  <Badge
                    variant={isGst ? "default" : "secondary"}
                    className="w-full justify-center"
                  >
                    {isGst ? "GST Tax Invoice" : "Non-GST Delivery Challan"}
                  </Badge>
                )}

                {selectedVehicle && (
                  <div className="text-xs text-muted-foreground">
                    <p>Vehicle: {selectedVehicle.regNumber}</p>
                    <p>Capacity: {selectedVehicle.capacity} bricks</p>
                  </div>
                )}

                {selectedVehicle && (
                  <FormField
                    control={form.control}
                    name="transportFundedByOwner"
                    render={({ field }) => (
                      <label className="flex items-start gap-2.5 text-xs cursor-pointer rounded-lg border p-3 bg-muted/30 hover:bg-muted/50 transition-colors">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 accent-primary"
                          checked={field.value ?? false}
                          onChange={(e) => field.onChange(e.target.checked)}
                        />
                        <span>
                          <span className="font-medium text-foreground">
                            Transport funded by owner (Vishnu Enterprise)
                          </span>
                          <br />
                          <span className="text-muted-foreground">
                            Auto-adds the trip fee to Expenses. Uncheck if the customer funded the transport.
                          </span>
                        </span>
                      </label>
                    )}
                  />
                )}

                <Separator />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Loading</span>
                    <span>{formatCurrency(loadingCharges)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Transport</span>
                    <span>{formatCurrency(transportCharges)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Discount</span>
                    <span className="text-destructive">-{formatCurrency(discount)}</span>
                  </div>

                  {isGst && (
                    <>
                      <Separator />
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">
                          GST @{totalGstPercent}%
                        </span>
                        <span>{formatCurrency(cgst + sgst + igst)}</span>
                      </div>
                    </>
                  )}

                  <Separator />
                  <div className="flex justify-between font-bold text-base">
                    <span>Grand Total</span>
                    <span>{formatCurrency(grandTotal)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="flex gap-2">
              <Button
                type="submit"
                className="flex-1"
                disabled={loading || subtotal === 0}
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                {invoiceId ? "Update Invoice" : form.watch("status") === "DRAFT" ? "Save Draft" : "Create Invoice"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => router.back()}
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  )
}

function Separator() {
  return <div className="border-t" />
}
