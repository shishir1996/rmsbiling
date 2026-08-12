"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { assertCan } from "@/lib/permissions"
import { eachDayBetween, toDateKey } from "@/lib/payroll-utils"
import {
  DEFAULT_HOLIDAYS,
  DEFAULT_SEASONALITY,
  DEMAND_FACTORS,
  buildDayFactors,
  holidayName,
  type DayFactor,
  type DemandLevel,
  type Holiday,
} from "@/lib/prediction-factors"
import { computeRunDecision } from "@/lib/run-decision"
import { SHIFT_CONFIGS, type ShiftType } from "@/lib/shift-config"

export type WeatherDay = {
  date: string
  weathercode: number | null
  rainMm: number | null
  tempMax: number | null
  tempMin: number | null
  lossHours: number
  heavyRain: boolean
  thunderstorm: boolean
  rainProbMax: number | null
  windKmhMax: number | null
  slots: { hour: number; mm: number | null; storm: boolean; isBreak: boolean }[]
}

export type PredictionFactors = {
  offline: boolean
  weather: WeatherDay[]
  holidays: Holiday[]
  seasonality: { months: number[]; learned: boolean }
  demand: { level: DemandLevel; manual: number; factor: number; autoIndex: number | null; invoices: number }
  dayFactors: DayFactor[]
  recentAvgDaily: number
  today: { date: string; factor: number; reasons: string[]; holiday: string | null; expected: number }
  tomorrow: { date: string; factor: number; rainMm: number | null; holiday: string | null }
  windowEnd: string
}

async function requireManager() {
  return assertCan("costsheet.write")
}

async function upsertSetting(key: string, value: string) {
  await prisma.companySetting.upsert({
    where: { key },
    update: {},
    create: { key, value },
  })
}

// ── Weather (Open-Meteo, no API key) ──────────────────────────────
const WEATHER_TTL = 3 * 60 * 60 * 1000 // 3h cache
let weatherCache: { key: string; fetchedAt: number; data: WeatherDay[] | null } | null = null

function lossForDay(
  hourlyTime: string[],
  hourlyPrecip: number[],
  hourlyCode: number[],
  start: number,
  lightMm: number,
  heavyMm: number,
  shiftType: ShiftType = "DAY"
) {
  const config = SHIFT_CONFIGS[shiftType]
  let loss = 0
  let heavyRain = false
  let thunderstorm = false
  const slots: WeatherDay["slots"] = []
  // Insert break at its natural position in the slot sequence (don't sort numerically)
  const all = [...config.slots]
  const breakIdx = all.findIndex((s) => s > config.breakHour)
  if (breakIdx === -1) all.push(config.breakHour)
  else all.splice(breakIdx, 0, config.breakHour)
  for (const h of all) {
    // Night shift: hours 0–5 are on the next calendar day
    const dayOffset = shiftType === "NIGHT" && h < 6 ? 24 : 0
    const idx = start + h + dayOffset
    const mm = hourlyPrecip[idx] ?? null
    const code = hourlyCode[idx] ?? null
    if (h === config.breakHour) {
      slots.push({ hour: h, mm, storm: false, isBreak: true })
      continue
    }
    const storm = code != null && code >= 95
    if (storm) thunderstorm = true
    if (mm != null && mm >= heavyMm) {
      loss += 1
      heavyRain = true
    } else if (mm != null && mm >= lightMm) {
      loss += 0.5
    }
    slots.push({ hour: h, mm, storm, isBreak: false })
  }
  return { lossHours: Math.round(loss * 10) / 10, heavyRain, thunderstorm, slots }
}

