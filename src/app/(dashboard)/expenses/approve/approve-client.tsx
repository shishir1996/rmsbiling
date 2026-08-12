"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  IndianRupee,
  Eye,
} from "lucide-react"
import { formatCurrency, formatDate } from "@/lib/utils"
import { PageShell } from "@/components/layout/page-shell"
import { EmptyState } from "@/components/ui/empty-state"
import { getPendingExpenses, approveExpense, rejectExpense } from "@/actions/expenses"
import { toast } from "sonner"

type Expense = Awaited<ReturnType<typeof getPendingExpenses>>[number]

export function ApproveExpensesClient() {
  const router = useRouter()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)

  function load() {
    setLoading(true)
    getPendingExpenses()
      .then(setExpenses)
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  async function handleApprove(id: string) {
    try {
      await approveExpense(id)
      toast.success("Expense approved")
      setExpenses((prev) => prev.filter((e) => e.id !== id))
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  async function handleReject(id: string) {
    try {
      await rejectExpense(id)
      toast.success("Expense rejected")
      setExpenses((prev) => prev.filter((e) => e.id !== id))
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  return (
    <PageShell
      title="Approve Expenses"
      description={`${expenses.length} expense${expenses.length !== 1 ? "s" : ""} pending approval`}
      actions={
        <Button variant="outline" size="sm" onClick={load}>
          <Eye className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">Loading...</CardContent>
        </Card>
      ) : expenses.length === 0 ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={CheckCircle2}
              title="All caught up!"
              description="No expenses pending approval"
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {expenses.map((e) => {
            const cat = e.categoryRel
            return (
              <Card key={e.id} className="border-l-4 border-l-amber-500">
                <CardContent className="py-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-amber-600" />
                        <span className="font-semibold">{cat?.name || e.category}</span>
                        <Badge variant="secondary" className="text-2xs">
                          {formatCurrency(e.amount + (e.gstAmount || 0))}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(e.date)}
                        {e.vendorName && ` · ${e.vendorName}`}
                        {e.fundedBy && ` · ${e.fundedBy}`}
                      </p>
                      {e.description && (
                        <p className="text-xs text-muted-foreground">{e.description}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {cat?.gstEligible && <Badge variant="outline" className="text-2xs">GST {formatCurrency(e.gstAmount)}</Badge>}
                        {cat?.incomeTaxDeductible && <Badge variant="outline" className="text-2xs">IT Deductible</Badge>}
                        {cat?.capitalAsset && <Badge variant="outline" className="text-2xs">Capital Asset</Badge>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button size="sm" variant="default" onClick={() => handleApprove(e.id)}>
                        <CheckCircle2 className="h-4 w-4 mr-1" />
                        Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleReject(e.id)}>
                        <XCircle className="h-4 w-4 mr-1" />
                        Reject
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      </div>
    </PageShell>
  )
}
