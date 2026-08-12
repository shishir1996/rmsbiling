import { getExpense } from "@/actions/expenses"
import { notFound } from "next/navigation"
import { ExpenseForm } from "@/components/forms/expense-form"
import { PageShell } from "@/components/layout/page-shell"
import { requirePageView} from "@/lib/permissions"
import { redirect } from "next/navigation"

function toDateInputValue(date: Date): string {
  return date.toISOString().split("T")[0]
}

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requirePageView("expense.view", "expense.update")

  const expense = await getExpense((await params).id)
  if (!expense) notFound()

  const defaultValues = {
    date: toDateInputValue(new Date(expense.date)),
    category: expense.category,
    expenseCategoryId: expense.expenseCategoryId || "",
    amount: expense.amount,
    gstAmount: expense.gstAmount,
    cgst: expense.cgst,
    sgst: expense.sgst,
    igst: expense.igst,
    vendorName: expense.vendorName ?? "",
    vendorGstin: expense.vendorGstin ?? "",
    invoiceNumber: expense.invoiceNumber ?? "",
    description: expense.description ?? "",
    paymentMode: expense.paymentMode,
    status: expense.status,
    fundedBy: expense.fundedBy ?? "",
    deductFromBank: expense.deductFromBank,
    notes: expense.notes ?? "",
  }

  return (
    <PageShell title="Edit Expense" description="Update expense details">
      <ExpenseForm
        defaultValues={defaultValues}
        expenseId={expense.id}
        existingAttachment={expense.attachment || undefined}
        existingAttachmentName={expense.attachmentName || undefined}
      />
    </PageShell>
  )
}
