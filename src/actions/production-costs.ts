"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import { eachDayBetween, getWorkingDays, toDateKey } from "@/lib/payroll-utils"
import { computeDailyShares } from "@/lib/fixed-cost-share"
import { computeMixMaterials, DEFAULT_PRESET_1, DEFAULT_PRESET_2 } from "@/lib/mix-cost"
import type { MixRecipe } from "@/lib/mix-cost"

const COST_RATE_KEYS = [
  "cementRatePerBag",
  "hardenerRatePerKg",
  "flyAshRatePerTonne",
  "stoneDustRatePerTonne",
  "electricityRatePerUnit",
  "landRentMonthly",
  "emiMonthly",
  "transportFee_TRACTOR",
  "stoneDhamaKg",
  "flyAshDhamaKg",
] as const

const MIX_PRESET_KEYS = [
  "mixPreset1StoneDhama",
  "mixPreset1FlyAshDhama",
  "mixPreset1CementKg",
  "mixPreset1Bricks",
  "mixPreset2StoneDhama",
  "mixPreset2FlyAshDhama",
  "mixPreset2CementKg",
  "mixPreset2Bricks",
] as const

type RateMap = Partial<Record<(typeof COST_RATE_KEYS)[number], number>>

export type MixPresets = {
  kgPerDhama: { stone: number; flyAsh: number }
  preset1: MixRecipe
  preset2: MixRecipe
}

async function requireManager() {
  return assertCan("costsheet.write")
}

function toUtcMidnight(date: string) {
  return new Date(date + "T00:00:00.000Z")
}

async function getRateMap(): Promise<RateMap> {
  const settings = await prisma.companySetting.findMany({ where: { key: { in: [...COST_RATE_KEYS] } } })
  const map: RateMap = {}
  for (const s of settings) {
    const v = parseFloat(s.value)
    if (!isNaN(v)) map[s.key as keyof RateMap] = v
  }
  return map
}

async function getMixPresets(): Promise<MixPresets> {
  const settings = await prisma.companySetting.findMany({ where: { key: { in: [...MIX_PRESET_KEYS, "stoneDhamaKg", "flyAshDhamaKg"] } } })
  const get = (key: string, fallback: number) => {
    const s = settings.find((x) => x.key === key)
    if (!s) return fallback
    const v = parseFloat(s.value)
    return isNaN(v) ? fallback : v
  }
  return {
    kgPerDhama: {
      stone: get("stoneDhamaKg", 18),
      flyAsh: get("flyAshDhamaKg", 10),
    },
    preset1: {
      stoneDhama: get("mixPreset1StoneDhama", DEFAULT_PRESET_1.stoneDhama),
      flyAshDhama: get("mixPreset1FlyAshDhama", DEFAULT_PRESET_1.flyAshDhama),
      cementKg: get("mixPreset1CementKg", DEFAULT_PRESET_1.cementKg),
      bricksPerCycle: get("mixPreset1Bricks", DEFAULT_PRESET_1.bricksPerCycle),
    },
    preset2: {
      stoneDhama: get("mixPreset2StoneDhama", DEFAULT_PRESET_2.stoneDhama),
      flyAshDhama: get("mixPreset2FlyAshDhama", DEFAULT_PRESET_2.flyAshDhama),
      cementKg: get("mixPreset2CementKg", DEFAULT_PRESET_2.cementKg),
      bricksPerCycle: get("mixPreset2Bricks", DEFAULT_PRESET_2.bricksPerCycle),
    },
  }
}

export async function getCostSheetRates() {
  const [rates, presets] = await Promise.all([getRateMap(), getMixPresets()])
  return { rates, presets }
}

// ─── Labour auto-calc from attendance ──────────────────
export async function getLabourCostForDate(date: string) {
  const start = toUtcMidnight(date)
  const end = new Date(start.getTime() + 86400000)

  const [records, workers] = await Promise.all([
    prisma.attendance.findMany({ where: { date: { gte: start, lt: end } } }),
    prisma.worker.findMany({ where: { active: true } }),
  ])
  if (records.length === 0) return 0

  const wageMap = new Map(
    workers.map((w) => [w.id, w.wageType === "FIXED" ? w.fixedSalary / 26 : w.dailyWage])
  )

  let total = 0
  for (const r of records) {
    const wage = wageMap.get(r.workerId) || 0
    if (r.status === "PRESENT") total += wage
    else if (r.status === "HALF_DAY") total += wage * 0.5
  }
  return Math.round(total * 100) / 100
}

