"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan, can } from "@/lib/permissions"
import { auth } from "@/lib/auth"
import { logActivity } from "./activity"
import { BANK_CHARGE_DESCRIPTION } from "@/config/constants"
import { z } from "zod"

const depositSchema = z.object({
  ownerName: z.string().min(1, "Owner is required"),
  amount: z.coerce.number().positive("Amount must be positive"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional().default(""),
})

export async function getDefaultBankAccount() {
  let account = await prisma.bankAccount.findFirst({ where: { active: true } })
  if (!account) {
    account = await prisma.bankAccount.create({ data: { name: "Company Bank" } })
  }
  return account
}

export async function getBankOverview() {
  const session = await auth()
  if (!session) throw new Error("Unauthorized")

  const account = await getDefaultBankAccount()
  const transactions = await prisma.bankTransaction.findMany({
    where: { accountId: account.id },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  })

  let balance = account.openingBalance
  let deposits = 0
  let expenseDebits = 0
  let bankCharges = 0
  let withdrawals = 0
  const ownerLedger: Record<string, number> = {}

  const rows = transactions.map((t) => {
    if (t.type === "CREDIT") {
      balance += t.amount
      deposits += t.amount
      if (t.ownerName) ownerLedger[t.ownerName] = (ownerLedger[t.ownerName] || 0) + t.amount
    } else {
      balance -= t.amount
      if (t.description === BANK_CHARGE_DESCRIPTION) bankCharges += t.amount
      else if (t.linkedExpenseId) expenseDebits += t.amount
      else withdrawals += t.amount
    }
    return {
      id: t.id,
      type: t.type,
      date: t.date,
      amount: t.amount,
      ownerName: t.ownerName,
      description: t.description,
      notes: t.notes,
      linkedExpenseId: t.linkedExpenseId,
      isCharge: t.type === "DEBIT" && t.description === BANK_CHARGE_DESCRIPTION,
      balance: Math.round(balance * 100) / 100,
    }
  })

  return {
    account: { id: account.id, name: account.name, openingBalance: account.openingBalance },
    totals: {
      deposits: Math.round(deposits * 100) / 100,
      expenseDebits: Math.round(expenseDebits * 100) / 100,
      bankCharges: Math.round(bankCharges * 100) / 100,
      withdrawals: Math.round(withdrawals * 100) / 100,
      balance: Math.round(balance * 100) / 100,
    },
    ownerLedger: Object.entries(ownerLedger)
      .map(([name, amount]) => ({ name, amount: Math.round(amount * 100) / 100 }))
      .sort((a, b) => b.amount - a.amount),
    transactions: rows.reverse(),
  }
}

export async function getBankTransactions(params?: {
  type?: string
  owner?: string
  search?: string
  month?: string
}) {
  const { type, owner, search, month } = params || {}
  const where: any = {}

  if (type) where.type = type
  if (owner) where.ownerName = owner
  if (search) {
    where.OR = [
      { description: { contains: search, mode: "insensitive" } },
      { notes: { contains: search, mode: "insensitive" } },
      { ownerName: { contains: search, mode: "insensitive" } },
    ]
  }
  if (month) {
    const [y, m] = month.split("-").map(Number)
    where.date = { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) }
  }

  return prisma.bankTransaction.findMany({
    where,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  })
}

export async function createBankDeposit(data: z.infer<typeof depositSchema>) {
  const session = await assertCan("bank.create")

  const parsed = depositSchema.parse(data)
  const account = await getDefaultBankAccount()

  const tx = await prisma.bankTransaction.create({
    data: {
      accountId: account.id,
      type: "CREDIT",
      date: new Date(parsed.date),
      amount: Math.round(parsed.amount * 100) / 100,
      ownerName: parsed.ownerName,
      description: "Deposit to bank",
      notes: parsed.notes || null,
      userId: session.user.id,
    },
  })

  await logActivity(
    session.user.id,
    `Bank Deposit: ${parsed.ownerName} — ₹${parsed.amount}`,
    "expense",
    tx.id
  )
  revalidatePath("/bank")
  return tx
}

export async function createBankWithdrawal(data: z.infer<typeof depositSchema>) {
  const session = await assertCan("bank.create")

  const parsed = depositSchema.parse(data)
  const account = await getDefaultBankAccount()

  const tx = await prisma.bankTransaction.create({
    data: {
      accountId: account.id,
      type: "DEBIT",
      date: new Date(parsed.date),
      amount: Math.round(parsed.amount * 100) / 100,
      ownerName: parsed.ownerName,
      description: "Withdrawal from bank",
      notes: parsed.notes || null,
      userId: session.user.id,
    },
  })

  await logActivity(
    session.user.id,
    `Bank Withdrawal: ₹${parsed.amount}`,
    "expense",
    tx.id
  )
  revalidatePath("/bank")
  return tx
}

export async function createBankCharge(data: z.infer<typeof depositSchema>) {
  const session = await assertCan("bank.create")

  const parsed = depositSchema.parse(data)
  const account = await getDefaultBankAccount()

  const chargeCat = await prisma.expenseCategory.findUnique({ where: { name: "Bank Charges" } })
  const expense = await prisma.expense.create({
    data: {
      date: new Date(parsed.date),
      category: "Bank Charges",
      expenseCategoryId: chargeCat?.id || null,
      amount: Math.round(parsed.amount * 100) / 100,
      gstAmount: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      description: BANK_CHARGE_DESCRIPTION,
      notes: parsed.notes || null,
      paymentMode: "BANK",
      status: "APPROVED",
      fundedBy: "Vishnu Enterprise",
      deductFromBank: false,
      approvedBy: session.user.name || null,
      approvedAt: new Date(),
      userId: session.user.id,
    },
  })

  const tx = await prisma.bankTransaction.create({
    data: {
      accountId: account.id,
      type: "DEBIT",
      date: new Date(parsed.date),
      amount: Math.round(parsed.amount * 100) / 100,
      ownerName: parsed.ownerName || "Vishnu Enterprise",
      description: BANK_CHARGE_DESCRIPTION,
      notes: parsed.notes || null,
      linkedExpenseId: expense.id,
      userId: session.user.id,
    },
  })

  await logActivity(
    session.user.id,
    `Bank Charges Deducted: ₹${parsed.amount}`,
    "expense",
    tx.id
  )
  revalidatePath("/bank")
  revalidatePath("/expenses")
  return tx
}

