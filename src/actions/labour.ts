"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { ensureExpenseDebit, removeExpenseDebit } from "./bank"
import { z } from "zod"
import {
  calculateGross,
  eachDayBetween,
  getAdvanceLimit,
  getPaidDays,
  getWorkingDays,
  toDateKey,
  WEEKLY_OFF_INDEX,
} from "@/lib/payroll-utils"

const workerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  type: z.enum(["LABOUR", "OPERATOR"]),
  wageType: z.enum(["DAILY", "FIXED"]),
  dailyWage: z.coerce.number().min(0).default(0),
  fixedSalary: z.coerce.number().min(0).default(0),
  phone: z.string().optional().default(""),
  payCycle: z.enum(["WEEKLY", "MONTHLY"]).default("WEEKLY"),
  address: z.string().optional().default(""),
  aadhaar: z.string().optional().default(""),
  pan: z.string().optional().default(""),
  bankName: z.string().optional().default(""),
  bankAccount: z.string().optional().default(""),
  ifsc: z.string().optional().default(""),
  joiningDate: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  active: z.boolean().default(true),
})

type WorkerInput = z.infer<typeof workerSchema>

function toWorkerData(data: WorkerInput) {
  const { joiningDate, ...rest } = data
  return {
    ...rest,
    joiningDate: joiningDate ? new Date(joiningDate + "T00:00:00.000Z") : null,
  }
}

async function requireManager() {
  return assertCan("labour.write")
}

// ─── Workers ────────────────────────────────────────────
export async function getWorkers(activeOnly = true) {
  return prisma.worker.findMany({
    where: activeOnly ? { active: true } : {},
    include: { _count: { select: { attendances: true, labourPayments: true } } },
    orderBy: { name: "asc" },
  })
}

export async function createWorker(data: WorkerInput) {
  const session = await requireManager()
  const parsed = workerSchema.parse(data)
  const worker = await prisma.worker.create({ data: toWorkerData(parsed) })

  await logActivity(session.user.id, `Worker Created: ${parsed.name}`, "worker", worker.id)
  revalidatePath("/labour")
  return worker
}

export async function updateWorker(id: string, data: WorkerInput) {
  const session = await requireManager()
  const parsed = workerSchema.parse(data)
  const worker = await prisma.worker.update({ where: { id }, data: toWorkerData(parsed) })

  await logActivity(session.user.id, `Worker Updated: ${parsed.name}`, "worker", id)
  revalidatePath("/labour")
  return worker
}

export async function deleteWorker(id: string) {
  const session = await requireManager()
  if (session.user.role !== "owner") throw new Error("Unauthorized")

  await prisma.worker.delete({ where: { id } })
  await logActivity(session.user.id, "Worker Deleted", "worker", id)
  revalidatePath("/labour")
}

// ─── Attendance ─────────────────────────────────────────
function toUtcMidnight(date: string) {
  return new Date(date + "T00:00:00.000Z")
}

export async function getAttendance(date: string) {
  const start = toUtcMidnight(date)
  const end = new Date(start.getTime() + 86400000)

  const records = await prisma.attendance.findMany({
    where: { date: { gte: start, lt: end } },
  })
  const recordMap = new Map(records.map((r) => [r.workerId, r]))

  const workers = await prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" } })

  return workers.map((w) => ({
    workerId: w.id,
    workerName: w.name,
    workerType: w.type,
    wageType: w.wageType,
    status: recordMap.get(w.id)?.status || null,
  }))
}