// ─── Monthly EMI from Loans ────────────────────────────
export async function getEmiForMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))

  // Prefer actual "Bank EMI" expenses recorded for the month
  const bankEmiCat = await prisma.expenseCategory.findUnique({ where: { name: "Bank EMI" } })
  const emiWhere: Prisma.ExpenseWhereInput = {
    date: { gte: start, lt: end },
    status: { in: ["APPROVED", "PENDING"] },
  }
  if (bankEmiCat) {
    emiWhere.OR = [{ category: "Bank EMI" }, { expenseCategoryId: bankEmiCat.id }]
  } else {
    emiWhere.category = "Bank EMI"
  }

  const actual = await prisma.expense.findMany({ where: emiWhere })
  const actualPaid = actual.filter((e) => e.status === "APPROVED").reduce((s, e) => s + e.amount, 0)
  const actualPending = actual.filter((e) => e.status === "PENDING").reduce((s, e) => s + e.amount, 0)

  if (actualPaid > 0 || actualPending > 0) {
    return {
      emiPaid: Math.round(actualPaid * 100) / 100,
      emiExpected: Math.round(actualPending * 100) / 100,
      amount: Math.round((actualPaid || actualPending) * 100) / 100,
      source: actualPaid > 0 ? ("PAID" as const) : ("EXPECTED" as const),
      loanCount: actual.length,
    }
  }

  // Fallback: scheduled repayments when no actual EMI expense is recorded yet
  const [paid, scheduled] = await Promise.all([
    prisma.loanRepayment.findMany({
      where: { paidDate: { gte: start, lt: end }, status: "PAID" },
    }),
    prisma.loanRepayment.findMany({
      where: { dueDate: { gte: start, lt: end }, status: "PENDING" },
    }),
  ])

  const paidTotal = paid.reduce((s, r) => s + r.amount, 0)
  const scheduledTotal = scheduled.reduce((s, r) => s + r.amount, 0)
  const scheduleAmount = paidTotal || scheduledTotal

  if (scheduleAmount > 0) {
    return {
      emiPaid: Math.round(paidTotal * 100) / 100,
      emiExpected: Math.round(scheduledTotal * 100) / 100,
      amount: Math.round(scheduleAmount * 100) / 100,
      source: paidTotal > 0 ? ("PAID" as const) : ("EXPECTED" as const),
      loanCount: paid.length || scheduled.length,
    }
  }

  // Last resort: the configured monthly EMI (used when the loan is variable or
  // nothing has been recorded yet)
  const rates = await getRateMap()
  const fallback = rates.emiMonthly || 0
  return {
    emiPaid: 0,
    emiExpected: 0,
    amount: fallback,
    source: fallback > 0 ? ("SETTING" as const) : ("NONE" as const),
    loanCount: 0,
  }
}

// ─── Land rent from Expenses ───────────────────────────
async function getLandRentForPeriod(start: Date, end: Date) {
  const landRentCat = await prisma.expenseCategory.findUnique({ where: { name: "Land Rent" } })
  const where: Prisma.ExpenseWhereInput = {
    date: { gte: start, lte: end },
    status: { in: ["APPROVED", "PENDING"] },
  }
  if (landRentCat) {
    where.OR = [{ category: "Land Rent" }, { expenseCategoryId: landRentCat.id }]
  } else {
    where.category = "Land Rent"
  }

  const expenses = await prisma.expense.findMany({ where })
  const approved = expenses.filter((e) => e.status === "APPROVED").reduce((s, e) => s + e.amount, 0)
  const pending = expenses.filter((e) => e.status === "PENDING").reduce((s, e) => s + e.amount, 0)

  return {
    paid: Math.round(approved * 100) / 100,
    expected: Math.round(pending * 100) / 100,
    source: approved > 0 ? ("PAID" as const) : pending > 0 ? ("EXPECTED" as const) : ("NONE" as const),
  }
}

// ─── Cost sheet CRUD ───────────────────────────────────
const sheetSchema = z.object({
  date: z.string().min(1, "Date is required"),
  units: z.coerce.number().min(0).default(0),
  cementBags: z.coerce.number().min(0).default(0),
  hardenerKg: z.coerce.number().min(0).default(0),
  flyAshTonnes: z.coerce.number().min(0).default(0),
  stoneDustTonnes: z.coerce.number().min(0).default(0),
  electricityUnits: z.coerce.number().min(0).default(0),
  cementRate: z.coerce.number().min(0).default(0),
  hardenerRate: z.coerce.number().min(0).default(0),
  flyAshRate: z.coerce.number().min(0).default(0),
  stoneDustRate: z.coerce.number().min(0).default(0),
  electricityRate: z.coerce.number().min(0).default(0),
  labourCost: z.coerce.number().min(0).default(0),
  otherMaterialCost: z.coerce.number().min(0).default(0),
  transportFee: z.coerce.number().min(0).default(0),
  mixMode: z.enum(["RECORDED", "PRESET_1", "PRESET_2", "MANUAL"]).default("RECORDED"),
  mixStoneDhama: z.coerce.number().min(0).default(0),
  mixFlyAshDhama: z.coerce.number().min(0).default(0),
  mixCementKg: z.coerce.number().min(0).default(0),
  mixBricksPerCycle: z.coerce.number().min(0).default(0),
  notes: z.string().optional().default(""),
})