export async function updateBankTransaction(id: string, data: z.infer<typeof depositSchema>) {
  const session = await assertCan("bank.delete")

  const parsed = depositSchema.parse(data)
  const tx = await prisma.bankTransaction.findUnique({ where: { id } })
  if (!tx) throw new Error("Transaction not found")
  if (tx.linkedExpenseId && tx.description !== BANK_CHARGE_DESCRIPTION)
    throw new Error("Edit the linked expense instead — the bank entry follows it")

  const updated = await prisma.bankTransaction.update({
    where: { id },
    data: {
      date: new Date(parsed.date),
      amount: Math.round(parsed.amount * 100) / 100,
      ownerName: parsed.ownerName,
      notes: parsed.notes || null,
    },
  })

  if (tx.linkedExpenseId && tx.description === BANK_CHARGE_DESCRIPTION) {
    await prisma.expense.update({
      where: { id: tx.linkedExpenseId },
      data: {
        date: new Date(parsed.date),
        amount: Math.round(parsed.amount * 100) / 100,
        notes: parsed.notes || null,
      },
    })
  }

  await logActivity(
    session.user.id,
    `Bank Transaction Updated: ₹${parsed.amount}`,
    "expense",
    id
  )
  revalidatePath("/bank")
  revalidatePath("/expenses")
  return updated
}

export async function deleteBankTransaction(id: string) {
  const session = await assertCan("bank.delete")

  const tx = await prisma.bankTransaction.findUnique({ where: { id } })
  if (!tx) throw new Error("Transaction not found")
  if (tx.linkedExpenseId && tx.description !== BANK_CHARGE_DESCRIPTION)
    throw new Error("Delete the linked expense instead — the bank entry follows it")

  if (tx.linkedExpenseId && tx.description === BANK_CHARGE_DESCRIPTION) {
    await prisma.expense.delete({ where: { id: tx.linkedExpenseId } })
    await logActivity(session.user.id, "Bank Charge Deleted", "expense", id, "")
  }

  await prisma.bankTransaction.delete({ where: { id } })
  await logActivity(session.user.id, "Bank Transaction Deleted", "expense", id, "")
  revalidatePath("/bank")
  revalidatePath("/expenses")
}

// ─── Expense ↔ bank debit sync helpers ─────────────────
export async function ensureExpenseDebit(expense: {
  id: string
  date: Date
  amount: number
  description?: string | null
  fundedBy?: string | null
  userId?: string | null
}) {
  const account = await getDefaultBankAccount()
  const existing = await prisma.bankTransaction.findFirst({
    where: { linkedExpenseId: expense.id, type: "DEBIT" },
  })
  const total = Math.round((expense.amount) * 100) / 100
  if (existing) {
    await prisma.bankTransaction.update({
      where: { id: existing.id },
      data: { date: expense.date, amount: total, description: expense.description },
    })
  } else {
    await prisma.bankTransaction.create({
      data: {
        accountId: account.id,
        type: "DEBIT",
        date: expense.date,
        amount: total,
        ownerName: expense.fundedBy || "Vishnu Enterprise",
        description: expense.description || "Bank payment",
        linkedExpenseId: expense.id,
        userId: expense.userId || null,
      },
    })
  }
}

export async function removeExpenseDebit(expenseId: string) {
  await prisma.bankTransaction.deleteMany({ where: { linkedExpenseId: expenseId } })
}

// ─── Migration: old deposit-as-expense records ─────────
export async function migrateDepositExpenses() {
  const session = await assertCan("bank.migrate")

  const depositLike = await prisma.expense.findMany({
    where: {
      OR: [
        { category: { contains: "deposit", mode: "insensitive" } },
        { description: { contains: "deposit", mode: "insensitive" } },
        { notes: { contains: "deposit", mode: "insensitive" } },
      ],
    },
  })

  const account = await getDefaultBankAccount()
  const migrated: { date: string; amount: number; ownerName: string }[] = []

  for (const e of depositLike) {
    await prisma.bankTransaction.create({
      data: {
        accountId: account.id,
        type: "CREDIT",
        date: e.date,
        amount: Math.round((e.amount + (e.gstAmount || 0)) * 100) / 100,
        ownerName: e.fundedBy || "Vishnu Enterprise",
        description: e.description || `Deposit to bank — ${e.category}`,
        notes: e.notes || null,
        userId: session.user.id,
      },
    })
    migrated.push({
      date: e.date.toISOString().slice(0, 10),
      amount: Math.round((e.amount + (e.gstAmount || 0)) * 100) / 100,
      ownerName: e.fundedBy || "Vishnu Enterprise",
    })
    await prisma.expense.delete({ where: { id: e.id } })
  }

  await logActivity(
    session.user.id,
    `Migrated ${migrated.length} deposit entries to Bank`,
    "expense",
    ""
  )
  revalidatePath("/bank")
  revalidatePath("/expenses")
  return migrated
}
