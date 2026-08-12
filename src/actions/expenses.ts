"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { expenseSchema } from "@/lib/validations"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { writeFile, unlink } from "fs/promises"
import path from "path"
import { ensureExpenseDebit, removeExpenseDebit, getDefaultBankAccount } from "./bank"

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "expenses")

async function saveFile(file: File | null): Promise<{ attachment: string; attachmentName: string } | null> {
  if (!file || file.size === 0) return null
  const ext = file.name.split(".").pop() || "jpg"
  const filename = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`
  const buffer = Buffer.from(await file.arrayBuffer())
  await writeFile(path.join(UPLOAD_DIR, filename), buffer)
  return { attachment: `/uploads/expenses/${filename}`, attachmentName: file.name }
}

async function isBankDepositCategory(expenseCategoryId?: string): Promise<boolean> {
  if (!expenseCategoryId) return false
  const cat = await prisma.expenseCategory.findUnique({ where: { id: expenseCategoryId } })
  return cat?.isBankDeposit ?? false
}

const expenseInclude = {
  categoryRel: true,
}

export async function getExpenses(
  search?: string,
  category?: string,
  month?: string,
  year?: string,
  fundedBy?: string,
  status?: string,
) {
  const where: any = {}
  if (search) {
    where.OR = [
      { vendorName: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { notes: { contains: search, mode: "insensitive" } },
    ]
  }
  if (category) where.category = category
  if (fundedBy) where.fundedBy = fundedBy
  if (status) where.status = status
  if (month || year) {
    const y = year ? parseInt(year) : new Date().getFullYear()
    if (month) {
      const m = parseInt(month) - 1
      where.date = { gte: new Date(y, m, 1), lt: new Date(y, m + 1, 1) }
    } else {
      where.date = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) }
    }
  }

  return prisma.expense.findMany({
    where,
    include: { categoryRel: true },
    orderBy: { date: "desc" },
  })
}

export async function getExpense(id: string) {
  return prisma.expense.findUnique({
    where: { id },
    include: { categoryRel: true },
  })
}

export async function getPendingExpenses() {
  return prisma.expense.findMany({
    where: { status: "PENDING" },
    include: { categoryRel: true },
    orderBy: { date: "desc" },
  })
}

export async function getIncomeTaxDeductibleExpenses(params?: {
  financialYear?: string
  status?: string
}) {
  const where: any = {
    categoryRel: { incomeTaxDeductible: true },
  }
  if (params?.status) where.status = params.status

  if (params?.financialYear) {
    const [startY, endY] = params.financialYear.split("-").map(Number)
    where.date = {
      gte: new Date(startY, 3, 1), // April 1
      lt: new Date(endY, 3, 1),    // April 1 next year
    }
  }

  return prisma.expense.findMany({
    where,
    include: { categoryRel: true },
    orderBy: { date: "desc" },
  })
}

export async function createExpense(formData: FormData) {
  const session = await assertCan("expense.create")

  const file = formData.get("attachment") as File | null
  const raw = Object.fromEntries(formData)
  const parsed = expenseSchema.parse(raw)

  // Bank Deposit category → record as a bank credit, never an expense
  const isDepositCat = await isBankDepositCategory(parsed.expenseCategoryId)
  if (isDepositCat) {
    const account = await getDefaultBankAccount()
    const tx = await prisma.bankTransaction.create({
      data: {
        accountId: account.id,
        type: "CREDIT",
        date: new Date(parsed.date),
        amount: Math.round(parsed.amount * 100) / 100,
        ownerName: parsed.fundedBy || "Vishnu Enterprise",
        description: parsed.description || `Deposit to bank — ${parsed.category}`,
        notes: parsed.notes || null,
        userId: session.user.id,
      },
    })
    await logActivity(session.user.id, `Bank Deposit: ${parsed.amount}`, "expense", tx.id, parsed.category)
    revalidatePath("/bank")
    revalidatePath("/expenses")
    return { id: tx.id, type: "deposit" }
  }

  const saved = await saveFile(file)

  const gstCgst = parsed.cgst ?? 0
  const gstSgst = parsed.sgst ?? 0
  const gstIgst = parsed.igst ?? 0

  // Auto-derive status: if created by accountant, default PENDING (needs owner approval)
  const defaultStatus = session.user.role === "owner" ? (parsed.status || "APPROVED") : "PENDING"

  // Vishnu Enterprise funds the bank → payments are always deducted from the bank
  const deductFromBank = parsed.fundingSource === "BANK"

  const expense = await prisma.expense.create({
    data: {
      ...parsed,
      date: new Date(parsed.date),
      gstAmount: gstCgst + gstSgst + gstIgst || (parsed.gstAmount ?? 0),
      cgst: gstCgst,
      sgst: gstSgst,
      igst: gstIgst,
      expenseCategoryId: parsed.expenseCategoryId || null,
      attachment: saved?.attachment || null,
      attachmentName: saved?.attachmentName || null,
      status: defaultStatus,
      deductFromBank,
      userId: session.user.id,
      approvedBy: session.user.role === "owner" ? session.user.name || null : null,
      approvedAt: session.user.role === "owner" ? new Date() : null,
    },
  })

  const totalAmount = expense.amount + expense.gstAmount

  if (deductFromBank) {
    await ensureExpenseDebit({
      id: expense.id,
      date: expense.date,
      amount: totalAmount,
      description: expense.description,
      fundedBy: expense.fundedBy,
      userId: session.user.id,
    })
  }

  // COLLECTED_CASH → deduct full amount from owner wallet
  if (parsed.fundingSource === "COLLECTED_CASH" && expense.fundedBy) {
    await prisma.ownerTransaction.create({
      data: {
        ownerName: expense.fundedBy,
        type: "EXPENSE_PAID",
        amount: totalAmount,
        date: expense.date,
        description: expense.description || expense.category,
        expenseId: expense.id,
      },
    })
  }

  // MIXED → only collected portion from owner wallet; self-funded is NOT a wallet transaction
  if (parsed.fundingSource === "MIXED" && expense.fundedBy) {
    const collectedPortion = parsed.collectedAmount || 0
    if (collectedPortion > 0) {
      await prisma.ownerTransaction.create({
        data: {
          ownerName: expense.fundedBy,
          type: "EXPENSE_PAID",
          amount: collectedPortion,
          date: expense.date,
          description: expense.description || expense.category,
          expenseId: expense.id,
        },
      })
    }
  }

  await logActivity(session.user.id, "Expense Created", "expense", expense.id, JSON.stringify(parsed))
  revalidatePath("/expenses")
  revalidatePath("/owner-cash")
  return expense
}

export async function updateExpense(id: string, formData: FormData) {
  const session = await assertCan("expense.update")

  const existing = await prisma.expense.findUnique({ where: { id } })
  if (!existing) throw new Error("Expense not found")

  // Only owner can edit approved/rejected expenses
  if (existing.status !== "PENDING" && session.user.role !== "owner")
    throw new Error("Only owner can edit approved or rejected expenses")

  const file = formData.get("attachment") as File | null
  const removeAttachment = formData.get("removeAttachment") === "true"
  const raw = Object.fromEntries(formData)
  const parsed = expenseSchema.parse(raw)

  // Editing into a Bank Deposit category → convert to a bank credit and drop the expense row
  if (await isBankDepositCategory(parsed.expenseCategoryId)) {
    const account = await getDefaultBankAccount()
    await prisma.bankTransaction.create({
      data: {
        accountId: account.id,
        type: "CREDIT",
        date: new Date(parsed.date),
        amount: Math.round(parsed.amount * 100) / 100,
        ownerName: parsed.fundedBy || existing.fundedBy || "Vishnu Enterprise",
        description: parsed.description || `Deposit to bank — ${parsed.category}`,
        notes: parsed.notes || null,
        userId: session.user.id,
      },
    })
    await removeExpenseDebit(existing.id)
    if (existing.attachment) {
      try { await unlink(path.join(process.cwd(), "public", existing.attachment)) } catch {}
    }
    await prisma.expense.delete({ where: { id } })
    await logActivity(session.user.id, "Expense converted to Bank Deposit", "expense", id, parsed.category)
    revalidatePath("/bank")
    revalidatePath("/expenses")
    return { id, type: "deposit" }
  }

  const saved = file?.size ? await saveFile(file) : null

  let attachment = existing.attachment
  let attachmentName = existing.attachmentName
  if (saved) {
    attachment = saved.attachment
    attachmentName = saved.attachmentName
  }
  if (removeAttachment) {
    if (existing.attachment) {
      try { await unlink(path.join(process.cwd(), "public", existing.attachment)) } catch {}
    }
    attachment = null
    attachmentName = null
  }

  const ugstCgst = parsed.cgst ?? 0
  const ugstSgst = parsed.sgst ?? 0
  const ugstIgst = parsed.igst ?? 0

  // Editing an expense resets status to PENDING unless owner is editing
  const newStatus = session.user.role === "owner" ? (parsed.status || existing.status) : "PENDING"

  // Derive deductFromBank from fundingSource
  const deductFromBank = parsed.fundingSource === "BANK"

  // Clean up old owner transactions and bank debits before reapplying
  await prisma.ownerTransaction.deleteMany({ where: { expenseId: id } })
  await removeExpenseDebit(id)

  const expense = await prisma.expense.update({
    where: { id },
    data: {
      ...parsed,
      date: new Date(parsed.date),
      gstAmount: ugstCgst + ugstSgst + ugstIgst || (parsed.gstAmount ?? 0),
      cgst: ugstCgst,
      sgst: ugstSgst,
      igst: ugstIgst,
      expenseCategoryId: parsed.expenseCategoryId || null,
      attachment,
      attachmentName,
      status: newStatus,
      deductFromBank,
    },
  })

  const totalAmount = expense.amount + expense.gstAmount

  if (deductFromBank) {
    await ensureExpenseDebit({
      id: expense.id,
      date: expense.date,
      amount: totalAmount,
      description: expense.description,
      fundedBy: expense.fundedBy,
      userId: session.user.id,
    })
  }

  // COLLECTED_CASH → deduct full amount from owner wallet
  if (parsed.fundingSource === "COLLECTED_CASH" && expense.fundedBy) {
    await prisma.ownerTransaction.create({
      data: {
        ownerName: expense.fundedBy,
        type: "EXPENSE_PAID",
        amount: totalAmount,
        date: expense.date,
        description: expense.description || expense.category,
        expenseId: expense.id,
      },
    })
  }

  // MIXED → only collected portion from owner wallet; self-funded is NOT a wallet transaction
  if (parsed.fundingSource === "MIXED" && expense.fundedBy) {
    const collectedPortion = parsed.collectedAmount || 0
    if (collectedPortion > 0) {
      await prisma.ownerTransaction.create({
        data: {
          ownerName: expense.fundedBy,
          type: "EXPENSE_PAID",
          amount: collectedPortion,
          date: expense.date,
          description: expense.description || expense.category,
          expenseId: expense.id,
        },
      })
    }
  }

  await logActivity(session.user.id, "Expense Updated", "expense", id, JSON.stringify(parsed))
  revalidatePath("/expenses")
  revalidatePath("/owner-cash")
  return expense
}

export async function deleteExpense(id: string) {
  const session = await assertCan("expense.delete")

  const expense = await prisma.expense.findUnique({ where: { id } })
  if (expense?.attachment) {
    try { await unlink(path.join(process.cwd(), "public", expense.attachment)) } catch {}
  }

  await removeExpenseDebit(id)
  await prisma.ownerTransaction.deleteMany({ where: { expenseId: id } })
  await prisma.expense.delete({ where: { id } })
  await logActivity(session.user.id, "Expense Deleted", "expense", id, "")
  revalidatePath("/expenses")
  revalidatePath("/owner-cash")
}

// Approve / Reject
export async function approveExpense(id: string) {
  const session = await assertCan("expense.approve")

  const expense = await prisma.expense.update({
    where: { id },
    data: { status: "APPROVED", approvedBy: session.user.name, approvedAt: new Date() },
  })

  await logActivity(session.user.id, "Expense Approved", "expense", id, "")
  revalidatePath("/expenses")
  revalidatePath("/expenses/approve")
  return expense
}

export async function rejectExpense(id: string) {
  const session = await assertCan("expense.approve")

  const expense = await prisma.expense.update({
    where: { id },
    data: { status: "REJECTED", approvedBy: session.user.name, approvedAt: new Date() },
  })

  await logActivity(session.user.id, "Expense Rejected", "expense", id, "")
  revalidatePath("/expenses")
  revalidatePath("/expenses/approve")
  return expense
}

export async function getExpenseCategoryStats() {
  const categories = await prisma.expenseCategory.findMany({
    where: { active: true },
    orderBy: { sortOrder: "asc" },
  })

  const stats = []
  for (const cat of categories) {
    const total = await prisma.expense.aggregate({
      where: { expenseCategoryId: cat.id, status: "APPROVED" },
      _sum: { amount: true },
      _count: true,
    })
    stats.push({
      category: cat,
      totalAmount: total._sum.amount || 0,
      count: total._count,
    })
  }

  return stats
}