async function fetchWeather(lat: number, lon: number, lightMm: number, heavyMm: number, shiftType: ShiftType = "DAY"): Promise<WeatherDay[] | null> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}:${lightMm}:${heavyMm}:${shiftType}`
  if (weatherCache && weatherCache.key === key && Date.now() - weatherCache.fetchedAt < WEATHER_TTL)
    return weatherCache.data
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=weathercode,precipitation_sum,temperature_2m_max,temperature_2m_min,precipitation_probability_max,windspeed_10m_max` +
      `&hourly=precipitation,weathercode` +
      `&timezone=Asia%2FKolkata&forecast_days=16`
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" })
    if (!res.ok) return null
    const j = await res.json()
    const daily = j.daily
    const hourly = j.hourly
    if (!daily || !Array.isArray(daily.time)) return null
    const hTime: string[] = hourly?.time ?? []
    const hPrecip: number[] = hourly?.precipitation ?? []
    const hCode: number[] = hourly?.weathercode ?? []
    const days: WeatherDay[] = daily.time.map((date: string, i: number) => {
      const { lossHours, heavyRain, thunderstorm, slots } =
        hTime.length > 0
          ? lossForDay(hTime, hPrecip, hCode, i * 24, lightMm, heavyMm, shiftType)
          : { lossHours: 0, heavyRain: false, thunderstorm: false, slots: [] }
      return {
        date,
        weathercode: daily.weathercode?.[i] ?? null,
        rainMm: daily.precipitation_sum?.[i] ?? null,
        tempMax: daily.temperature_2m_max?.[i] ?? null,
        tempMin: daily.temperature_2m_min?.[i] ?? null,
        lossHours,
        heavyRain,
        thunderstorm,
        rainProbMax: daily.precipitation_probability_max?.[i] ?? null,
        windKmhMax: daily.windspeed_10m_max?.[i] ?? null,
        slots,
      }
    })
    weatherCache = { key, fetchedAt: Date.now(), data: days }
    return days
  } catch {
    return null
  }
}

// ── Seasonality: blend defaults with learned history ──────────────
async function buildSeasonalityCurve(): Promise<{ months: number[]; learned: boolean }> {
  const settings = await prisma.companySetting.findMany({ where: { key: "seasonalityFactors" } })
  if (settings.length === 0) await upsertSetting("seasonalityFactors", JSON.stringify(DEFAULT_SEASONALITY))

  let curve = DEFAULT_SEASONALITY
  try {
    const v = settings[0]?.value
    if (v) {
      const a = JSON.parse(v)
      if (Array.isArray(a) && a.length === 12 && a.every((n: unknown) => typeof n === "number" && n > 0)) {
        curve = a.map(Number)
      }
    }
  } catch {}

  const sheets = await prisma.productionCostSheet.findMany({
    where: { units: { gt: 0 } },
    select: { date: true, units: true },
  })
  if (sheets.length < 12) return { months: curve, learned: false }

  const overallAvg = sheets.reduce((s, r) => s + r.units, 0) / sheets.length
  if (overallAvg <= 0) return { months: curve, learned: false }

  const byMonth: Record<number, { sum: number; count: number }> = {}
  for (const s of sheets) {
    const m = new Date(toDateKey(s.date) + "T00:00:00.000Z").getUTCMonth()
    byMonth[m] = byMonth[m] ?? { sum: 0, count: 0 }
    byMonth[m].sum += s.units
    byMonth[m].count += 1
  }

  let anyLearned = false
  const blended = curve.map((def, m) => {
    const obs = byMonth[m]
    if (!obs || obs.count < 2) return def
    const learned = Math.min(Math.max((obs.sum / obs.count) / overallAvg, 0.6), 1.3)
    anyLearned = true
    return Math.round((0.5 * learned + 0.5 * def) * 100) / 100
  })
  return { months: blended, learned: anyLearned }
}

