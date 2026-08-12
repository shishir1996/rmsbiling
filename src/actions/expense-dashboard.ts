"use server"

import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"

export async function getExpenseDashboard() {
  const session = await auth()
  if (!session) throw new Error("Unauthorized")

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth()
  const fyStart = currentMonth >= 3 ? new Date(currentYear, 3, 1) : new Date(currentYear - 1, 3, 1)
  const fyEnd = new Date(fyStart.getFullYear() + 1, 3, 1)
  const monthStart = new Date(currentYear, currentMonth, 1)
  const monthEnd = new Date(currentYear, currentMonth + 1, 1)

  const [
    totalAgg,
    fyAgg,
    monthAgg,
    pendingAgg,
    gstEligibleAgg,
    capitalAssetAgg,
    nonGstAgg,
    categoryBreakdown,
  ] = await Promise.all([
    prisma.expense.aggregate({
      where: { status: "APPROVED" },
      _sum: { amount: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.aggregate({
      where: { status: "APPROVED", date: { gte: fyStart, lt: fyEnd } },
      _sum: { amount: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.aggregate({
      where: { status: "APPROVED", date: { gte: monthStart, lt: monthEnd } },
      _sum: { amount: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.count({ where: { status: "PENDING" } }),
    prisma.expense.aggregate({
      where: {
        status: "APPROVED",
        categoryRel: { gstEligible: true },
      },
      _sum: { amount: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.aggregate({
      where: {
        status: "APPROVED",
        categoryRel: { capitalAsset: true },
      },
      _sum: { amount: true, gstAmount: true },
      _count: true,
    }),
    prisma.expense.aggregate({
      where: {
        status: "APPROVED",
        OR: [
          { expenseCategoryId: null, category: { not: "GST_PURCHASE" } },
          { categoryRel: { gstEligible: false } },
        ],
      },
      _sum: { amount: true },
      _count: true,
    }),
    prisma.expense.groupBy({
      by: ["expenseCategoryId"],
      where: { status: "APPROVED", expenseCategoryId: { not: null } },
      _sum: { amount: true },
      orderBy: { _sum: { amount: "desc" } },
    }),
  ])

  // Load category names for breakdown
  const catIds = categoryBreakdown.map((c) => c.expenseCategoryId).filter(Boolean) as string[]
  const categories = catIds.length > 0
    ? await prisma.expenseCategory.findMany({ where: { id: { in: catIds } } })
    : []
  const catMap = new Map(categories.map((c) => [c.id, c.name]))

  const breakdown = categoryBreakdown.map((c) => ({
    categoryId: c.expenseCategoryId,
    categoryName: catMap.get(c.expenseCategoryId ?? "") || "Unknown",
    amount: c._sum.amount || 0,
  }))

  const totalAmount = (totalAgg._sum.amount || 0) + (totalAgg._sum.gstAmount || 0)

  return {
    allTime: {
      amount: totalAgg._sum.amount || 0,
      gstAmount: totalAgg._sum.gstAmount || 0,
      total: totalAmount,
      count: totalAgg._count,
    },
    financialYear: {
      amount: fyAgg._sum.amount || 0,
      gstAmount: fyAgg._sum.gstAmount || 0,
      count: fyAgg._count,
    },
    currentMonth: {
      amount: monthAgg._sum.amount || 0,
      gstAmount: monthAgg._sum.gstAmount || 0,
      count: monthAgg._count,
    },
    pending: pendingAgg,
    gstEligible: {
      amount: gstEligibleAgg._sum.amount || 0,
      gstAmount: gstEligibleAgg._sum.gstAmount || 0,
      count: gstEligibleAgg._count,
    },
    capitalAsset: {
      amount: capitalAssetAgg._sum.amount || 0,
      gstAmount: capitalAssetAgg._sum.gstAmount || 0,
      count: capitalAssetAgg._count,
    },
    nonGst: {
      amount: nonGstAgg._sum.amount || 0,
      count: nonGstAgg._count,
    },
    categoryBreakdown: breakdown,
    fyLabel: `${fyStart.getFullYear()}-${fyEnd.getFullYear()}`,
  }
}