export async function getMonthAttendance(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))

  const [records, workers, shutdowns] = await Promise.all([
    prisma.attendance.findMany({ where: { date: { gte: start, lt: end } } }),
    prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lt: end } } }),
  ])

  const recordMap = new Map(records.map((r) => [`${r.workerId}_${toDateKey(r.date)}`, r.status]))
  const shutdownKeys = new Set(shutdowns.map((s) => toDateKey(s.date)))

  return {
    shutdowns: shutdowns.map((s) => ({ id: s.id, date: toDateKey(s.date), reason: s.reason })),
    shutdownKeys: Array.from(shutdownKeys),
    days: workers.map((w) => ({
      workerId: w.id,
      workerName: w.name,
      statuses: Array.from({ length: end.getUTCDate() }).map((_, i) => {
        const key = toDateKey(new Date(Date.UTC(year, month - 1, i + 1)))
        if (shutdownKeys.has(key)) return "SHUTDOWN"
        if (new Date(key + "T00:00:00.000Z").getUTCDay() === WEEKLY_OFF_INDEX) return "OFF"
        return recordMap.get(`${w.id}_${key}`) || null
      }),
    })),
  }
}

export async function getWorkerAttendanceMonth(workerId: string, year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))

  const [worker, records, shutdowns] = await Promise.all([
    prisma.worker.findUnique({ where: { id: workerId } }),
    prisma.attendance.findMany({ where: { workerId, date: { gte: start, lt: end } } }),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lt: end } } }),
  ])
  if (!worker) throw new Error("Worker not found")

  const recordMap = new Map(records.map((r) => [toDateKey(r.date), r.status]))
  const shutdownMap = new Map(shutdowns.map((s) => [toDateKey(s.date), s.reason]))

  const lastDay = toDateKey(new Date(end.getTime() - 86400000))
  const shutdownKeys = new Set(shutdownMap.keys())
  const days = eachDayBetween(toDateKey(start), lastDay).map((key) => {
    const dow = new Date(key + "T00:00:00.000Z").getUTCDay()
    const shutdownReason = shutdownMap.get(key) || null
    return {
      date: key,
      dow,
      isOff: dow === WEEKLY_OFF_INDEX,
      shutdownReason,
      status: shutdownReason ? null : recordMap.get(key) || null,
    }
  })

  const present = records.filter((r) => r.status === "PRESENT").length
  const half = records.filter((r) => r.status === "HALF_DAY").length
  const absent = records.filter((r) => r.status === "ABSENT").length
  const unmarked = days.filter((d) => !d.status && !d.isOff && !d.shutdownReason).length

  return {
    worker: {
      id: worker.id,
      name: worker.name,
      type: worker.type,
      wageType: worker.wageType,
      dailyWage: worker.dailyWage,
      fixedSalary: worker.fixedSalary,
      payCycle: worker.payCycle,
    },
    days,
    present,
    half,
    absent,
    unmarked,
    paidDays: getPaidDays(present, half),
    workingDayCount: getWorkingDays(toDateKey(start), lastDay, shutdownKeys).length,
  }
}

export async function markAttendance(date: string, workerId: string, status: string) {
  const session = await requireManager()

  const dateStart = toUtcMidnight(date)

  if (status === "UNSET") {
    await prisma.attendance.deleteMany({ where: { workerId, date: dateStart } })
  } else {
    await prisma.attendance.upsert({
      where: { workerId_date: { workerId, date: dateStart } },
      update: { status },
      create: { workerId, date: dateStart, status },
    })
  }

  revalidatePath("/labour")
}

export async function bulkMarkAttendance(date: string, records: { workerId: string; status: string }[]) {
  const session = await requireManager()

  const dateStart = toUtcMidnight(date)

  for (const r of records) {
    if (r.status === "UNSET") {
      await prisma.attendance.deleteMany({ where: { workerId: r.workerId, date: dateStart } })
    } else {
      await prisma.attendance.upsert({
        where: { workerId_date: { workerId: r.workerId, date: dateStart } },
        update: { status: r.status },
        create: { workerId: r.workerId, date: dateStart, status: r.status },
      })
    }
  }

  revalidatePath("/labour")
}

// ─── Shutdown days ──────────────────────────────────────
export async function getShutdownDays(startKey?: string, endKey?: string) {
  return prisma.shutdownDay.findMany({
    where:
      startKey && endKey
        ? { date: { gte: toUtcMidnight(startKey), lte: toUtcMidnight(endKey) } }
        : undefined,
    orderBy: { date: "desc" },
  })
}