export async function upsertProductionCostSheet(data: z.infer<typeof sheetSchema>) {
  const session = await requireManager()
  const parsed = sheetSchema.parse(data)

  const { date, ...fields } = parsed
  const utcDate = toUtcMidnight(date)

  // Fixed-cost allocation: every calendar day carries an equal slice of the
  // monthly obligation (monthly ÷ days in month). No day is ignored — closed
  // days' slices are carried forward and recovered by the next production
  // day. The saved day's share = (day − prev) × daily, where prev is the
  // previous production day (0 at month start). Already-saved days keep their
  // stored share, so history never changes when settings are modified later.
  const [y, m] = date.slice(0, 7).split("-").map(Number)
  const monthStart = new Date(Date.UTC(y, m - 1, 1))
  const monthEnd = new Date(Date.UTC(y, m, 1))
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const day = utcDate.getUTCDate()

  let emiShare = 0
  let rentShare = 0
  let fixedCostsShare = 0
  if (parsed.units > 0) {
    const [monthSheets, emi, rent, rates, fixedCosts] = await Promise.all([
      prisma.productionCostSheet.findMany({
        where: { date: { gte: monthStart, lt: monthEnd } },
        orderBy: { date: "asc" },
      }),
      getEmiForMonth(date.slice(0, 7)),
      getLandRentForPeriod(monthStart, new Date(monthEnd.getTime() - 1)),
      getRateMap(),
      prisma.fixedCost.findMany({ where: { active: true } }),
    ])

    const otherSheets = monthSheets.filter((s) => toDateKey(s.date) !== date && s.units > 0)
    const earlier = otherSheets.filter((s) => s.date.getUTCDate() < day)
    const prev = earlier.length > 0 ? Math.max(...earlier.map((s) => s.date.getUTCDate())) : 0
    const recoveredDays = day - prev

    const emiMonthly = emi.amount
    const rentMonthly = rent.paid || rent.expected || rates.landRentMonthly || 0
    const fixedCostsMonthly = fixedCosts.reduce((s, f) => s + f.monthlyAmount, 0)

    emiShare =
      emiMonthly > 0
        ? Math.round((recoveredDays * (emiMonthly / daysInMonth)) * 100) / 100
        : 0
    rentShare =
      rentMonthly > 0
        ? Math.round((recoveredDays * (rentMonthly / daysInMonth)) * 100) / 100
        : 0
    fixedCostsShare =
      fixedCostsMonthly > 0
        ? Math.round((recoveredDays * (fixedCostsMonthly / daysInMonth)) * 100) / 100
        : 0
  }

  const sheet = await prisma.productionCostSheet.upsert({
    where: { date: utcDate },
    update: { ...fields, emiShare, rentShare, fixedCostsShare },
    create: { date: utcDate, ...fields, emiShare, rentShare, fixedCostsShare },
  })

  await logActivity(
    session.user.id,
    `Production cost sheet saved: ${date} — ${parsed.units} units, ₹${parsed.labourCost} labour`,
    "production"
  )
  revalidatePath("/production")
  return sheet
}

export async function getProductionCostSheet(date: string) {
  return prisma.productionCostSheet.findUnique({ where: { date: toUtcMidnight(date) } })
}

// Total bricks produced on a date (from stock production records) — used to
// prefill the daily cost-sheet unit count
export async function getProductionForDate(date: string) {
  const start = toUtcMidnight(date)
  const end = new Date(start.getTime() + 86400000)
  const agg = await prisma.production.aggregate({
    where: { date: { gte: start, lt: end } },
    _sum: { quantity: true },
  })
  return agg._sum.quantity || 0
}

export async function deleteProductionCostSheet(id: string) {
  const session = await requireManager()
  if (session.user.role !== "owner") throw new Error("Only the owner can delete cost sheets")

  const sheet = await prisma.productionCostSheet.delete({ where: { id } })
  await logActivity(session.user.id, `Production cost sheet deleted: ${toDateKey(sheet.date)}`, "production")
  revalidatePath("/production")
  return sheet
}

export async function saveDefaultRates(data: {
  cementRate: number
  hardenerRate: number
  flyAshRate: number
  stoneDustRate: number
  electricityRate: number
}) {
  const session = await requireManager()
  const entries = [
    ["cementRatePerBag", data.cementRate],
    ["hardenerRatePerKg", data.hardenerRate],
    ["flyAshRatePerTonne", data.flyAshRate],
    ["stoneDustRatePerTonne", data.stoneDustRate],
    ["electricityRatePerUnit", data.electricityRate],
  ] as const

  for (const [key, value] of entries) {
    await prisma.companySetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    })
  }

  await logActivity(session.user.id, "Production material rates updated", "setting")
  revalidatePath("/production")
}

export async function saveMonthlyFixedCosts(data: { emiMonthly: number; landRentMonthly: number }) {
  const session = await requireManager()
  const entries = [
    ["emiMonthly", data.emiMonthly],
    ["landRentMonthly", data.landRentMonthly],
  ] as const

  for (const [key, value] of entries) {
    await prisma.companySetting.upsert({
      where: { key },
      create: { key, value: String(value) },
      update: { value: String(value) },
    })
  }

  await logActivity(
    session.user.id,
    `Monthly fixed costs updated: EMI ₹${data.emiMonthly}, land rent ₹${data.landRentMonthly}`,
    "setting"
  )
  revalidatePath("/production")
}

export async function listFixedCosts() {
  return prisma.fixedCost.findMany({ orderBy: { createdAt: "asc" } })
}

