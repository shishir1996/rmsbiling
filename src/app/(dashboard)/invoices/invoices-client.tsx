"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus, Search, FileText, Eye, Download, XCircle } from "lucide-react"
import { useDebounce } from "@/hooks/use-debounce"
import { formatCurrency, formatDate } from "@/lib/utils"
import { cancelInvoice } from "@/actions/invoices"
import { toast } from "sonner"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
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

import { hasPerm } from "@/hooks/use-current-role"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
type Invoice = {
  id: string
  invoiceNumber: string
  date: Date
  type: string
  status: string
  quantity: number
  grandTotal: number
  paymentStatus: string
  customer: { companyName: string | null; gstin: string | null; type: string }
  vehicle: { regNumber: string; type: string } | null
}

export function InvoicesClient({
  invoices,
  total,
  pages,
  permissions,
}: {
  invoices: Invoice[]
  total: number
  pages: number
  permissions: string[]
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(searchParams.get("search") || "")
  const [status, setStatus] = useState(searchParams.get("status") || "")
  const [type, setType] = useState(searchParams.get("type") || "")
  const debouncedSearch = useDebounce(search)

  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set("search", debouncedSearch)
    if (status) params.set("status", status)
    if (type) params.set("type", type)
    router.push(`/invoices?${params.toString()}`)
  }, [debouncedSearch, status, type, router])

  const statusColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
    DRAFT: "outline",
    FINAL: "default",
    CANCELLED: "destructive",
  }

  const paymentColors: Record<string, "default" | "secondary" | "destructive"> = {
    PAID: "default",
    PARTIAL: "secondary",
    PENDING: "destructive",
  }

  async function handleCancel(id: string) {
    try {
      await cancelInvoice(id)
      toast.success("Invoice cancelled")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to cancel")
    }
  }

  return (
    <PageShell
      title={type === "GST" ? "Invoices" : type === "NON_GST" ? "Challans" : "Invoices & Challans"}
      description={`${total} ${type === "GST" ? "invoice" : type === "NON_GST" ? "challan" : "record"}${total !== 1 ? "s" : ""} total`}
      actions={
        hasPerm(permissions, "invoice.create") ? (
        <Link href="/invoices/new">
          <Button className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            <Plus className="h-4 w-4 mr-2" />
            New Invoice
          </Button>
        </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
        <Tabs value={type} onValueChange={(v) => setType(v || "")}>
          <TabsList variant="line">
            <TabsTrigger value="">All</TabsTrigger>
            <TabsTrigger value="GST">Invoices (GST)</TabsTrigger>
            <TabsTrigger value="NON_GST">Challans (Non-GST)</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex gap-4 flex-wrap">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by number, customer, GST, phone, vehicle..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={status} onValueChange={(value) => setStatus(value || "")}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Status</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="FINAL">Final</SelectItem>
              <SelectItem value="CANCELLED">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {invoices.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={FileText}
              title={type === "GST" ? "No invoices yet" : type === "NON_GST" ? "No challans yet" : "No records yet"}
              description={type === "GST" ? "Create your first invoice" : type === "NON_GST" ? "Create your first challan" : "Create your first invoice or challan"}
              action={
                hasPerm(permissions, "invoice.create") ? (
                <Link href="/invoices/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    New Invoice
                  </Button>
                </Link>
                ) : undefined
              }
            />
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Number</th>
                  <th className="text-left p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Type</th>
                  <th className="text-left p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                  <th className="text-left p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Vehicle</th>
                  <th className="text-right p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Qty</th>
                  <th className="text-right p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Amount</th>
                  <th className="text-center p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Status</th>
                  <th className="text-center p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Payment</th>
                  <th className="text-center p-3 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv, i) => (
                  <tr key={inv.id} className={`border-b last:border-0 transition-all duration-150 hover:bg-primary/5 hover:shadow-sm ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="p-3 font-mono text-xs font-medium">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="hover:text-primary transition-colors"
                      >
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${
                          inv.type === "GST"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${inv.type === "GST" ? "bg-blue-500" : "bg-zinc-500"}`} />
                        {inv.type === "GST" ? "GST" : "Non-GST"}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(inv.date)}
                    </td>
                    <td className="p-3 max-w-[200px] truncate font-medium">
                      {inv.customer.companyName}
                    </td>
                    <td className="p-3 font-mono text-xs text-muted-foreground">
                      {inv.vehicle?.regNumber || "—"}
                    </td>
                    <td className="p-3 text-right tabular-nums">{inv.quantity}</td>
                    <td className="p-3 text-right font-semibold tabular-nums">
                      {formatCurrency(inv.grandTotal)}
                    </td>
                    <td className="p-3 text-center">
                      <Badge variant={statusColors[inv.status] || "outline"} className="font-medium">
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          inv.paymentStatus === "PAID"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : inv.paymentStatus === "PARTIAL"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          inv.paymentStatus === "PAID"
                            ? "bg-emerald-500"
                            : inv.paymentStatus === "PARTIAL"
                            ? "bg-amber-500"
                            : "bg-rose-500"
                        }`} />
                        {inv.paymentStatus}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        <Link
                          href={`/invoices/${inv.id}`}
                          className="p-1.5 rounded-md hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link
                          href={`/api/invoices/${inv.id}/pdf`}
                          className="p-1.5 rounded-md hover:bg-primary/10 hover:text-primary transition-colors"
                        >
                          <Download className="h-4 w-4" />
                        </Link>
                        {hasPerm(permissions, "invoice.cancel") && inv.status !== "CANCELLED" && (
                          <AlertDialog>
                            <AlertDialogTrigger render={(props: any) => <button {...props} className="p-1.5 rounded-md hover:bg-destructive/10 hover:text-destructive transition-colors"><XCircle className="h-4 w-4" /></button>} />
                            <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                              <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 pt-6 pb-6 text-center">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                                  <XCircle className="h-6 w-6 text-white" />
                                </div>
                                <AlertDialogTitle className="text-lg font-semibold text-white">Cancel Invoice?</AlertDialogTitle>
                                <AlertDialogDescription className="text-sm text-amber-100 mt-1">This will cancel invoice {inv.invoiceNumber}. This action cannot be undone.</AlertDialogDescription>
                              </div>
                              <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                                <AlertDialogCancel>Keep Invoice</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleCancel(inv.id)} className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm border-0">Cancel Invoice</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: pages }, (_, i) => (
            <Button
              key={i}
              variant={searchParams.get("page") === String(i + 1) ? "default" : "outline"}
              size="sm"
              onClick={() => {
                const params = new URLSearchParams(searchParams)
                params.set("page", String(i + 1))
                router.push(`/invoices?${params.toString()}`)
              }}
            >
              {i + 1}
            </Button>
          ))}
        </div>
      )}
      </div>
    </PageShell>
  )
}
