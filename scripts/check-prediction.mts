import { weatherFactor, buildDayFactors, adjustedTotal, DEFAULT_SEASONALITY, DEFAULT_HOLIDAYS } from "../src/lib/prediction-factors"

let failed = 0
function eq(name: string, got: number, want: number) {
  const ok = got === want
  if (!ok) failed++
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: got ${got}, want ${want}`)
}

eq("rain 30mm → 0", weatherFactor(61, 30, 30), 0)
eq("rain 12mm → 0.3", weatherFactor(63, 12, 30), 0.3)
eq("rain 5mm → 0.6", weatherFactor(61, 5, 30), 0.6)
eq("drizzle 0.5mm → 0.85", weatherFactor(51, 0.5, 30), 0.85)
eq("no rain 31°C → 1", weatherFactor(0, 0, 31), 1)
eq("45°C → 0.7", weatherFactor(0, 0, 45), 0.7)
eq("thunderstorm → 0", weatherFactor(95, 3, 28), 0)
eq("snow → 0", weatherFactor(71, 2, -2), 0)
eq("null weather → 1", weatherFactor(null, null, null), 1)

// Aug (month index 7) seasonality 0.7, holiday Diwali (2026-11-08) → 0
const dates = ["2026-08-10", "2026-11-08", "2026-10-15"]
const dfs = buildDayFactors(dates, {
  seasonality: DEFAULT_SEASONALITY,
  holidays: DEFAULT_HOLIDAYS,
  weather: { "2026-08-10": { weathercode: 61, rainMm: 18, tempMax: 30 } },
  demandFactor: 1,
})
eq("Aug rainy day: 0.7×0.3 = 0.21", dfs[0].factor, 0.21)
console.log("  reasons:", dfs[0].reasons.join(", "))
eq("Diwali day → 0", dfs[1].factor, 0)
eq("Oct neutral day → 1", dfs[2].factor, 1)

// demand factor multiplies
const dfs2 = buildDayFactors(["2026-11-09"], {
  seasonality: DEFAULT_SEASONALITY,
  holidays: DEFAULT_HOLIDAYS,
  demandFactor: 1.15,
})
eq("Nov × demand 1.15 → 1.27", dfs2[0].factor, 1.26)

// adjusted total skips zero days
const adj = adjustedTotal(1000, [
  { date: "a", factor: 1, reasons: [] },
  { date: "b", factor: 0.7, reasons: [] },
  { date: "c", factor: 0, reasons: [] },
  { date: "d", factor: 0.85, reasons: [] },
])
eq("adjusted total = 1000+700+850", adj.total, 2550)
eq("adjusted days = 3", adj.days, 3)

console.log(failed === 0 ? "\nALL PASS" : `\n${failed} FAILURES`)
process.exit(failed === 0 ? 0 : 1)
