"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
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
import { Plus, Search, Users } from "lucide-react"
import { useDebounce } from "@/hooks/use-debounce"
import { useEffect } from "react"
import { formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"

import { hasPerm } from "@/hooks/use-current-role"
type Customer = {
  id: string
  type: string
  companyName: string | null
  phone: string | null
  gstin: string | null
  state: string | null
  createdAt: Date
  _count: { invoices: number }
}

export function CustomersClient({ customers, permissions }: { customers: Customer[]; permissions: string[] }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(searchParams.get("search") || "")
  const [type, setType] = useState(searchParams.get("type") || "")
  const debouncedSearch = useDebounce(search)

  useEffect(() => {
    const params = new URLSearchParams()
    if (debouncedSearch) params.set("search", debouncedSearch)
    if (type) params.set("type", type)
    router.push(`/customers?${params.toString()}`)
  }, [debouncedSearch, type, router])

  return (
    <PageShell
      title="Customers"
      description="Manage your GST and Non-GST customers"
      actions={
        hasPerm(permissions, "customer.create") ? (
        <Link href="/customers/new">
          <Button className="bg-gradient-to-r from-primary to-primary/90 hover:from-primary/90 hover:to-primary shadow-sm transition-all duration-200 hover:shadow-md">
            <Plus className="h-4 w-4 mr-2" />
            Add Customer
          </Button>
        </Link>
        ) : undefined
      }
    >
      <div className="space-y-6">
      <div className="flex gap-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search customers..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={type || ""} onValueChange={(value) => setType(value || "")}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">All Types</SelectItem>
            <SelectItem value="GST">GST</SelectItem>
            <SelectItem value="NON_GST">Non-GST</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {customers.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={Users}
              title="No customers yet"
              description="Add your first customer to start billing"
              action={
                hasPerm(permissions, "customer.create") ? (
                <Link href="/customers/new">
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Customer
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
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Type</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Phone</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">GSTIN</th>
                  <th className="text-left py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">State</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Invoices</th>
                  <th className="text-right py-3 px-4 font-semibold text-xs uppercase tracking-wider text-muted-foreground">Created</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer, i) => (
                  <tr
                    key={customer.id}
                    onClick={() => router.push(`/customers/${customer.id}`)}
                    className={`border-b last:border-0 transition-all duration-150 hover:bg-primary/5 hover:shadow-sm cursor-pointer ${i % 2 === 0 ? "bg-background" : "bg-muted/10"}`}
                  >
                    <td className="py-3 px-4 font-medium">{customer.companyName}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          customer.type === "GST"
                            ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${customer.type === "GST" ? "bg-blue-500" : "bg-zinc-500"}`} />
                        {customer.type === "GST" ? "GST" : "Non-GST"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-muted-foreground">{customer.phone || "—"}</td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">{customer.gstin || "—"}</td>
                    <td className="py-3 px-4 text-muted-foreground">{customer.state || "—"}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{customer._count.invoices}</td>
                    <td className="py-3 px-4 text-right text-muted-foreground">{formatDate(customer.createdAt)}</td>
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