export async function getPredictionFactors(shiftType: ShiftType = "DAY"): Promise<PredictionFactors> {
  await requireManager()

  const settings = await prisma.companySetting.findMany({
    where: { key: { in: ["plantLatitude", "plantLongitude", "holidayCalendar", "demandFactor", "lightRainMm", "heavyRainMm"] } },
  })
  const get = (k: string) => settings.find((s) => s.key === k)?.value
  const lat = parseFloat(get("plantLatitude") || "23.70") || 23.70
  const lon = parseFloat(get("plantLongitude") || "86.35") || 86.35
  const lightRainMm = parseFloat(get("lightRainMm") || "1") || 1
  const heavyRainMm = parseFloat(get("heavyRainMm") || "2.5") || 2.5

  if (!get("plantLatitude")) await upsertSetting("plantLatitude", String(lat))
  if (!get("plantLongitude")) await upsertSetting("plantLongitude", String(lon))

  let holidays: Holiday[] = DEFAULT_HOLIDAYS
  try {
    const v = get("holidayCalendar")
    if (v) {
      const a = JSON.parse(v)
      if (Array.isArray(a) && a.every((h: unknown) => h && typeof h === "object" && "date" in h && "name" in h))
        holidays = a as Holiday[]
    }
  } catch {}
  if (!get("holidayCalendar")) await upsertSetting("holidayCalendar", JSON.stringify(DEFAULT_HOLIDAYS))

  const manualDemand = parseFloat(get("demandFactor") || "1") || 1
  if (!get("demandFactor")) await upsertSetting("demandFactor", String(manualDemand))
  if (!get("lightRainMm")) await upsertSetting("lightRainMm", String(lightRainMm))
  if (!get("heavyRainMm")) await upsertSetting("heavyRainMm", String(heavyRainMm))
  const level: DemandLevel = manualDemand <= 0.85 ? "LOW" : manualDemand >= 1.1 ? "HIGH" : "NORMAL"

  // auto-learned demand: bricks sold vs bricks made, last 90 days (needs ≥10 invoices)
  const since = new Date(Date.now() - 90 * 86400000)
  const [invoices, production] = await Promise.all([
    prisma.invoice.findMany({ where: { date: { gte: since } }, select: { quantity: true } }),
    prisma.production.findMany({ where: { date: { gte: since } }, select: { quantity: true } }),
  ])
  const sold = invoices.reduce((s, i) => s + i.quantity, 0)
  const made = production.reduce((s, i) => s + i.quantity, 0)
  const autoIndex =
    invoices.length >= 10 && made > 0
      ? Math.round(Math.min(Math.max(sold / made, 0.7), 1.3) * 100) / 100
      : null
  const demandFactor = Math.round(manualDemand * (autoIndex ?? 1) * 100) / 100

  const seasonality = await buildSeasonalityCurve()

  const [weatherDays, recentSheets] = await Promise.all([
    fetchWeather(lat, lon, lightRainMm, heavyRainMm, shiftType),
    prisma.productionCostSheet.findMany({
      where: { units: { gt: 0 } },
      orderBy: { date: "desc" },
      take: 30,
      select: { units: true },
    }),
  ])
  const recentAvgDaily = recentSheets.length
    ? Math.round(recentSheets.reduce((s, r) => s + r.units, 0) / recentSheets.length)
    : 0

  const todayKey = toDateKey(new Date())
  const now = new Date()
  const endOfNextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 0))
  const windowEnd = toDateKey(endOfNextMonth)

  const weatherMap: Record<string, WeatherDay> = {}
  for (const w of weatherDays ?? []) weatherMap[w.date] = w

  const dayFactors = buildDayFactors(eachDayBetween(todayKey, windowEnd), {
    seasonality: seasonality.months,
    holidays,
    weather: weatherMap,
    demandFactor,
  })

  const today = dayFactors.find((d) => d.date === todayKey)
  const tomorrowKey = toDateKey(new Date(now.getTime() + 86400000))
  const tomorrow = dayFactors.find((d) => d.date === tomorrowKey)

  return {
    offline: weatherDays === null,
    weather: weatherDays ?? [],
    holidays: holidays.filter((h) => h.date >= todayKey && h.date <= windowEnd),
    seasonality,
    demand: { level, manual: manualDemand, factor: demandFactor, autoIndex, invoices: invoices.length },
    dayFactors,
    recentAvgDaily,
    today: {
      date: todayKey,
      factor: today?.factor ?? 1,
      reasons: today?.reasons ?? [],
      holiday: holidayName(todayKey, holidays),
      expected: Math.round(recentAvgDaily * (today?.factor ?? 1)),
    },
    tomorrow: {
      date: tomorrowKey,
      factor: tomorrow?.factor ?? 1,
      rainMm: weatherMap[tomorrowKey]?.rainMm ?? null,
      holiday: holidayName(tomorrowKey, holidays),
    },
    windowEnd,
  }
}

export async function saveDemandFactor(level: DemandLevel) {
  await requireManager()
  await upsertSetting("demandFactor", String(DEMAND_FACTORS[level]))
  revalidatePath("/production")
  return { level, factor: DEMAND_FACTORS[level] }
}

