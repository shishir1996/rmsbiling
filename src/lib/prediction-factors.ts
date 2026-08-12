export const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const

export type Holiday = { date: string; name: string }

export type DayFactor = {
  date: string
  factor: number
  reasons: string[]
}

export type DemandLevel = "LOW" | "NORMAL" | "HIGH"

export const DEMAND_FACTORS: Record<DemandLevel, number> = {
  LOW: 0.8,
  NORMAL: 1.0,
  HIGH: 1.15,
}

// Jan..Dec multipliers — brick demand dips in monsoon (Jul–Aug) and peaks post-Diwali (Nov–Jan)
export const DEFAULT_SEASONALITY = [1.1, 1.05, 1, 0.95, 0.9, 0.85, 0.7, 0.7, 0.8, 1, 1.1, 1.15]

// Standard India + Jharkhand holidays (lunar dates approximate — editable via settings)
export const DEFAULT_HOLIDAYS: Holiday[] = [
  { date: "2026-01-01", name: "New Year's Day" },
  { date: "2026-01-26", name: "Republic Day" },
  { date: "2026-03-04", name: "Holi" },
  { date: "2026-03-21", name: "Eid-ul-Fitr" },
  { date: "2026-04-03", name: "Good Friday" },
  { date: "2026-05-01", name: "May Day" },
  { date: "2026-06-26", name: "Muharram" },
  { date: "2026-08-15", name: "Independence Day" },
  { date: "2026-10-02", name: "Gandhi Jayanti" },
  { date: "2026-10-20", name: "Dussehra" },
  { date: "2026-10-29", name: "Chhath Puja" },
  { date: "2026-11-08", name: "Diwali" },
  { date: "2026-12-25", name: "Christmas" },
  { date: "2027-01-01", name: "New Year's Day" },
  { date: "2027-01-26", name: "Republic Day" },
  { date: "2027-03-10", name: "Eid-ul-Fitr" },
  { date: "2027-03-23", name: "Holi" },
  { date: "2027-03-26", name: "Good Friday" },
  { date: "2027-05-01", name: "May Day" },
  { date: "2027-06-15", name: "Muharram" },
  { date: "2027-08-15", name: "Independence Day" },
  { date: "2027-10-02", name: "Gandhi Jayanti" },
  { date: "2027-10-09", name: "Dussehra" },
  { date: "2027-11-03", name: "Diwali" },
  { date: "2027-12-25", name: "Christmas" },
]

/**
 * Weather impact on outdoor brick production (factor 1 = normal day).
 * priority: thunderstorm/snow → 0; heavy rain → 0; then min of rain/temp caps.
 */
export function weatherFactor(
  weathercode: number | null,
  rainMm: number | null,
  maxTemp: number | null
): number {
  if (weathercode == null) return 1
  if (weathercode >= 95) return 0 // thunderstorm
  if (weathercode >= 71 && weathercode <= 77) return 0 // snow
  let f = 1
  if (rainMm != null) {
    if (rainMm >= 25) return 0
    if (rainMm >= 10) f = Math.min(f, 0.3)
    else if (rainMm > 2) f = Math.min(f, 0.6)
    else if (rainMm > 0.2) f = Math.min(f, 0.85)
  }
  if (maxTemp != null) {
    if (maxTemp >= 42) f = Math.min(f, 0.7)
    else if (maxTemp <= 5) f = Math.min(f, 0.8)
  }
  return f
}

export function seasonalityForMonth(month0: number, curve: number[]): number {
  const v = curve[month0]
  return Number.isFinite(v) && v > 0 ? v : 1
}

export function holidayName(date: string, holidays: Holiday[]): string | null {
  return holidays.find((h) => h.date === date)?.name ?? null
}

export function buildDayFactors(
  dates: string[],
  opts: {
    seasonality: number[]
    holidays: Holiday[]
    weather?: Record<string, { weathercode: number | null; rainMm: number | null; tempMax: number | null }>
    demandFactor: number
  }
): DayFactor[] {
  const weather = opts.weather ?? {}
  return dates.map((date) => {
    const factors: number[] = []
    const reasons: string[] = []
    const month0 = new Date(date + "T00:00:00.000Z").getUTCMonth()
    const s = seasonalityForMonth(month0, opts.seasonality)
    if (s !== 1) {
      factors.push(s)
      reasons.push(`${MONTH_NAMES[month0]} season ×${s}`)
    }
    const hol = holidayName(date, opts.holidays)
    if (hol) {
      factors.push(0)
      reasons.push(`${hol} (closed)`)
    }
    const w = weather[date]
    if (w) {
      const wf = weatherFactor(w.weathercode, w.rainMm, w.tempMax)
      if (wf !== 1) {
        factors.push(wf)
        reasons.push(
          wf === 0
            ? w.rainMm != null && w.rainMm >= 25
              ? `heavy rain ${w.rainMm}mm ×0`
              : "storm/snow ×0"
            : `weather ×${wf}`
        )
      }
    }
    if (opts.demandFactor !== 1) {
      factors.push(opts.demandFactor)
      reasons.push(`demand ×${opts.demandFactor}`)
    }
    const factor =
      factors.length > 0
        ? Math.round(factors.reduce((a, b) => a * b, 1) * 100) / 100
        : 1
    return { date, factor, reasons }
  })
}

/** Sum adjusted daily production over the given day factors (skips days with factor <= 0). */
export function adjustedTotal(baselineDaily: number, dayFactors: DayFactor[]): {
  total: number
  days: number
} {
  let total = 0
  let days = 0
  for (const d of dayFactors) {
    if (d.factor <= 0) continue
    total += baselineDaily * d.factor
    days++
  }
  return { total: Math.round(total), days }
}
