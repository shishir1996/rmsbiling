"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { FUNDED_BY_OPTIONS } from "@/config/constants"

export type OwnerBalance = {
  ownerName: string
  collected: number
  expensesPaid: number
  selfFunded: number
  balance: number
}

export type OwnerTransactionRow = {
  id: string
  ownerName: string
  type: string
  amount: number
  date: Date
  description: string | null
  invoiceId: string | null
  expenseId: string | null
  createdAt: Date
}

export type SelfFundedRow = {
  id: string
  ownerName: string
  amount: number
  selfFundedAmount: number
  date: Date
  description: string | null
  category: string
  categoryName: string | null
}

export async function getOwnerBalances(): Promise<OwnerBalance[]> {
  await assertCan("costsheet.view")

  const txns = await prisma.ownerTransaction.findMany({
    select: { ownerName: true, type: true, amount: true },
  })

  const map: Record<string, OwnerBalance> = {}
  for (const name of FUNDED_BY_OPTIONS) {
    map[name] = { ownerName: name, collected: 0, expensesPaid: 0, selfFunded: 0, balance: 0 }
  }

  for (const t of txns) {
    if (!map[t.ownerName]) {
      map[t.ownerName] = { ownerName: t.ownerName, collected: 0, expensesPaid: 0, selfFunded: 0, balance: 0 }
    }
    const b = map[t.ownerName]
    if (t.type === "PAYMENT_COLLECTED") {
      b.collected += t.amount
      b.balance += t.amount
    } else if (t.type === "EXPENSE_PAID") {
      b.expensesPaid += t.amount
      b.balance -= t.amount
    }
  }

  // Calculate self-funded totals from MIXED expenses
  const selfFundedExpenses = await prisma.expense.findMany({
    where: { fundingSource: "MIXED", selfFundedAmount: { gt: 0 } },
    select: { fundedBy: true, selfFundedAmount: true },
  })
  for (const e of selfFundedExpenses) {
    if (e.fundedBy && map[e.fundedBy]) {
      map[e.fundedBy].selfFunded += e.selfFundedAmount
    }
  }

  return Object.values(map).map((b) => ({
    ...b,
    collected: Math.round(b.collected * 100) / 100,
    expensesPaid: Math.round(b.expensesPaid * 100) / 100,
    selfFunded: Math.round(b.selfFunded * 100) / 100,
    balance: Math.round(b.balance * 100) / 100,
  }))
}

export async function getOwnerTransactions(params?: {
  ownerName?: string
  type?: string
  from?: string
  to?: string
}): Promise<OwnerTransactionRow[]> {
  await assertCan("costsheet.view")

  const where: any = {}
  if (params?.ownerName) where.ownerName = params.ownerName
  if (params?.type) where.type = params.type
  if (params?.from || params?.to) {
    where.date = {}
    if (params.from) where.date.gte = new Date(params.from)
    if (params.to) where.date.lte = new Date(params.to + "T23:59:59.999Z")
  }

  return prisma.ownerTransaction.findMany({
    where,
    orderBy: { date: "desc" },
    take: 200,
  })
}

export async function getOwnerSelfFundedExpenses(params?: {
  ownerName?: string
  from?: string
  to?: string
}): Promise<SelfFundedRow[]> {
  await assertCan("costsheet.view")

  const where: any = {
    fundingSource: "MIXED",
    selfFundedAmount: { gt: 0 },
  }
  if (params?.ownerName) where.fundedBy = params.ownerName
  if (params?.from || params?.to) {
    where.date = {}
    if (params.from) where.date.gte = new Date(params.from)
    if (params.to) where.date.lte = new Date(params.to + "T23:59:59.999Z")
  }

  const expenses = await prisma.expense.findMany({
    where,
    include: { categoryRel: true },
    orderBy: { date: "desc" },
    take: 200,
  })

  return expenses.map((e) => ({
    id: e.id,
    ownerName: e.fundedBy || "Unknown",
    amount: e.amount + e.gstAmount,
    selfFundedAmount: e.selfFundedAmount,
    date: e.date,
    description: e.description,
    category: e.category,
    categoryName: e.categoryRel?.name || null,
  }))
}
