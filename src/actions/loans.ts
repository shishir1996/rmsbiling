"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { ensureExpenseDebit, removeExpenseDebit } from "./bank"
import { z } from "zod"
import { findInterestRate } from "@/lib/loan-utils"
import type { Prisma } from "@prisma/client"

const loanSchema = z
  .object({
    disbursementAmount: z.coerce.number().min(1, "Amount is required"),
    loanType: z.enum(["FIXED", "VARIABLE"]).default("FIXED"),
    emiPerMonth: z.coerce.number().nonnegative().optional(),
    tenure: z.coerce.number().int().min(1, "Tenure is required"),
    startDate: z.string().min(1, "Start date is required"),
    remarks: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.loanType === "FIXED" && (!data.emiPerMonth || data.emiPerMonth <= 0)) {
      ctx.addIssue({ code: "custom", path: ["emiPerMonth"], message: "EMI is required for a fixed-rate loan" })
    }
  })

export async function createLoan(data: z.infer<typeof loanSchema>) {
  const session = await assertCan("loan.create")

  const parsed = loanSchema.parse(data)
  const P = parsed.disbursementAmount
  const emi = parsed.loanType === "FIXED" ? parsed.emiPerMonth || 0 : 0
  const n = parsed.tenure
  const isVariable = parsed.loanType === "VARIABLE"

  // For variable-rate loans we do not assume a monthly amount: the rate and
  // interest figures are unknown until the bank actually deducts each month.
  const monthlyRate = isVariable ? 0 : findInterestRate(P, emi, n)
  const totalInterest = isVariable ? 0 : Math.round((emi * n - P) * 100) / 100

  const loan = await prisma.loan.create({
    data: {
      disbursementAmount: P,
      emiPerMonth: emi,
      loanType: parsed.loanType,
      tenure: n,
      startDate: new Date(parsed.startDate),
      monthlyRate,
      totalInterest,
      status: "ACTIVE",
      remarks: parsed.remarks || null,
    },
  })

  // Generate the month timeline (for fixed loans this is a real amortization,
  // for variable loans it is purely a paid/remaining tracker with no amounts).
  const r = isVariable ? 0 : monthlyRate / 12 / 100
  let balance = P
  const requested: Prisma.LoanRepaymentUncheckedCreateInput[] = []
  for (let i = 1; i <= n; i++) {
    const interest = isVariable ? 0 : balance * r
    const principal = isVariable ? 0 : Math.min(emi - interest, balance)
    const endingBalance = balance - principal
    const dueDate = new Date(parsed.startDate)
    dueDate.setMonth(dueDate.getMonth() + i)

    requested.push({
      loanId: loan.id,
      monthNumber: i,
      dueDate,
      amount: isVariable ? 0 : emi,
      principal: isVariable ? 0 : Math.round(principal * 100) / 100,
      interest: isVariable ? 0 : Math.round(interest * 100) / 100,
      status: "PENDING",
    })
    balance = endingBalance
  }

  await prisma.loanRepayment.createMany({ data: requested })

  await logActivity(session.user.id, "Loan Created", "loan", loan.id, `${loanTypeLabel(parsed.loanType)} ${P} / ${n} months`)
  revalidatePath("/loans")
  return loan
}

function loanTypeLabel(t: string) {
  return t === "VARIABLE" ? "Variable-rate" : "Fixed-rate"
}

export async function getLoans() {
  const loans = await prisma.loan.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      repayments: { orderBy: { monthNumber: "asc" } },
      bankEmiExpenses: { orderBy: { date: "asc" } },
    },
  })
  return loans
}

async function findBankEmiCategory() {
  let cat = await prisma.expenseCategory.findUnique({ where: { name: "Bank EMI" } })
  if (!cat) {
    cat = await prisma.expenseCategory.create({
      data: {
        name: "Bank EMI",
        group: "FINANCE",
        gstEligible: false,
        incomeTaxDeductible: true,
        capitalAsset: false,
        cashOutflow: true,
        manufacturingCost: false,
        defaultGstRate: 0,
      },
    })
  }
  return cat
}

