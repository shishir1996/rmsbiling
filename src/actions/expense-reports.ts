"use server"

import { prisma } from "@/lib/db"

export async function getExpenseReport(params: {
  type: "gst" | "non-gst" | "capital-asset" | "cash-flow"
  startDate: string
  endDate: string
}) {
  const start = new Date(params.startDate)
  const end = new Date(params.endDate)
  end.setHours(23, 59, 59, 999)

  let where: any = { date: { gte: start, lte: end } }

  switch (params.type) {
    case "gst":
      where = {
        ...where,
        OR: [
          { expenseCategoryId: null, category: "GST_PURCHASE" },
          { categoryRel: { gstEligible: true } },
        ],
      }
      break
    case "non-gst":
      where = {
        ...where,
        status: "APPROVED",
        OR: [
          { expenseCategoryId: null, category: { not: "GST_PURCHASE" } },
          { categoryRel: { gstEligible: false } },
        ],
      }
      break
    case "capital-asset":
      where = {
        ...where,
        status: "APPROVED",
        OR: [
          { categoryRel: { capitalAsset: true } },
        ],
      }
      break
    case "cash-flow":
      where = {
        ...where,
        status: "APPROVED",
      }
      break
  }

  const expenses = await prisma.expense.findMany({
    where,
    include: { categoryRel: true },
    orderBy: { date: "asc" },
  })

  const totalAmount = expenses.reduce((s, e) => s + e.amount, 0)
  const totalGst = expenses.reduce((s, e) => s + (e.gstAmount || 0), 0)
  const totalWithGst = totalAmount + totalGst

  return {
    expenses: expenses.map((e) => ({
      id: e.id,
      date: e.date,
      categoryName: e.categoryRel?.name || e.category,
      categoryGroup: e.categoryRel?.group || "",
      vendorName: e.vendorName,
      vendorGstin: e.vendorGstin,
      amount: e.amount,
      gstAmount: e.gstAmount || 0,
      totalAmount: e.amount + (e.gstAmount || 0),
      paymentMode: e.paymentMode,
      description: e.description,
      gstEligible: e.categoryRel?.gstEligible ?? false,
      incomeTaxDeductible: e.categoryRel?.incomeTaxDeductible ?? true,
      capitalAsset: e.categoryRel?.capitalAsset ?? false,
      fundedBy: e.fundedBy,
      invoiceNumber: e.invoiceNumber,
    })),
    summary: {
      count: expenses.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      totalGst: Math.round(totalGst * 100) / 100,
      totalWithGst: Math.round(totalWithGst * 100) / 100,
    },
  }
}
