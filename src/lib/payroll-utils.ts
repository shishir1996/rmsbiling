export const WEEKLY_OFF_DAY = "SUNDAY"
export const WEEKLY_OFF_INDEX = 0

const DAY_MS = 86400000

export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function utcDate(date: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
}

export function parseDateKey(key: string): Date {
  return new Date(key + "T00:00:00.000Z")
}

export function eachDayBetween(startKey: string, endKey: string): string[] {
  const days: string[] = []
  const start = parseDateKey(startKey)
  const end = parseDateKey(endKey)
  for (let d = start.getTime(); d <= end.getTime(); d += DAY_MS) {
    days.push(toDateKey(new Date(d)))
  }
  return days
}

export function getWorkingDays(
  startKey: string,
  endKey: string,
  shutdownDayKeys: Set<string>,
  weeklyOffIndex: number = WEEKLY_OFF_INDEX
): string[] {
  return eachDayBetween(startKey, endKey).filter((key) => {
    if (shutdownDayKeys.has(key)) return false
    const dow = new Date(key + "T00:00:00.000Z").getUTCDay()
    return dow !== weeklyOffIndex
  })
}

export function getPaidDays(presentDays: number, halfDays: number): number {
  return presentDays + halfDays * 0.5
}

export function calculateGross(
  wageType: string,
  dailyWage: number,
  fixedSalary: number,
  paidDays: number,
  workingDays: number
): number {
  if (wageType === "FIXED") {
    if (workingDays <= 0) return 0
    return Math.round((fixedSalary * (paidDays / workingDays)) * 100) / 100
  }
  return Math.round(paidDays * dailyWage * 100) / 100
}

export function getExpectedMonthlyWage(wageType: string, dailyWage: number, fixedSalary: number): number {
  return wageType === "FIXED" ? fixedSalary : dailyWage * 26
}

export function getAdvanceLimit(
  wageType: string,
  dailyWage: number,
  fixedSalary: number,
  limitPercent: number
): number {
  const expected = getExpectedMonthlyWage(wageType, dailyWage, fixedSalary)
  return Math.round((expected * limitPercent) / 100)
}