export type RunDecisionResponse = Awaited<ReturnType<typeof getRunDecision>>

function dateKeyToUtc(dateKey: string) {
  return new Date(dateKey + "T00:00:00.000Z")
}

function tomorrowKey() {
  return toDateKey(new Date(Date.now() + 86400000))
}

export async function savePlantNote(date: string, text: string, riskFlag: "NONE" | "CAUTION" | "CLOSE") {
  await requireManager()
  const clean = text.trim()
  const dt = dateKeyToUtc(date)
  if (clean.length === 0) {
    await prisma.plantNote.deleteMany({ where: { date: dt } })
  } else {
    await prisma.plantNote.upsert({
      where: { date: dt },
      create: { date: dt, text: clean, riskFlag },
      update: { text: clean, riskFlag },
    })
  }
  revalidatePath("/production")
  return { saved: clean.length > 0 }
}

export async function getRunDecision(dateKey: string, shiftType: ShiftType = "DAY") {
  await requireManager()

  const factors = await getPredictionFactors(shiftType)
  const w = factors.weather.find((x) => x.date === dateKey)

  const settings = await prisma.companySetting.findMany({
    where: { key: { in: ["recoveryHour", "profitBand", "bearableBand", "stopBand", "emiMonthly", "landRentMonthly"] } },
  })
  const get = (k: string) => settings.find((s) => s.key === k)?.value
  const recoveryHour = (get("recoveryHour") ?? "true") !== "false"
  const bands = {
    profit: parseFloat(get("profitBand") || "60") || 60,
    bearable: parseFloat(get("bearableBand") || "50") || 50,
    stop: parseFloat(get("stopBand") || "45") || 45,
  }

  // demand trend: brick sales last 14d vs the 14d before
  const d14 = new Date(Date.now() - 14 * 86400000)
  const d28 = new Date(Date.now() - 28 * 86400000)
  const [recentInvoices, prevInvoices, product, sheets, note] = await Promise.all([
    prisma.invoice.findMany({ where: { date: { gte: d14 } }, select: { quantity: true } }),
    prisma.invoice.findMany({ where: { date: { gte: d28, lt: d14 } }, select: { quantity: true } }),
    prisma.product.findFirst({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] }),
    prisma.productionCostSheet.findMany({
      where: { units: { gt: 0 } },
      orderBy: { date: "desc" },
      take: 30,
    }),
    prisma.plantNote.findUnique({ where: { date: dateKeyToUtc(dateKey) } }),
  ])
  const transportFee =
    (await prisma.companySetting.findUnique({ where: { key: "transportFee_TRACTOR" } }))?.value || "800"

  // Fixed-cost share for this day — mirrors the cost sheet: monthly fixed
  // (EMI + rent + other) ÷ days in month × days since the last production day.
  const emiMonthly = parseFloat(get("emiMonthly") || "0") || 0
  const rentMonthly = parseFloat(get("landRentMonthly") || "0") || 0
  const fixedItems = await prisma.fixedCost.findMany({ where: { active: true }, select: { monthlyAmount: true } })
  const monthlyFixed = emiMonthly + rentMonthly + fixedItems.reduce((s, f) => s + f.monthlyAmount, 0)
  const dk = dateKeyToUtc(dateKey)
  const monthStart = new Date(Date.UTC(dk.getUTCFullYear(), dk.getUTCMonth(), 1))
  const daysInMonth = new Date(Date.UTC(dk.getUTCFullYear(), dk.getUTCMonth() + 1, 0)).getUTCDate()
  const prevSheet = await prisma.productionCostSheet.findFirst({
    where: { date: { gte: monthStart, lt: dk }, units: { gt: 0 } },
    orderBy: { date: "desc" },
    select: { date: true },
  })
  const recoveredDays = prevSheet ? dk.getUTCDate() - prevSheet.date.getUTCDate() : dk.getUTCDate()
  const fixedCostPerDay = Math.round((monthlyFixed / daysInMonth) * 100) / 100
  const fixedShare = Math.round(recoveredDays * fixedCostPerDay * 100) / 100

  const recentSold = recentInvoices.reduce((s, i) => s + i.quantity, 0)
  const prevSold = prevInvoices.reduce((s, i) => s + i.quantity, 0)
  const demandTrend =
    prevSold === 0 && recentSold === 0
      ? null
      : prevSold === 0
        ? "UP"
        : recentSold === 0
          ? "DOWN"
          : recentSold / prevSold >= 1.15
            ? "UP"
            : recentSold / prevSold <= 0.85
              ? "DOWN"
              : "FLAT"

  const sold30 = await prisma.invoice.aggregate({
    where: { date: { gte: new Date(Date.now() - 30 * 86400000) } },
    _sum: { quantity: true },
  })
  const stock = await prisma.product.aggregate({ _sum: { currentStock: true } })
  const avgDailySold = (sold30._sum.quantity || 0) / 30
  const stockDays =
    avgDailySold > 0 && (stock._sum.currentStock || 0) > 0
      ? Math.round(((stock._sum.currentStock || 0) / avgDailySold) * 10) / 10
      : null

  const varCostRows = sheets
    .filter((s) => s.units > 0)
    .map((s) => {
      const vc =
        s.cementBags * s.cementRate +
        s.hardenerKg * s.hardenerRate +
        s.flyAshTonnes * s.flyAshRate +
        s.stoneDustTonnes * s.stoneDustRate +
        s.electricityUnits * s.electricityRate +
        s.labourCost +
        s.otherMaterialCost
      return vc / s.units
    })
  const variablePerUnit =
    varCostRows.length > 0
      ? Math.round((varCostRows.reduce((a, b) => a + b, 0) / varCostRows.length) * 100) / 100
      : 0

  const seasonalityFactor = (() => {
    const month0 = new Date(dateKey + "T00:00:00.000Z").getUTCMonth()
    const v = factors.seasonality.months[month0]
    return Number.isFinite(v) && v > 0 ? v : 1
  })()

  const decision = computeRunDecision({
    date: dateKey,
    weather: {
      offline: factors.offline,
      lossHours: w?.lossHours ?? 0,
      heavyRain: w?.heavyRain ?? false,
      thunderstorm: w?.thunderstorm ?? false,
      rainProbMax: w?.rainProbMax ?? null,
      windKmhMax: w?.windKmhMax ?? null,
      tempMaxC: w?.tempMax ?? null,
    },
    holiday: holidayName(dateKey, factors.holidays),
    isSunday: new Date(dateKey + "T00:00:00.000Z").getUTCDay() === 0,
    seasonalityFactor,
    demandFactor: factors.demand.factor,
    demandLevel: factors.demand.level,
    demandTrend,
    stockDays,
    note: note ? { text: note.text, riskFlag: note.riskFlag as "NONE" | "CAUTION" | "CLOSE" } : null,
    recentAvgDaily: factors.recentAvgDaily,
    economics: {
      sellingPrice: product?.price || 0,
      variablePerUnit,
      transportFee: parseFloat(transportFee) || 0,
      fixedShare,
    },
    bands,
    recoveryHour,
    shiftHours: SHIFT_CONFIGS[shiftType].shiftHours,
  })

  return {
    ...decision,
    weather: {
      offline: factors.offline,
      lossHours: w?.lossHours ?? 0,
      heavyRain: w?.heavyRain ?? false,
      thunderstorm: w?.thunderstorm ?? false,
      rainProbMax: w?.rainProbMax ?? null,
      windKmhMax: w?.windKmhMax ?? null,
      tempMaxC: w?.tempMax ?? null,
      rainMm: w?.rainMm ?? null,
      slots: w?.slots ?? [],
    },
    holiday: holidayName(dateKey, factors.holidays),
    seasonalityFactor,
    demand: {
      level: factors.demand.level,
      factor: factors.demand.factor,
      autoIndex: factors.demand.autoIndex,
      invoices: factors.demand.invoices,
      trend: demandTrend,
      stockDays,
    },
    economics: {
      sellingPrice: product?.price || 0,
      variablePerUnit,
      transportFee: parseFloat(transportFee) || 0,
      fixedCostPerDay,
      fixedShare,
    },
    note: note ? { text: note.text, riskFlag: note.riskFlag as "NONE" | "CAUTION" | "CLOSE" } : null,
    bands,
    recoveryHour,
    shiftType,
    shiftConfig: SHIFT_CONFIGS[shiftType],
  }
}
