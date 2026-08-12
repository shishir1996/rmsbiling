import { getExpense } from "@/actions/expenses"
import { notFound } from "next/navigation"
import { formatCurrency, formatDate } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { requirePageView, resolvePermissions } from "@/lib/permissions"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { EXPENSE_GROUPS, PAYMENT_MODES, EXPENSE_STATUS } from "@/config/constants"
import { ExpenseActions } from "./expense-actions"

export default async function ExpenseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("expense.view")

  const expense = await getExpense((await params).id)
  if (!expense) notFound()

  const cat = expense.categoryRel
  const paymentLabel = PAYMENT_MODES[expense.paymentMode as keyof typeof PAYMENT_MODES] || expense.paymentMode
  const statusLabel = EXPENSE_STATUS[expense.status as keyof typeof EXPENSE_STATUS] || expense.status

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/expenses" className="p-2 hover:bg-accent rounded-md">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">
                {cat?.name || expense.category}
              </h1>
              <Badge variant="outline">{paymentLabel}</Badge>
              <Badge variant={expense.status === "APPROVED" ? "default" : expense.status === "REJECTED" ? "destructive" : "secondary"}>
                {statusLabel}
              </Badge>
            </div>
            <p className="text-muted-foreground">
              {formatDate(expense.date)} · {formatCurrency(expense.amount)}
            </p>
          </div>
        </div>
        <ExpenseActions expenseId={expense.id} permissions={resolvePermissions(session.user as any)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Expense Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Date</span>
              <span>{formatDate(expense.date)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Category</span>
              <span>{cat?.name || expense.category}</span>
            </div>
            {cat && (
              <div className="flex flex-wrap gap-1 pt-1">
                {cat.gstEligible && <Badge variant="secondary" className="text-2xs">GST Eligible</Badge>}
                {cat.incomeTaxDeductible && <Badge variant="secondary" className="text-2xs">IT Deductible</Badge>}
                {cat.capitalAsset && <Badge variant="secondary" className="text-2xs">Capital Asset</Badge>}
                {cat.manufacturingCost && <Badge variant="secondary" className="text-2xs">Mfg Cost</Badge>}
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Amount (before GST)</span>
              <span className="font-medium">{formatCurrency(expense.amount)}</span>
            </div>
            {expense.gstAmount > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GST Amount</span>
                  <span>{formatCurrency(expense.gstAmount)}</span>
                </div>
                {(expense.cgst > 0 || expense.sgst > 0 || expense.igst > 0) && (
                  <div className="flex justify-between text-xs text-muted-foreground pl-4">
                    <span>CGST {expense.cgst > 0 ? formatCurrency(expense.cgst) : "—"} / SGST {expense.sgst > 0 ? formatCurrency(expense.sgst) : "—"} / IGST {expense.igst > 0 ? formatCurrency(expense.igst) : "—"}</span>
                    <span></span>
                  </div>
                )}
              </>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment Mode</span>
              <span>{paymentLabel}</span>
            </div>
            {expense.vendorName && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Vendor</span>
                <span>{expense.vendorName}</span>
              </div>
            )}
            {expense.vendorGstin && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Vendor GSTIN</span>
                <span className="text-xs font-mono">{expense.vendorGstin}</span>
              </div>
            )}
            {expense.invoiceNumber && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Invoice No.</span>
                <span>{expense.invoiceNumber}</span>
              </div>
            )}
            {expense.fundedBy && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Funded By</span>
                <span>{expense.fundedBy}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Status</span>
              <Badge variant={expense.status === "APPROVED" ? "default" : expense.status === "REJECTED" ? "destructive" : "secondary"} className="text-2xs">
                {statusLabel}
              </Badge>
            </div>
            {expense.approvedBy && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Approved By</span>
                <span>{expense.approvedBy}</span>
              </div>
            )}
            {expense.attachment && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Attachment</span>
                <a
                  href={expense.attachment}
                  target="_blank"
                  className="text-primary hover:underline text-xs font-medium"
                >
                  {expense.attachmentName || "View Bill"}
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        {(expense.description || expense.notes) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Additional Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {expense.description && (
                <div>
                  <span className="text-muted-foreground block mb-1">Description</span>
                  <p>{expense.description}</p>
                </div>
              )}
              {expense.notes && (
                <div>
                  <span className="text-muted-foreground block mb-1">Notes</span>
                  <p>{expense.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
