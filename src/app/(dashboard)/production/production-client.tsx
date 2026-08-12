"use client"

import { useState, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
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
import { toast } from "sonner"
import {
  Plus,
  Factory,
  Loader2,
  Trash2,
  Package,
  Calendar,
  AlertTriangle,
} from "lucide-react"
import { formatDate } from "@/lib/utils"
import { createProduction, deleteProduction } from "@/actions/production"
import { PageShell } from "@/components/layout/page-shell"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { EmptyState } from "@/components/ui/empty-state"
import { FadeIn } from "@/components/shared/motion"
import { CostSheetTab } from "./cost-sheet-tab"
import { DetailedCostTab } from "./detailed-cost-tab"
import { ForecastTab } from "./forecast-tab"
import { Factory as FactoryIcon, FileBarChart, TrendingUp } from "lucide-react"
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
type Production = {
  id: string
  date: Date
  quantity: number
  productId: string
  notes: string | null
  product: { name: string; unit: string }
}

export function ProductionClient({
  productions,
  products,
  permissions,
}: {
  productions: Production[]
  products: { id: string; name: string; unit: string; currentStock: number }[]
  permissions: string[]
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [tab, setTab] = useState<"stock" | "cost" | "detail" | "forecast">("stock")

  const [formDate, setFormDate] = useState(new Date().toISOString().split("T")[0])
  const [formProductId, setFormProductId] = useState("")
  const [formQuantity, setFormQuantity] = useState("")
  const [formNotes, setFormNotes] = useState("")

  const [filterProductId, setFilterProductId] = useState(searchParams.get("productId") || "")
  const [filterMonth, setFilterMonth] = useState(searchParams.get("month") || "")
  const [filterYear, setFilterYear] = useState(searchParams.get("year") || "")

  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - i))
  const months = [
    { value: "1", label: "January" }, { value: "2", label: "February" }, { value: "3", label: "March" },
    { value: "4", label: "April" }, { value: "5", label: "May" }, { value: "6", label: "June" },
    { value: "7", label: "July" }, { value: "8", label: "August" }, { value: "9", label: "September" },
    { value: "10", label: "October" }, { value: "11", label: "November" }, { value: "12", label: "December" },
  ]

  const totalProduced = productions.reduce((sum, p) => sum + p.quantity, 0)

  function applyFilters() {
    const params = new URLSearchParams()
    if (filterProductId) params.set("productId", filterProductId)
    if (filterMonth) params.set("month", filterMonth)
    if (filterYear) params.set("year", filterYear)
    router.push(`/production?${params.toString()}`)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formProductId || !formQuantity || parseInt(formQuantity) <= 0) {
      toast.error("Select a product and enter a valid quantity")
      return
    }
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append("date", formDate)
      fd.append("productId", formProductId)
      fd.append("quantity", formQuantity)
      fd.append("notes", formNotes)
      await createProduction(fd)
      toast.success("Production recorded")
      setFormQuantity("")
      setFormNotes("")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to record production")
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(id: string) {
    setDeleting(id)
    try {
      await deleteProduction(id)
      toast.success("Production record deleted")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    } finally {
      setDeleting(null)
    }
  }

  return (
    <PageShell
      title="Production"
      description="Track daily brick production and costs"
    >
      <div className="space-y-6">

      {/* Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="h-auto grid w-full grid-cols-2 gap-0.5 p-1 sm:flex sm:w-fit sm:flex-nowrap">
          <TabsTrigger value="stock" className="h-auto gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm sm:flex-none">
            <Package className="h-4 w-4" />Stock Production
          </TabsTrigger>
          <TabsTrigger value="cost" className="h-auto gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm sm:flex-none">
            <FactoryIcon className="h-4 w-4" />Daily Cost Sheet
          </TabsTrigger>
          <TabsTrigger value="detail" className="h-auto gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm sm:flex-none">
            <FileBarChart className="h-4 w-4" />Detailed Cost
          </TabsTrigger>
          <TabsTrigger value="forecast" className="h-auto gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm sm:flex-none">
            <TrendingUp className="h-4 w-4" />Forecast
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === "forecast" ? (
        <ForecastTab />
      ) : tab === "detail" ? (
        <DetailedCostTab />
      ) : tab === "cost" ? (
        <CostSheetTab permissions={permissions} />
      ) : (
      <>
      {/* Add Production */}
      {hasPerm(permissions, "production.create") && (
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/30 p-2">
            <Factory className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Record Production</h2>
            <p className="text-xs text-muted-foreground">Add daily brick production to update stock</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Date</label>
              <Input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Product</label>
              <Select value={formProductId} onValueChange={(v) => setFormProductId(v ?? "")}>
                <SelectTrigger>
                  <SelectValue placeholder="Select product" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} (Stock: {p.currentStock.toLocaleString()})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Quantity Produced</label>
              <Input type="number" min="1" value={formQuantity} onChange={(e) => setFormQuantity(e.target.value)} placeholder="e.g. 5000" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Notes (optional)</label>
              <Input value={formNotes} onChange={(e) => setFormNotes(e.target.value)} placeholder="Shift, batch, etc." />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-600 shadow-sm transition-all duration-200 hover:shadow-md">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Factory className="h-4 w-4 mr-2" />}
            Record Production
          </Button>
        </form>
      </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={filterProductId} onValueChange={(v) => setFilterProductId(v?.trim() || "")}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="All products" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All products</SelectItem>
            {products.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterMonth} onValueChange={(v) => setFilterMonth(v?.trim() || "")}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All months</SelectItem>
            {months.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterYear} onValueChange={(v) => setFilterYear(v?.trim() || "")}>
          <SelectTrigger className="w-[120px]">
            <SelectValue placeholder="Year" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value=" ">All years</SelectItem>
            {years.map((y) => (
              <SelectItem key={y} value={y}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="secondary" onClick={applyFilters}>Apply</Button>
      </div>

      {/* Total */}
      {productions.length > 0 && (
        <FadeIn delay={0.05} className="rounded-xl border bg-gradient-to-r from-emerald-500/10 to-green-500/10 p-5 flex items-center justify-between shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/30 p-2.5">
              <Package className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Production</p>
              <p className="text-2xl font-bold tracking-tight">{totalProduced.toLocaleString()} units</p>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">{productions.length} record{productions.length !== 1 ? "s" : ""}</span>
        </FadeIn>
      )}

      {/* Production History */}
      {productions.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center">
            <EmptyState
              icon={Factory}
              title="No production records yet"
              description="Start recording daily brick production"
            />
          </CardContent>
        </Card>
      ) : (
        <FadeIn delay={0.1}>
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-gradient-to-r from-primary/5 to-primary/10">
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Date</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Quantity</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Notes</th>
                  {hasPerm(permissions, "production.delete") && <th className="text-center py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {productions.map((p, i) => (
                  <tr key={p.id} className={`border-b last:border-0 transition-colors hover:bg-muted/20 ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}>
                    <td className="py-3 px-4 whitespace-nowrap">{formatDate(p.date)}</td>
                    <td className="py-3 px-4 font-medium">{p.product.name}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      +{p.quantity.toLocaleString()} {p.product.unit}
                    </td>
                    <td className="py-3 px-4 text-muted-foreground max-w-[200px] truncate">{p.notes || "—"}</td>
                    {hasPerm(permissions, "production.delete") && (
                      <td className="py-3 px-4 text-center">
                        <AlertDialog>
                          <AlertDialogTrigger render={<Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10">
                            {deleting === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </Button>} />
                          <AlertDialogContent className="p-0 gap-0 overflow-hidden">
                            <div className="bg-gradient-to-r from-rose-500 to-red-600 px-6 pt-6 pb-6 text-center">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                                <Trash2 className="h-6 w-6 text-white" />
                              </div>
                              <AlertDialogTitle className="text-lg font-semibold text-white">Delete Production Record?</AlertDialogTitle>
                              <AlertDialogDescription className="text-sm text-rose-100 mt-1">This will remove {p.quantity.toLocaleString()} units from stock. This action cannot be undone.</AlertDialogDescription>
                            </div>
                            <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(p.id)} className="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white shadow-sm border-0">Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        </FadeIn>
      )}
      </>
      )}
      </div>
    </PageShell>
  )
}