export async function markShutdownDay(date: string, reason?: string) {
  const session = await requireManager()
  const existing = await prisma.shutdownDay.findUnique({ where: { date: toUtcMidnight(date) } })
  if (existing) throw new Error("This day is already marked as shutdown")

  const day = await prisma.shutdownDay.create({
    data: { date: toUtcMidnight(date), reason: reason || null },
  })
  await logActivity(session.user.id, `Shutdown day marked: ${date}${reason ? ` (${reason})` : ""}`, "setting")
  revalidatePath("/labour")
  return day
}

export async function deleteShutdownDay(id: string) {
  const session = await requireManager()
  await prisma.shutdownDay.delete({ where: { id } })
  await logActivity(session.user.id, "Shutdown day removed", "setting")
  revalidatePath("/labour")
}

// ─── Advances ───────────────────────────────────────────
export async function getWorkerAdvances(workerId?: string) {
  return prisma.workerAdvance.findMany({
    where: workerId ? { workerId } : undefined,
    include: { worker: { select: { name: true } } },
    orderBy: { date: "desc" },
  })
}

export async function getOutstandingAdvances() {
  const [advances, payments] = await Promise.all([
    prisma.workerAdvance.groupBy({ by: ["workerId"], _sum: { amount: true } }),
    prisma.labourPayment.groupBy({ by: ["workerId"], _sum: { advanceRecovered: true } }),
  ])
  const paid = new Map(payments.map((p) => [p.workerId, p._sum.advanceRecovered || 0]))
  return new Map(
    advances.map((a) => [a.workerId, (a._sum.amount || 0) - (paid.get(a.workerId) || 0)])
  )
}

export async function createWorkerAdvance(data: {
  workerId: string
  amount: number
  date: string
  fundedBy?: string
  paymentMode?: string
  notes?: string
}) {
  const session = await requireManager()
  const worker = await prisma.worker.findUnique({ where: { id: data.workerId } })
  if (!worker) throw new Error("Worker not found")
  if (!data.amount || data.amount <= 0) throw new Error("Advance amount must be greater than zero")

  const outstandingMap = await getOutstandingAdvances()
  const outstanding = outstandingMap.get(data.workerId) || 0

  const setting = await prisma.companySetting.findUnique({ where: { key: "advanceLimitPercent" } })
  const limitPercent = parseFloat(setting?.value || "") || 50
  const limit = getAdvanceLimit(worker.wageType, worker.dailyWage, worker.fixedSalary, limitPercent)

  if (outstanding + data.amount > limit) {
    throw new Error(
      `Advance limit exceeded: outstanding ₹${outstanding.toFixed(2)} + ₹${data.amount.toFixed(
        2
      )} exceeds the limit of ₹${limit.toFixed(2)} (${limitPercent}% of monthly wages)`
    )
  }

  const fundedBy = data.fundedBy?.trim() || "Vishnu Enterprise"
  const paymentMode = data.paymentMode?.trim() || "CASH"
  const amount = Math.round(data.amount * 100) / 100

  const advance = await prisma.workerAdvance.create({
    data: {
      workerId: data.workerId,
      amount,
      date: toUtcMidnight(data.date),
      fundedBy,
      paymentMode,
      notes: data.notes || null,
    },
  })

  // Auto-create expense entry in "Labour" category (advance given)
  const labourCat = await prisma.expenseCategory.findUnique({ where: { name: "Labour" } })
  if (labourCat) {
    const deductFromBank = fundedBy === "Vishnu Enterprise"
    const description = `Worker Advance — ${worker.name} (${worker.type}) — funded by ${fundedBy}${
      data.notes ? ` — ${data.notes}` : ""
    }`
    const expense = await prisma.expense.create({
      data: {
        date: toUtcMidnight(data.date),
        category: "Labour",
        expenseCategoryId: labourCat.id,
        amount,
        vendorName: worker.name,
        description,
        paymentMode,
        status: "APPROVED",
        fundedBy,
        deductFromBank,
        userId: session.user.id,
      },
    })
    await prisma.workerAdvance.update({ where: { id: advance.id }, data: { expenseId: expense.id } })
    if (deductFromBank) {
      await ensureExpenseDebit({
        id: expense.id,
        date: expense.date,
        amount: expense.amount,
        description: expense.description,
        fundedBy: expense.fundedBy,
        userId: session.user.id,
      })
    }
  }

  await logActivity(session.user.id, `Worker Advance: ${worker.name} — ₹${data.amount} (${fundedBy})`, "worker", data.workerId)
  revalidatePath("/labour")
  return advance
}

