export type Verdict = "RUN" | "BEARABLE" | "BORDERLINE" | "STOP" | "CLOSED"

export type RiskFlag = "NONE" | "CAUTION" | "CLOSE"

export type RunDecisionInput = {
  date: string
  weather: {
    offline: boolean
    lossHours: number
    heavyRain: boolean
    thunderstorm: boolean
    rainProbMax: number | null
    windKmhMax: number | null
    tempMaxC: number | null
  }
  holiday: string | null
  isSunday: boolean
  seasonalityFactor: number
  demandFactor: number
  demandLevel: string
  demandTrend: "UP" | "DOWN" | "FLAT" | null
  stockDays: number | null
  note: { text: string; riskFlag: RiskFlag } | null
  recentAvgDaily: number
  economics: {
    sellingPrice: number
    variablePerUnit: number
    transportFee: number
    fixedShare: number
  }
  bands: { profit: number; bearable: number; stop: number }
  recoveryHour: boolean
  shiftHours: number
}

export type RunDecision = {
  date: string
  verdict: Verdict
  score: number
  lossHours: number
  lostHours: number
  weatherUtil: number
  utilization: number
  expectedUtilization: number
  expectedUnits: number
  expectedProfit: number | null
  contribution: number | null
  fixedShare: number
  reasons: string[]
  confidence: "HIGH" | "MEDIUM" | "LOW"
  confidenceNotes: string[]
  blocks: string[]
  shiftHours: number
}

/**
 * The user's rule: the 60/50/45 bands describe how much of the 7h shift the
 * plant can physically run (weather only — rain speed matters, not just totals).
 * Seasonality and demand scale the expected output/profit, never the capability %.
 *
 * Rain tiers per shift-hour (applied server-side): <1mm/h = workable (0h lost),
 * 1–2.5mm/h = 0.5h lost, ≥2.5mm/h = 1h lost. A +1h site-cleanup recovery applies
 * only when speedy (≥2.5mm/h) rain occurred.
 */
export function utilizationPct(
  input: Pick<RunDecisionInput, "weather" | "seasonalityFactor" | "demandFactor" | "recoveryHour" | "shiftHours">
): { lossHours: number; lostHours: number; weatherUtil: number; utilization: number; expectedUtilization: number } {
  const shift = input.shiftHours
  const loss = input.weather.offline
    ? 0
    : Math.max(0, Math.min(shift, Math.round(input.weather.lossHours * 10) / 10))
  const lost = input.recoveryHour && input.weather.heavyRain && loss > 0 ? Math.min(shift, loss + 1) : loss
  const weatherUtil = input.weather.offline ? 1 : Math.max(0, (shift - lost) / shift)
  const utilization = Math.max(0, Math.min(100, Math.round(weatherUtil * 100)))
  const expectedUtilization = Math.max(
    0,
    Math.min(100, Math.round(weatherUtil * input.seasonalityFactor * input.demandFactor * 100))
  )
  return { lossHours: loss, lostHours: lost, weatherUtil, utilization, expectedUtilization }
}

const DOWNGRADE: Record<Verdict, Verdict> = {
  RUN: "BEARABLE",
  BEARABLE: "BORDERLINE",
  BORDERLINE: "STOP",
  STOP: "STOP",
  CLOSED: "CLOSED",
}