export async function saveFixedCosts(items: { id?: string; name: string; monthlyAmount: number }[]) {
  const session = await requireManager()
  const clean = items
    .map((i) => ({
      id: i.id?.trim() || undefined,
      name: (i.name || "").trim(),
      monthlyAmount: parseFloat(String(i.monthlyAmount)) || 0,
    }))
    .filter((i) => i.name.length > 0)

  const existing = await prisma.fixedCost.findMany()
  const keepIds = new Set(clean.filter((i) => i.id).map((i) => i.id))

  for (const item of clean) {
    if (item.id) {
      await prisma.fixedCost.update({
        where: { id: item.id },
        data: { name: item.name, monthlyAmount: item.monthlyAmount },
      })
    } else {
      await prisma.fixedCost.create({ data: { name: item.name, monthlyAmount: item.monthlyAmount } })
    }
  }
  for (const e of existing) {
    if (!keepIds.has(e.id)) await prisma.fixedCost.delete({ where: { id: e.id } })
  }

  await logActivity(
    session.user.id,
    `Extra fixed costs updated: ${clean.map((i) => `${i.name} ₹${i.monthlyAmount}`).join(", ") || "none"}`,
    "setting"
  )
  revalidatePath("/production")
}

// ─── Labour rate per brick ─────────────────────────────
export async function getLabourRatePerBrick() {
  const setting = await prisma.companySetting.findUnique({ where: { key: "labourRatePerBrick" } })
  return parseFloat(setting?.value || "0") || 0
}

export async function saveLabourRatePerBrick(rate: number) {
  await requireManager()
  await prisma.companySetting.upsert({
    where: { key: "labourRatePerBrick" },
    create: { key: "labourRatePerBrick", value: String(rate) },
    update: { value: String(rate) },
  })
  revalidatePath("/production")
}