export async function updateWorkerAdvance(data: {
  id: string
  workerId: string
  amount: number
  date: string
  fundedBy?: string
  paymentMode?: string
  notes?: string
}) {
  const session = await requireManager()
  if (!session.user.isSuperAdmin) throw new Error("Only superadmin can edit advances")

  const existing = await prisma.workerAdvance.findUnique({ where: { id: data.id } })
  if (!existing) throw new Error("Advance not found")

  const worker = await prisma.worker.findUnique({ where: { id: data.workerId } })
  if (!worker) throw new Error("Worker not found")
  if (!data.amount || data.amount <= 0) throw new Error("Advance amount must be greater than zero")

  const outstandingMap = await getOutstandingAdvances()
  const currentOutstanding = outstandingMap.get(data.workerId) || 0
  const netOutstanding = existing.workerId === data.workerId ? currentOutstanding - existing.amount : currentOutstanding

  const setting = await prisma.companySetting.findUnique({ where: { key: "advanceLimitPercent" } })
  const limitPercent = parseFloat(setting?.value || "") || 50
  const limit = getAdvanceLimit(worker.wageType, worker.dailyWage, worker.fixedSalary, limitPercent)

  if (netOutstanding + data.amount > limit) {
    throw new Error(
      `Advance limit exceeded: outstanding ₹${netOutstanding.toFixed(2)} + ₹${data.amount.toFixed(
        2
      )} exceeds the limit of ₹${limit.toFixed(2)} (${limitPercent}% of monthly wages)`
    )
  }

  const fundedBy = data.fundedBy?.trim() || "Vishnu Enterprise"
  const paymentMode = data.paymentMode?.trim() || "CASH"
  const amount = Math.round(data.amount * 100) / 100
  const date = toUtcMidnight(data.date)

  const advance = await prisma.workerAdvance.update({
    where: { id: data.id },
    data: {
      workerId: data.workerId,
      amount,
      date,
      fundedBy,
      paymentMode,
      notes: data.notes || null,
    },
  })

  // Keep the linked expense and bank book in sync
  const labourCat = await prisma.expenseCategory.findUnique({ where: { name: "Labour" } })
  if (labourCat) {
    const deductFromBank = fundedBy === "Vishnu Enterprise"
    const description = `Worker Advance — ${worker.name} (${worker.type}) — funded by ${fundedBy}${
      data.notes ? ` — ${data.notes}` : ""
    }`
    const expenseData = {
      date,
      amount,
      vendorName: worker.name,
      description,
      paymentMode,
      fundedBy,
      deductFromBank,
    }
    if (existing.expenseId) {
      const expense = await prisma.expense.update({
        where: { id: existing.expenseId },
        data: expenseData,
      })
      if (deductFromBank) {
        await ensureExpenseDebit({
          id: expense.id,
          date,
          amount,
          description,
          fundedBy,
          userId: session.user.id,
        })
      } else {
        await removeExpenseDebit(expense.id)
      }
    } else {
      const expense = await prisma.expense.create({
        data: {
          ...expenseData,
          category: "Labour",
          expenseCategoryId: labourCat.id,
          status: "APPROVED",
          userId: session.user.id,
        },
      })
      await prisma.workerAdvance.update({ where: { id: advance.id }, data: { expenseId: expense.id } })
      if (deductFromBank) {
        await ensureExpenseDebit({
          id: expense.id,
          date,
          amount,
          description,
          fundedBy,
          userId: session.user.id,
        })
      }
    }
  }

  await logActivity(session.user.id, `Worker Advance Updated: ${worker.name} — ₹${amount} (${fundedBy})`, "worker", data.workerId)
  revalidatePath("/labour")
  return advance
}

