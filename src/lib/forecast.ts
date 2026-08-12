export const TRANSPORT_CAPACITY = 1500

export type ForecastInput = {
  units: number
  sellingPrice: number
  variablePerUnit: number
  transportFee: number
  fixedMonthly: number
}

export function forecastMonth(input: ForecastInput) {
  const units = Math.max(0, Math.round(input.units))
  const trips = Math.ceil(units / TRANSPORT_CAPACITY)
  const transportCost = Math.round(trips * input.transportFee * 100) / 100
  const variableCost = Math.round(units * input.variablePerUnit * 100) / 100
  const revenue = Math.round(units * input.sellingPrice * 100) / 100
  const fixed = input.fixedMonthly
  const totalCost = Math.round((variableCost + transportCost + fixed) * 100) / 100
  const profit = Math.round((revenue - totalCost) * 100) / 100

  return {
    units,
    trips,
    transportCost,
    variableCost,
    fixed,
    totalCost,
    revenue,
    profit,
    profitPerUnit: units > 0 ? profit / units : 0,
  }
}

export function breakEvenUnits(
  input: Omit<ForecastInput, "units">,
  maxUnits = 2_000_000
): number | null {
  if (input.sellingPrice <= 0) return null
  let lo = 0
  let hi = maxUnits
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (forecastMonth({ ...input, units: mid }).profit >= 0) hi = mid
    else lo = mid + 1
  }
  return lo >= maxUnits ? null : lo
}