// ─── Month report ──────────────────────────────────────
export async function getCostSheetMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number)
  const start = new Date(Date.UTC(year, month - 1, 1))
  const end = new Date(Date.UTC(year, month, 1))
  const lastDay = toDateKey(new Date(end.getTime() - 86400000))
  const firstDay = toDateKey(start)

  const [sheets, rates, shutdowns, emi, rent, fixedCosts] = await Promise.all([
    prisma.productionCostSheet.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: { date: "asc" },
    }),
    getRateMap(),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lt: end } } }),
    getEmiForMonth(monthKey),
    getLandRentForPeriod(start, new Date(end.getTime() - 1)),
    prisma.fixedCost.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  ])

  const landRentMonthly = rent.paid || rent.expected || rates.landRentMonthly || 0
  const rentSource = rent.paid > 0 ? "PAID" : rent.expected > 0 ? "EXPECTED" : rates.landRentMonthly ? "SETTING" : "NONE"
  const fixedCostsMonthly = fixedCosts.reduce((s, f) => s + f.monthlyAmount, 0)
  const defaultTransportFee = rates.transportFee_TRACTOR || 0
  const shutdownKeys = new Set(shutdowns.map((s) => toDateKey(s.date)))
  const workingDayCount = getWorkingDays(firstDay, lastDay, shutdownKeys).length

  // Fixed-cost allocation: each production day keeps the EMI/rent share stored
  // on its record at save time, so history is immutable. For a completed
  // month the final production day absorbs the leftover balance, so the month
  // totals exactly the monthly amount. A live month shows the pending balance.
  const daysInMonth = eachDayBetween(firstDay, lastDay).length
  const monthlyEmi = emi.amount
  const finalize = monthKey < toDateKey(new Date()).slice(0, 7)
  const opSheets = sheets.filter((s) => s.units > 0)
  const lastOpDate = finalize && opSheets.length > 0 ? opSheets[opSheets.length - 1].date.getUTCDate() : -1
  const emiStoredTotal = opSheets.reduce((sum, s) => sum + s.emiShare, 0)
  const rentStoredTotal = opSheets.reduce((sum, s) => sum + s.rentShare, 0)
  const fixedStoredTotal = opSheets.reduce((sum, s) => sum + s.fixedCostsShare, 0)
  const emiResidual = finalize ? Math.max(monthlyEmi - emiStoredTotal, 0) : 0
  const rentResidual = finalize ? Math.max(landRentMonthly - rentStoredTotal, 0) : 0
  const fixedResidual = finalize ? Math.max(fixedCostsMonthly - fixedStoredTotal, 0) : 0

  const rows = sheets.map((s) => {
    const cementCost = s.cementBags * s.cementRate
    const hardenerCost = s.hardenerKg * s.hardenerRate
    const flyAshCost = s.flyAshTonnes * s.flyAshRate
    const stoneDustCost = s.stoneDustTonnes * s.stoneDustRate
    const electricityCost = s.electricityUnits * s.electricityRate
    const materialCost = cementCost + hardenerCost + flyAshCost + stoneDustCost
    const transportFee = s.transportFee > 0 ? s.transportFee : defaultTransportFee
    const transportTrips = Math.ceil(s.units / 1500)
    const transportCost = transportTrips * transportFee
    const day = s.date.getUTCDate()
    const isLastOp = day === lastOpDate
    const rentShare = Math.round((s.rentShare + (isLastOp ? rentResidual : 0)) * 100) / 100
    const emiShare = Math.round((s.emiShare + (isLastOp ? emiResidual : 0)) * 100) / 100
    const fixedCostsShare = Math.round((s.fixedCostsShare + (isLastOp ? fixedResidual : 0)) * 100) / 100
    const dailyTotal =
      materialCost + electricityCost + s.labourCost + s.otherMaterialCost + transportCost + rentShare + emiShare + fixedCostsShare
    return {
      id: s.id,
      date: toDateKey(s.date),
      units: s.units,
      mix: {
        mode: s.mixMode,
        stoneDhama: s.mixStoneDhama,
        flyAshDhama: s.mixFlyAshDhama,
        cementKg: s.mixCementKg,
        bricksPerCycle: s.mixBricksPerCycle,
        cycles:
          s.mixMode !== "RECORDED" && s.mixBricksPerCycle > 0 ? Math.ceil(s.units / s.mixBricksPerCycle) : 0,
      },
      cement: { bags: s.cementBags, rate: s.cementRate, cost: Math.round(cementCost * 100) / 100 },
      hardener: { kg: s.hardenerKg, rate: s.hardenerRate, cost: Math.round(hardenerCost * 100) / 100 },
      flyAsh: { tonnes: s.flyAshTonnes, rate: s.flyAshRate, cost: Math.round(flyAshCost * 100) / 100 },
      stoneDust: { tonnes: s.stoneDustTonnes, rate: s.stoneDustRate, cost: Math.round(stoneDustCost * 100) / 100 },
      electricity: { units: s.electricityUnits, rate: s.electricityRate, cost: Math.round(electricityCost * 100) / 100 },
      materialCost: Math.round(materialCost * 100) / 100,
      labourCost: s.labourCost,
      otherMaterialCost: s.otherMaterialCost,
      transportTrips,
      transportFee: transportFee,
      transportCost: Math.round(transportCost * 100) / 100,
      rentShare: Math.round(rentShare * 100) / 100,
      emiShare: Math.round(emiShare * 100) / 100,
      fixedCostsShare: Math.round(fixedCostsShare * 100) / 100,
      dailyTotal: Math.round(dailyTotal * 100) / 100,
      costPerUnit: s.units > 0 ? Math.round((dailyTotal / s.units) * 100) / 100 : 0,
      labourPerUnit: s.units > 0 ? Math.round((s.labourCost / s.units) * 100) / 100 : 0,
      cementPerUnit: s.units > 0 ? Math.round((cementCost / s.units) * 100) / 100 : 0,
      hardenerPerUnit: s.units > 0 ? Math.round((hardenerCost / s.units) * 100) / 100 : 0,
      flyAshPerUnit: s.units > 0 ? Math.round((flyAshCost / s.units) * 100) / 100 : 0,
      stoneDustPerUnit: s.units > 0 ? Math.round((stoneDustCost / s.units) * 100) / 100 : 0,
      electricityPerUnit: s.units > 0 ? Math.round((electricityCost / s.units) * 100) / 100 : 0,
      transportPerUnit: s.units > 0 ? Math.round((transportCost / s.units) * 100) / 100 : 0,
    }
  })

  const totals = rows.reduce(
    (t, r) => ({
      units: t.units + r.units,
      materialCost: t.materialCost + r.materialCost,
      cementCost: t.cementCost + r.cement.cost,
      hardenerCost: t.hardenerCost + r.hardener.cost,
      flyAshCost: t.flyAshCost + r.flyAsh.cost,
      stoneDustCost: t.stoneDustCost + r.stoneDust.cost,
      electricityCost: t.electricityCost + r.electricity.cost,
      labourCost: t.labourCost + r.labourCost,
      otherMaterialCost: t.otherMaterialCost + r.otherMaterialCost,
      transportCost: t.transportCost + r.transportCost,
      transportTrips: t.transportTrips + r.transportTrips,
      rentShare: t.rentShare + r.rentShare,
      emiShare: t.emiShare + r.emiShare,
      fixedCostsShare: t.fixedCostsShare + r.fixedCostsShare,
      dailyTotal: t.dailyTotal + r.dailyTotal,
    }),
    {
      units: 0, materialCost: 0, cementCost: 0, hardenerCost: 0, flyAshCost: 0, stoneDustCost: 0,
      electricityCost: 0, labourCost: 0, otherMaterialCost: 0, transportCost: 0, transportTrips: 0,
      rentShare: 0, emiShare: 0, fixedCostsShare: 0, dailyTotal: 0,
    }
  )

  const pu = (n: number) => (totals.units > 0 ? Math.round((n / totals.units) * 100) / 100 : 0)

  return {
    rows,
    totals: {
      ...totals,
      costPerUnit: pu(totals.dailyTotal),
      labourPerUnit: pu(totals.labourCost),
      cementPerUnit: pu(totals.cementCost),
      hardenerPerUnit: pu(totals.hardenerCost),
      flyAshPerUnit: pu(totals.flyAshCost),
      stoneDustPerUnit: pu(totals.stoneDustCost),
      electricityPerUnit: pu(totals.electricityCost),
      transportPerUnit: pu(totals.transportCost),
    },
    landRentMonthly,
    rent: {
      amount: landRentMonthly,
      source: rentSource,
      pending: finalize ? 0 : Math.max(landRentMonthly - rentStoredTotal, 0),
    },
    workingDayCount,
    shutdownCount: shutdowns.length,
    emi: {
      amount: emi.amount,
      source: emi.source,
      pending: finalize ? 0 : Math.max(monthlyEmi - emiStoredTotal, 0),
    },
    fixedCosts: {
      items: fixedCosts.map((f) => ({ id: f.id, name: f.name, monthlyAmount: f.monthlyAmount })),
      amount: fixedCostsMonthly,
      pending: finalize ? 0 : Math.max(fixedCostsMonthly - fixedStoredTotal, 0),
    },
    days: daysInMonth,
  }
}