const recordEmiSchema = z.object({
  loanId: z.string().min(1, "Loan is required"),
  amount: z.coerce.number().positive("Amount must be positive"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().optional(),
})

export async function recordEmi(data: z.infer<typeof recordEmiSchema>) {
  const session = await assertCan("loan.repay")

  const parsed = recordEmiSchema.parse(data)
  const loan = await prisma.loan.findUnique({
    where: { id: parsed.loanId },
    include: { repayments: { orderBy: { monthNumber: "asc" } } },
  })
  if (!loan) throw new Error("Loan not found")
  if (loan.status !== "ACTIVE") throw new Error("Loan is not active")

  const amount = Math.round(parsed.amount * 100) / 100
  const date = new Date(`${parsed.date}T00:00:00`)
  const bankEmiCat = await findBankEmiCategory()
  const next = loan.repayments.find((r) => r.status === "PENDING")
  const dateLabel = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
  const monthLabel = next ? `#${next.monthNumber}` : ""
  const description = `Loan EMI ${monthLabel} ${loan.remarks ? `(${loan.remarks})` : ""} ${dateLabel}`.trim()

  const expense = await prisma.expense.create({
    data: {
      date,
      category: "Bank EMI",
      expenseCategoryId: bankEmiCat.id,
      amount,
      vendorName: loan.remarks || "Bank EMI",
      description,
      paymentMode: "BANK",
      status: "APPROVED",
      fundedBy: "Vishnu Enterprise",
      deductFromBank: true,
      loanId: loan.id,
      loanRepaymentId: next?.id ?? null,
      notes: parsed.notes || null,
      userId: session.user.id,
    },
  })

  await ensureExpenseDebit({
    id: expense.id,
    date: expense.date,
    amount: expense.amount,
    description: expense.description,
    fundedBy: expense.fundedBy,
    userId: session.user.id,
  })

  if (next) {
    await prisma.loanRepayment.update({
      where: { id: next.id },
      data: { status: "PAID", paidDate: date },
    })
  }

  await logActivity(session.user.id, "Bank EMI Recorded", "loan", loan.id, `${description} — ${amount}`)
  revalidatePath("/loans")
  revalidatePath("/expenses")
  revalidatePath("/bank")
  return { ok: true, expenseId: expense.id }
}

export async function deleteBankEmi(expenseId: string) {
  const session = await assertCan("loan.delete")

  const expense = await prisma.expense.findUnique({ where: { id: expenseId } })
  if (!expense || !expense.loanId) throw new Error("Not a linked bank EMI record")

  if (expense.loanRepaymentId) {
    await prisma.loanRepayment.updateMany({
      where: { id: expense.loanRepaymentId, loanId: expense.loanId },
      data: { status: "PENDING", paidDate: null },
    })
  }

  await removeExpenseDebit(expense.id).catch(() => {})
  await prisma.expense.delete({ where: { id: expense.id } })

  await logActivity(session.user.id, "Bank EMI Removed", "loan", expense.loanId, expense.description || "")
  revalidatePath("/loans")
  revalidatePath("/expenses")
  revalidatePath("/bank")
  return { ok: true }
}

export async function markRepaymentPaid(repaymentId: string) {
  const session = await assertCan("loan.repay")

  const repayment = await prisma.loanRepayment.update({
    where: { id: repaymentId },
    data: { status: "PAID", paidDate: new Date() },
  })

  revalidatePath("/loans")
  return repayment
}

export async function unmarkRepayment(repaymentId: string) {
  const session = await assertCan("loan.delete")

  // Remove old-style auto-created expense entries (Loan Interest / Loan Principal only)
  const repayment = await prisma.loanRepayment.findUnique({ where: { id: repaymentId } })
  if (repayment) {
    const expenses = await prisma.expense.findMany({
      where: {
        loanId: repayment.loanId,
        category: { in: ["Loan Interest", "Loan Principal"] },
        description: { contains: `Loan EMI #${repayment.monthNumber}` },
      },
    })
    for (const e of expenses) {
      await removeExpenseDebit(e.id).catch(() => {})
    }
    await prisma.expense.deleteMany({
      where: {
        loanId: repayment.loanId,
        category: { in: ["Loan Interest", "Loan Principal"] },
        description: { contains: `Loan EMI #${repayment.monthNumber}` },
      },
    })
  }

  await prisma.loanRepayment.update({
    where: { id: repaymentId },
    data: { status: "PENDING", paidDate: null },
  })

  revalidatePath("/loans")
}

export async function closeLoan(loanId: string) {
  const session = await assertCan("loan.delete")

  await prisma.loan.update({
    where: { id: loanId },
    data: { status: "CLOSED" },
  })

  // Mark remaining repayments as skipped
  await prisma.loanRepayment.updateMany({
    where: { loanId, status: "PENDING" },
    data: { status: "SKIPPED" },
  })

  await logActivity(session.user.id, "Loan Closed", "loan", loanId, "")
  revalidatePath("/loans")
}

export async function deleteLoan(loanId: string) {
  const session = await assertCan("loan.delete")

  await prisma.loanRepayment.deleteMany({ where: { loanId } })
  await prisma.loan.delete({ where: { id: loanId } })

  await logActivity(session.user.id, "Loan Deleted", "loan", loanId, "")
  revalidatePath("/loans")
}