// ─── Payments ───────────────────────────────────────────
export async function getWorkerAttendanceForPeriod(workerId: string, startDate: string, endDate: string) {
  const start = new Date(startDate + "T00:00:00.000Z")
  const end = new Date(endDate + "T23:59:59.999Z")

  const [worker, attendances, existingPayments, shutdownDays, outstandingMap] = await Promise.all([
    prisma.worker.findUnique({ where: { id: workerId } }),
    prisma.attendance.findMany({
      where: { workerId, date: { gte: start, lte: end } },
      orderBy: { date: "asc" },
    }),
    prisma.labourPayment.findMany({
      where: { workerId, paymentDate: { gte: start, lte: end } },
    }),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lte: end } } }),
    getOutstandingAdvances(),
  ])

  const presentDays = attendances.filter((a) => a.status === "PRESENT").length
  const halfDays = attendances.filter((a) => a.status === "HALF_DAY").length
  const paidDays = getPaidDays(presentDays, halfDays)
  const totalDays = paidDays

  const shutdownKeys = new Set(shutdownDays.map((s) => toDateKey(s.date)))
  const workingDays = getWorkingDays(startDate, endDate, shutdownKeys)
  const excludedDays = shutdownDays.map((s) => ({ date: toDateKey(s.date), reason: s.reason || "Shutdown" }))

  let gross = 0
  let rate = 0
  if (worker) {
    rate = worker.wageType === "FIXED" ? worker.fixedSalary : worker.dailyWage
    gross = calculateGross(worker.wageType, worker.dailyWage, worker.fixedSalary, paidDays, workingDays.length)
  }

  const outstandingAdvance = worker ? outstandingMap.get(worker.id) || 0 : 0

  const overlapPayments = existingPayments.filter(
    (p) => p.periodStart.getTime() < end.getTime() && p.periodEnd.getTime() > start.getTime()
  )

  return {
    worker,
    attendances,
    existingPayments,
    overlapPayments,
    presentDays,
    halfDays,
    paidDays,
    totalDays,
    workingDays,
    workingDayCount: workingDays.length,
    excludedDays,
    shutdownKeys,
    gross,
    rate,
    outstandingAdvance,
  }
}