export function computeRunDecision(input: RunDecisionInput): RunDecision {
  const blocks: string[] = []
  const reasons: string[] = []
  const confidenceNotes: string[] = []

  if (input.isSunday) {
    blocks.push("Sunday — plant closed")
  }
  if (input.holiday) {
    blocks.push(`${input.holiday} — plant closed`)
  }
  if (input.note?.riskFlag === "CLOSE") {
    blocks.push(`Owner note: ${input.note.text}`)
  }

  const { lossHours, lostHours, weatherUtil, utilization, expectedUtilization } = utilizationPct(input)
  const weather = input.weather
  const offline = weather.offline

  if (offline) {
    reasons.push("weather feed offline — assumed neutral")
    confidenceNotes.push("weather feed offline — treat with caution")
  } else if (lossHours > 0) {
    reasons.push(
      `rain loses ≈${lostHours}h of the ${input.shiftHours}h shift${lostHours > lossHours ? " (+1h site cleanup after speedy rain)" : ""} → ${Math.round(weatherUtil * 100)}%`
    )
    if (weather.heavyRain) reasons.push("speedy rain (≥2.5mm/h) — workers stop")
    if (weather.thunderstorm) reasons.push("storm hours counted like rain")
    if (weather.windKmhMax != null && weather.windKmhMax >= 25)
      reasons.push(`wind ${Math.round(weather.windKmhMax)} km/h`)
  } else if (weather.thunderstorm) {
    reasons.push("storm passes — speed keeps the shift workable")
  }
  if (input.seasonalityFactor !== 1) {
    reasons.push(`season ×${input.seasonalityFactor} scales output`)
  }
  if (input.demandFactor !== 1) {
    reasons.push(`demand ×${input.demandFactor} (${input.demandLevel}) scales output`)
  }
  if (input.demandTrend === "UP") reasons.push("sales trend up (last 14d)")
  else if (input.demandTrend === "DOWN") reasons.push("sales trend down (last 14d)")
  if (input.stockDays != null) reasons.push(`stock ≈${input.stockDays}d`)

  let verdict: Verdict
  if (blocks.length > 0) {
    verdict = "CLOSED"
  } else if (utilization >= input.bands.profit) {
    verdict = "RUN"
  } else if (utilization >= input.bands.bearable) {
    verdict = "BEARABLE"
  } else if (utilization >= input.bands.stop) {
    verdict = "BORDERLINE"
  } else {
    verdict = "STOP"
  }

  const expectedUnits = Math.round(input.recentAvgDaily * (expectedUtilization / 100))
  let contribution: number | null = null
  let expectedProfit: number | null = null
  if (verdict !== "CLOSED" && input.economics.sellingPrice > 0 && input.recentAvgDaily > 0) {
    const trips = Math.ceil(expectedUnits / 1500)
    const revenue = expectedUnits * input.economics.sellingPrice
    const variable = expectedUnits * input.economics.variablePerUnit
    const transport = trips * input.economics.transportFee
    contribution = Math.round((revenue - variable - transport) * 100) / 100
    expectedProfit = Math.round((contribution - input.economics.fixedShare) * 100) / 100
    if (expectedProfit < 0) {
      reasons.push(
        `expected net loss −₹${Math.abs(expectedProfit).toLocaleString("en-IN")} after fixed costs — margin negative at predicted output`
      )
      verdict = DOWNGRADE[verdict]
    }
  }
  if (input.economics.fixedShare > 0) {
    reasons.push(`fixed costs ≈₹${Math.round(input.economics.fixedShare)} for this day (rent + EMI + other)`)
  }

  if (verdict === "CLOSED") {
    for (const b of blocks) reasons.push(b)
  }

  let confidence: RunDecision["confidence"] = "HIGH"
  if (offline) confidence = "LOW"
  if (input.recentAvgDaily <= 0) {
    if (confidence !== "LOW") confidence = "MEDIUM"
    confidenceNotes.push("no production history — baseline is a guess")
  }
  if (input.demandTrend === null) {
    if (confidence !== "LOW") confidence = "MEDIUM"
    confidenceNotes.push("too few invoices to read the sales trend")
  }
  if (input.economics.sellingPrice <= 0 || input.economics.variablePerUnit <= 0) {
    confidenceNotes.push("selling price or costs unknown — profit is estimated")
  }

  return {
    date: input.date,
    verdict,
    score: verdict === "CLOSED" ? Math.min(utilization, input.bands.stop - 1) : utilization,
    lossHours,
    lostHours,
    weatherUtil: Math.round(weatherUtil * 100),
    utilization,
    expectedUtilization,
    expectedUnits,
    expectedProfit,
    contribution,
    fixedShare: Math.round(input.economics.fixedShare * 100) / 100,
    reasons,
    confidence,
    confidenceNotes,
    blocks,
    shiftHours: input.shiftHours,
  }
}