// ─── Detailed range report ─────────────────────────────
export async function getCostSheetRange(startKey: string, endKey: string) {
  const start = toUtcMidnight(startKey)
  const end = toUtcMidnight(endKey)
  const endInclusive = new Date(endKey + "T23:59:59.999Z")

  const [sheets, rates, shutdowns, rent, fixedCosts] = await Promise.all([
    prisma.productionCostSheet.findMany({
      where: { date: { gte: start, lte: endInclusive } },
      orderBy: { date: "asc" },
    }),
    getRateMap(),
    prisma.shutdownDay.findMany({ where: { date: { gte: start, lte: endInclusive } } }),
    getLandRentForPeriod(start, endInclusive),
    prisma.fixedCost.findMany({ where: { active: true }, orderBy: { createdAt: "asc" } }),
  ])

  const [product] = await Promise.all([
    prisma.product.findFirst({
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
  ])

  const [paid, scheduled] = await Promise.all([
    prisma.loanRepayment.findMany({
      where: { paidDate: { gte: start, lte: endInclusive }, status: "PAID" },
    }),
    prisma.loanRepayment.findMany({
      where: { dueDate: { gte: start, lte: endInclusive }, status: "PENDING" },
    }),
  ])
  const emiPaid = Math.round(paid.reduce((s, r) => s + r.amount, 0) * 100) / 100
  const emiExpected = Math.round(scheduled.reduce((s, r) => s + r.amount, 0) * 100) / 100
  const emiAmount = emiPaid || emiExpected || rates.emiMonthly || 0
  const emi = { amount: emiAmount, source: emiPaid > 0 ? ("PAID" as const) : emiExpected > 0 ? ("EXPECTED" as const) : rates.emiMonthly ? ("SETTING" as const) : ("NONE" as const) }

  const landRentMonthly = rent.paid || rent.expected || rates.landRentMonthly || 0
  const rentSource = rent.paid > 0 ? "PAID" : rent.expected > 0 ? "EXPECTED" : rates.landRentMonthly ? "SETTING" : "NONE"
  const fixedCostsMonthly = fixedCosts.reduce((s, f) => s + f.monthlyAmount, 0)
  const defaultTransportFee = rates.transportFee_TRACTOR || 0
  const shutdownKeys = new Set(shutdowns.map((s) => toDateKey(s.date)))
  const workingDayCount = getWorkingDays(startKey, endKey, shutdownKeys).length

  // Fixed-cost allocation, per month: each production day keeps the share
  // stored on its record at save time; for completed months the month's final
  // production day absorbs the leftover so the month totals exactly.
  const currentMonthKey = toDateKey(new Date()).slice(0, 7)
  const monthKeys = [...new Set(sheets.map((s) => toDateKey(s.date).slice(0, 7)))]
  const displayShares = new Map<string, { emi: number; rent: number; fixed: number }>()
  for (const mk of monthKeys) {
    const monthSheets = sheets.filter((s) => toDateKey(s.date).startsWith(mk))
    const opSheets = monthSheets.filter((s) => s.units > 0)
    const lastOp = opSheets.length > 0 ? opSheets[opSheets.length - 1] : null
    const finalize = mk < currentMonthKey
    const emiResidual = finalize ? Math.max(emiAmount - opSheets.reduce((s, x) => s + x.emiShare, 0), 0) : 0
    const rentResidual = finalize ? Math.max(landRentMonthly - opSheets.reduce((s, x) => s + x.rentShare, 0), 0) : 0
    const fixedResidual = finalize ? Math.max(fixedCostsMonthly - opSheets.reduce((s, x) => s + x.fixedCostsShare, 0), 0) : 0
    for (const s of monthSheets) {
      const isLast = lastOp !== null && s.id === lastOp.id
      displayShares.set(toDateKey(s.date), {
        emi: Math.round((s.emiShare + (isLast ? emiResidual : 0)) * 100) / 100,
        rent: Math.round((s.rentShare + (isLast ? rentResidual : 0)) * 100) / 100,
        fixed: Math.round((s.fixedCostsShare + (isLast ? fixedResidual : 0)) * 100) / 100,
      })
    }
  }

  const rows = sheets.map((s) => {
    const cementCost = s.cementBags * s.cementRate
    const hardenerCost = s.hardenerKg * s.hardenerRate
    const flyAshCost = s.flyAshTonnes * s.flyAshRate
    const stoneDustCost = s.stoneDustTonnes * s.stoneDustRate
    const electricityCost = s.electricityUnits * s.electricityRate
    const materialCost = cementCost + hardenerCost + flyAshCost + stoneDustCost
    const transportFee = s.transportFee > 0 ? s.transportFee : defaultTransportFee
    const transportTrips = Math.ceil(s.units / 1500)
    const transportCost = transportTrips * transportFee
    const share = displayShares.get(toDateKey(s.date)) ?? { emi: 0, rent: 0, fixed: 0 }
    const rentShare = share.rent
    const emiShare = share.emi
    const fixedCostsShare = share.fixed
    const dailyTotal =
      materialCost + electricityCost + s.labourCost + s.otherMaterialCost + transportCost + rentShare + emiShare + fixedCostsShare
    const pu = (n: number) => (s.units > 0 ? Math.round((n / s.units) * 100) / 100 : 0)
    return {
      id: s.id,
      date: toDateKey(s.date),
      units: s.units,
      mix: {
        mode: s.mixMode,
        stoneDhama: s.mixStoneDhama,
        flyAshDhama: s.mixFlyAshDhama,
        cementKg: s.mixCementKg,
        bricksPerCycle: s.mixBricksPerCycle,
        cycles:
          s.mixMode !== "RECORDED" && s.mixBricksPerCycle > 0 ? Math.ceil(s.units / s.mixBricksPerCycle) : 0,
      },
      cement: { qty: s.cementBags, rate: s.cementRate, cost: Math.round(cementCost * 100) / 100, perUnit: pu(cementCost) },
      hardener: { qty: s.hardenerKg, rate: s.hardenerRate, cost: Math.round(hardenerCost * 100) / 100, perUnit: pu(hardenerCost) },
      flyAsh: { qty: s.flyAshTonnes, rate: s.flyAshRate, cost: Math.round(flyAshCost * 100) / 100, perUnit: pu(flyAshCost) },
      stoneDust: { qty: s.stoneDustTonnes, rate: s.stoneDustRate, cost: Math.round(stoneDustCost * 100) / 100, perUnit: pu(stoneDustCost) },
      electricity: { qty: s.electricityUnits, rate: s.electricityRate, cost: Math.round(electricityCost * 100) / 100, perUnit: pu(electricityCost) },
      materialCost: Math.round(materialCost * 100) / 100,
      labourCost: s.labourCost,
      labourPerUnit: pu(s.labourCost),
      otherMaterialCost: s.otherMaterialCost,
      transportTrips,
      transportFee: transportFee,
      transportCost: Math.round(transportCost * 100) / 100,
      transportPerUnit: pu(transportCost),
      rentShare: Math.round(rentShare * 100) / 100,
      emiShare: Math.round(emiShare * 100) / 100,
      fixedCostsShare: Math.round(fixedCostsShare * 100) / 100,
      dailyTotal: Math.round(dailyTotal * 100) / 100,
      costPerUnit: pu(dailyTotal),
    }
  })

  const totals = rows.reduce(
    (t, r) => ({
      units: t.units + r.units,
      cementQty: t.cementQty + r.cement.qty,
      hardenerQty: t.hardenerQty + r.hardener.qty,
      flyAshQty: t.flyAshQty + r.flyAsh.qty,
      stoneDustQty: t.stoneDustQty + r.stoneDust.qty,
      electricityQty: t.electricityQty + r.electricity.qty,
      cementCost: t.cementCost + r.cement.cost,
      hardenerCost: t.hardenerCost + r.hardener.cost,
      flyAshCost: t.flyAshCost + r.flyAsh.cost,
      stoneDustCost: t.stoneDustCost + r.stoneDust.cost,
      electricityCost: t.electricityCost + r.electricity.cost,
      materialCost: t.materialCost + r.materialCost,
      labourCost: t.labourCost + r.labourCost,
      otherMaterialCost: t.otherMaterialCost + r.otherMaterialCost,
      transportCost: t.transportCost + r.transportCost,
      transportTrips: t.transportTrips + r.transportTrips,
      rentShare: t.rentShare + r.rentShare,
      emiShare: t.emiShare + r.emiShare,
      fixedCostsShare: t.fixedCostsShare + r.fixedCostsShare,
      dailyTotal: t.dailyTotal + r.dailyTotal,
    }),
    {
      units: 0, cementQty: 0, hardenerQty: 0, flyAshQty: 0, stoneDustQty: 0, electricityQty: 0,
      cementCost: 0, hardenerCost: 0, flyAshCost: 0, stoneDustCost: 0, electricityCost: 0,
      materialCost: 0, labourCost: 0, otherMaterialCost: 0, transportCost: 0, transportTrips: 0,
      rentShare: 0, emiShare: 0, fixedCostsShare: 0, dailyTotal: 0,
    }
  )

  const tp = (n: number) => (totals.units > 0 ? Math.round((n / totals.units) * 100) / 100 : 0)

  return {
    rows,
    totals: {
      ...totals,
      costPerUnit: tp(totals.dailyTotal),
      labourPerUnit: tp(totals.labourCost),
      cementPerUnit: tp(totals.cementCost),
      hardenerPerUnit: tp(totals.hardenerCost),
      flyAshPerUnit: tp(totals.flyAshCost),
      stoneDustPerUnit: tp(totals.stoneDustCost),
      electricityPerUnit: tp(totals.electricityCost),
      transportPerUnit: tp(totals.transportCost),
    },
    daysInRange: eachDayBetween(startKey, endKey).length,
    workingDayCount,
    shutdownCount: shutdowns.length,
    landRentMonthly,
    rent: {
      amount: landRentMonthly,
      source: rentSource,
    },
    emi,
    fixedCosts: {
      items: fixedCosts.map((f) => ({ id: f.id, name: f.name, monthlyAmount: f.monthlyAmount })),
      amount: fixedCostsMonthly,
    },
    transport: {
      feePerTrip: defaultTransportFee,
      trips: totals.transportTrips,
      cost: Math.round(totals.transportCost * 100) / 100,
      perUnit: tp(totals.transportCost),
      capacity: 1500,
    },
    sellingPrice: product?.price || 0,
    productName: product?.name || "Bricks",
  }
}

export async function getForecastData() {
  const now = new Date()
  const monthKeyOf = (d: Date) =>
    d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0")

  const keys: string[] = []
  for (let i = 0; i < 6; i++) {
    keys.push(monthKeyOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))))
  }

  const [months, rates, product, rent, emi] = await Promise.all([
    Promise.all(keys.map((k) => getCostSheetMonth(k))),
    getRateMap(),
    prisma.product.findFirst({
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
    getLandRentForPeriod(
      toUtcMidnight(keys[0] + "-01"),
      new Date(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).getTime() - 1)
    ),
    getEmiForMonth(keys[0]),
  ])

  const history = months.map((m, i) => ({
    monthKey: keys[i],
    units: m.totals.units,
    workingDayCount: m.workingDayCount,
    variablePerUnit:
      m.totals.units > 0
        ? Math.round(
            ((m.totals.materialCost + m.totals.electricityCost + m.totals.labourCost + m.totals.otherMaterialCost) /
              m.totals.units) *
              100
          ) / 100
        : 0,
    transportPerUnit: m.totals.transportPerUnit,
    transportCost: m.totals.transportCost,
    fixedMonthly: Math.round((m.totals.rentShare + m.totals.emiShare + m.totals.fixedCostsShare) * 100) / 100,
    costPerUnit: m.totals.costPerUnit,
  }))

  const past = history.slice(1, 4)
  const totalUnits = past.reduce((s, m) => s + m.units, 0)
  const totalWorkingDays = past.reduce((s, m) => s + m.workingDayCount, 0)
  const weightedVariable =
    totalUnits > 0
      ? Math.round(
          (past.reduce((s, m) => s + m.variablePerUnit * m.units, 0) / totalUnits) * 100
        ) / 100
      : 0

  const currentStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const daysElapsed = Math.min(
    Math.floor((today - currentStart) / 86400000) + 1,
    months[0].days
  )

  const stockOnHand = await prisma.product.aggregate({ _sum: { currentStock: true } })

  const recentSheets = await prisma.productionCostSheet.findMany({
    orderBy: { date: "desc" },
    take: 90,
  })
  const daily = recentSheets.reverse().map((s) => {
    const varCost =
      s.cementBags * s.cementRate +
      s.hardenerKg * s.hardenerRate +
      s.flyAshTonnes * s.flyAshRate +
      s.stoneDustTonnes * s.stoneDustRate +
      s.electricityUnits * s.electricityRate +
      s.labourCost +
      s.otherMaterialCost
    return {
      date: toDateKey(s.date),
      units: s.units,
      varCost: Math.round(varCost * 100) / 100,
      variablePerUnit: s.units > 0 ? Math.round((varCost / s.units) * 100) / 100 : 0,
    }
  })

  const presets = await getMixPresets()
  const recipeCost = (recipe: MixRecipe) => {
    const mix = computeMixMaterials("PRESET_1", recipe.bricksPerCycle, recipe, presets.kgPerDhama)
    if (!mix) return null
    const cost =
      mix.stoneTonnes * (rates.stoneDustRatePerTonne || 0) +
      mix.flyAshTonnes * (rates.flyAshRatePerTonne || 0) +
      mix.cementBags * (rates.cementRatePerBag || 0)
    return {
      ...recipe,
      materialCost: Math.round(cost * 100) / 100,
      perBrick: Math.round((cost / recipe.bricksPerCycle) * 100) / 100,
    }
  }

  return {
    history,
    daily,
    recipe: {
      kgPerDhama: presets.kgPerDhama,
      preset1: recipeCost(presets.preset1),
      preset2: recipeCost(presets.preset2),
    },
    basis: {
      variablePerUnit: weightedVariable,
      avgDaily: totalWorkingDays > 0 ? Math.round((totalUnits / totalWorkingDays) * 100) / 100 : 0,
      workingDays: totalWorkingDays > 0 ? Math.round(totalWorkingDays / past.length) : 0,
      fixedMonthly: Math.round((past.reduce((s, m) => s + m.fixedMonthly, 0) / Math.max(past.length, 1)) * 100) / 100,
    },
    currentMonth: {
      monthKey: keys[0],
      units: months[0].totals.units,
      workingDayCount: months[0].workingDayCount,
      daysElapsed,
    },
    defaults: {
      sellingPrice: product?.price || 0,
      productName: product?.name || "Bricks",
      transportFee: rates.transportFee_TRACTOR || 0,
      rentMonthly: rent.paid || rent.expected || rates.landRentMonthly || 0,
      emiMonthly: emi.amount,
      stockOnHand: stockOnHand._sum.currentStock || 0,
    },
  }
}