export async function createLabourPayment(data: {
  workerId: string
  periodStart: string
  periodEnd: string
  totalDays: number
  rate: number
  amount: number
  advanceRecovered: number
  otherDeductions: number
  deductionNotes?: string
  payCycle: string
  paymentDate: string
  paymentMode: string
  fundedBy?: string
  notes?: string
}) {
  const session = await requireManager()

  const worker = await prisma.worker.findUnique({ where: { id: data.workerId } })
  if (!worker) throw new Error("Worker not found")

  const fundedBy = data.fundedBy?.trim() || "Vishnu Enterprise"

  const periodStart = new Date(data.periodStart)
  const periodEnd = new Date(data.periodEnd)

  // Deny duplicate: an existing payment whose period overlaps this one
  const overlap = await prisma.labourPayment.findFirst({
    where: {
      workerId: data.workerId,
      periodStart: { lt: periodEnd },
      periodEnd: { gt: periodStart },
    },
    orderBy: { paymentDate: "desc" },
  })
  if (overlap) {
    throw new Error(
      `Payment already recorded for ${worker.name} (₹${overlap.netAmount}) for ${data.periodStart} to ${
        overlap.periodEnd ? toDateKey(overlap.periodEnd) : ""
      } on ${toDateKey(overlap.paymentDate)}. Delete that payment first to re-pay this period.`
    )
  }

  const advanceRecovered = Math.max(0, Math.round((data.advanceRecovered || 0) * 100) / 100)
  const otherDeductions = Math.max(0, Math.round((data.otherDeductions || 0) * 100) / 100)
  const gross = Math.round(data.amount * 100) / 100
  const netAmount = Math.round((gross - advanceRecovered - otherDeductions) * 100) / 100
  if (netAmount < 0) throw new Error("Deductions cannot exceed gross payment amount")

  const payment = await prisma.labourPayment.create({
    data: {
      workerId: data.workerId,
      periodStart,
      periodEnd,
      totalDays: data.totalDays,
      rate: data.rate,
      amount: gross,
      advanceRecovered,
      otherDeductions,
      deductionNotes: data.deductionNotes || null,
      netAmount,
      payCycle: data.payCycle,
      fundedBy,
      paymentDate: new Date(data.paymentDate),
      paymentMode: data.paymentMode,
      notes: data.notes || null,
    },
  })

  // Auto-create expense entry in "Labour" category (net amount paid)
  const labourCat = await prisma.expenseCategory.findUnique({ where: { name: "Labour" } })
  let expenseId: string | null = null
  if (labourCat) {
    const detailParts = [
      `${data.totalDays} days`,
      advanceRecovered > 0 ? `advance recovery ₹${advanceRecovered}` : null,
      otherDeductions > 0 ? `deductions ₹${otherDeductions}` : null,
    ].filter(Boolean)
    const deductFromBank = fundedBy === "Vishnu Enterprise"
    const expense = await prisma.expense.create({
      data: {
        date: new Date(data.paymentDate),
        category: "Labour",
        expenseCategoryId: labourCat.id,
        amount: netAmount,
        vendorName: worker.name,
        description: `Labour Payment — ${worker.name} (${worker.type}) — ${data.periodStart} to ${data.periodEnd} — ${detailParts.join(", ")}`,
        paymentMode: data.paymentMode,
        status: "APPROVED",
        fundedBy,
        deductFromBank,
        userId: session.user.id,
      },
    })
    expenseId = expense.id
    await prisma.labourPayment.update({ where: { id: payment.id }, data: { expenseId } })
    if (deductFromBank) {
      await ensureExpenseDebit({
        id: expense.id,
        date: expense.date,
        amount: expense.amount,
        description: expense.description,
        fundedBy: expense.fundedBy,
        userId: session.user.id,
      })
    }
  }

  await logActivity(
    session.user.id,
    `Labour Payment: ${worker.name} — gross ₹${gross}${advanceRecovered || otherDeductions ? `, net ₹${netAmount}` : ""}`,
    "worker",
    data.workerId
  )
  revalidatePath("/labour")
  return payment
}

export async function deleteLabourPayment(id: string) {
  const session = await requireManager()
  if (session.user.role !== "owner") throw new Error("Only the owner can delete payments")

  const payment = await prisma.labourPayment.findUnique({ where: { id } })
  if (!payment) throw new Error("Payment not found")

  if (payment.expenseId) {
    await prisma.expense.delete({ where: { id: payment.expenseId } }).catch(() => {})
  }
  if (payment.expenseId) {
    await removeExpenseDebit(payment.expenseId).catch(() => {})
  }
  await prisma.labourPayment.delete({ where: { id } })
  await logActivity(session.user.id, `Labour Payment deleted (₹${payment.amount})`, "worker", payment.workerId)
  revalidatePath("/labour")
}

export async function getLabourPayments(workerId?: string) {
  const where: { workerId?: string } = {}
  if (workerId) where.workerId = workerId

  return prisma.labourPayment.findMany({
    where,
    include: { worker: { select: { name: true, type: true } } },
    orderBy: { paymentDate: "desc" },
  })
}

// ─── Reports ────────────────────────────────────────────
export async function getLabourCostReport(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))

  const [workers, payments, advances] = await Promise.all([
    prisma.worker.findMany({ orderBy: { name: "asc" } }),
    prisma.labourPayment.findMany({
      where: { paymentDate: { gte: start, lt: end } },
      include: { worker: { select: { name: true, type: true, wageType: true } } },
      orderBy: { paymentDate: "asc" },
    }),
    prisma.workerAdvance.findMany({ where: { date: { gte: start, lt: end } } }),
  ])

  const paymentsByWorker = new Map<string, typeof payments>()
  for (const p of payments) {
    const list = paymentsByWorker.get(p.workerId) || []
    list.push(p)
    paymentsByWorker.set(p.workerId, list)
  }
  const advancesByWorker = new Map<string, number>()
  for (const a of advances) {
    advancesByWorker.set(a.workerId, (advancesByWorker.get(a.workerId) || 0) + a.amount)
  }

  const rows = workers.map((w) => {
    const workerPayments = paymentsByWorker.get(w.id) || []
    return {
      workerId: w.id,
      workerName: w.name,
      workerType: w.type,
      wageType: w.wageType,
      active: w.active,
      payments: workerPayments.length,
      days: workerPayments.reduce((s, p) => s + p.totalDays, 0),
      gross: workerPayments.reduce((s, p) => s + p.amount, 0),
      advanceRecovered: workerPayments.reduce((s, p) => s + p.advanceRecovered, 0),
      deductions: workerPayments.reduce((s, p) => s + p.otherDeductions, 0),
      netPaid: workerPayments.reduce((s, p) => s + p.netAmount, 0),
      advancesGiven: advancesByWorker.get(w.id) || 0,
    }
  })

  return {
    rows,
    totals: rows.reduce(
      (t, r) => ({
        payments: t.payments + r.payments,
        days: t.days + r.days,
        gross: t.gross + r.gross,
        advanceRecovered: t.advanceRecovered + r.advanceRecovered,
        deductions: t.deductions + r.deductions,
        netPaid: t.netPaid + r.netPaid,
        advancesGiven: t.advancesGiven + r.advancesGiven,
      }),
      { payments: 0, days: 0, gross: 0, advanceRecovered: 0, deductions: 0, netPaid: 0, advancesGiven: 0 }
    ),
  }
}

export async function getAttendanceSummaryReport(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))

  const [workers, records, shutdowns] = await Promise.all([
    prisma.worker.findMany({ orderBy: { name: "asc" } }),
    prisma.attendance.findMany({ where: { date: { gte: start, lt: end } } }),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lt: end } } }),
  ])

  const firstDay = toDateKey(start)
  const lastDay = toDateKey(new Date(end.getTime() - 86400000))
  const shutdownKeys = new Set(shutdowns.map((s) => toDateKey(s.date)))
  const workingDayCount = getWorkingDays(firstDay, lastDay, shutdownKeys).length

  const rows = workers.map((w) => {
    const wRecords = records.filter((r) => r.workerId === w.id)
    const present = wRecords.filter((r) => r.status === "PRESENT").length
    const half = wRecords.filter((r) => r.status === "HALF_DAY").length
    const absent = wRecords.filter((r) => r.status === "ABSENT").length
    const paidDays = getPaidDays(present, half)
    return {
      workerId: w.id,
      workerName: w.name,
      workerType: w.type,
      active: w.active,
      present,
      half,
      absent,
      paidDays,
      attendancePct: workingDayCount > 0 ? Math.round((paidDays / workingDayCount) * 1000) / 10 : 0,
    }
  })

  return {
    rows,
    workingDayCount,
    shutdownCount: shutdowns.length,
  }
}

// ─── Attendance Records (this/prev week, this/prev month, last 3 months) ─
export async function getAttendanceRecords() {
  const DAY_MS = 86400000
  const today = new Date()
  const todayKey = toDateKey(today)
  const tomorrowKey = toDateKey(new Date(today.getTime() + DAY_MS))

  // Week runs Monday–Sunday (Sunday is the weekly off)
  const daysSinceMonday = (today.getUTCDay() + 6) % 7
  const thisMonday = new Date(today.getTime() - daysSinceMonday * DAY_MS)
  const thisWeekStart = toDateKey(thisMonday)
  const thisWeekEnd = toDateKey(new Date(thisMonday.getTime() + 7 * DAY_MS))
  const prevWeekStart = toDateKey(new Date(thisMonday.getTime() - 7 * DAY_MS))

  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  const thisMonthStart = todayKey.slice(0, 8) + "01"
  const thisMonthEnd = toDateKey(new Date(Date.UTC(year, month + 1, 1)))
  const prevMonthStart = toDateKey(new Date(Date.UTC(year, month - 1, 1)))

  const last3MonthsStart = toDateKey(new Date(today.getTime() - 89 * DAY_MS))

  const periods = [
    { id: "thisWeek", label: "This Week", start: thisWeekStart, end: thisWeekEnd },
    { id: "prevWeek", label: "Previous Week", start: prevWeekStart, end: thisWeekStart },
    { id: "thisMonth", label: "This Month", start: thisMonthStart, end: thisMonthEnd },
    { id: "prevMonth", label: "Previous Month", start: prevMonthStart, end: thisMonthStart },
    { id: "last3Months", label: "Last 3 Months", start: last3MonthsStart, end: tomorrowKey },
  ] as const

  const earliestStart = periods.reduce((min, p) => (p.start < min ? p.start : min), last3MonthsStart)
  const latestEnd = periods.reduce((max, p) => (p.end > max ? p.end : max), thisWeekEnd)

  const [records, workers, shutdowns] = await Promise.all([
    prisma.attendance.findMany({ where: { date: { gte: toUtcMidnight(earliestStart), lt: toUtcMidnight(latestEnd) } } }),
    prisma.worker.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.shutdownDay.findMany({ where: { date: { gte: toUtcMidnight(earliestStart), lt: toUtcMidnight(latestEnd) } } }),
  ])

  const shutdownKeys = new Set(shutdowns.map((s) => toDateKey(s.date)))

  // Count working days only up to today so in-progress periods aren't inflated
  const workingDayCounts = new Map<string, number>()
  for (const p of periods) {
    const countEnd = p.end < tomorrowKey ? p.end : tomorrowKey
    const lastCountDay = toDateKey(new Date(toUtcMidnight(countEnd).getTime() - DAY_MS))
    workingDayCounts.set(p.id, getWorkingDays(p.start, lastCountDay, shutdownKeys).length)
  }

  const byWorker = new Map<string, { workerId: string; status: string; dateKey: string }[]>()
  for (const r of records) {
    const key = toDateKey(r.date)
    const list = byWorker.get(r.workerId)
    if (list) list.push({ workerId: r.workerId, status: r.status, dateKey: key })
    else byWorker.set(r.workerId, [{ workerId: r.workerId, status: r.status, dateKey: key }])
  }

  const rows = workers.map((w) => {
    const wRecords = byWorker.get(w.id) || []
    const cells = {} as Record<(typeof periods)[number]["id"], { present: number; half: number; absent: number; workingDays: number }>
    for (const p of periods) {
      const inRange = wRecords.filter((r) => r.dateKey >= p.start && r.dateKey < p.end)
      cells[p.id] = {
        present: inRange.filter((r) => r.status === "PRESENT").length,
        half: inRange.filter((r) => r.status === "HALF_DAY").length,
        absent: inRange.filter((r) => r.status === "ABSENT").length,
        workingDays: workingDayCounts.get(p.id) || 0,
      }
    }
    return {
      workerId: w.id,
      workerName: w.name,
      workerType: w.type,
      cells,
    }
  })

  return {
    periods: periods.map((p) => ({ id: p.id, label: p.label, start: p.start, end: p.end })),
    rows,
  }
}
