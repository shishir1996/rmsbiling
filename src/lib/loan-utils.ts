const MAX_ITER = 1000
const TOL = 1e-12
const MAX_RATE = 0.1 // 10% monthly (safety upper bound)

/**
 * Calculate EMI given P, r (monthly rate), n (months)
 */
export function calcEmi(P: number, r: number, n: number): number {
  if (r === 0) return P / n
  const factor = (1 + r) ** n
  return P * r * factor / (factor - 1)
}

/**
 * Find monthly interest rate via binary search given P, EMI, n
 * Returns annual percentage rate (APR)
 */
export function findInterestRate(P: number, emi: number, n: number): number {
  if (P <= 0 || emi <= 0 || n <= 0) return 0
  if (emi * n <= P) return 0 // no interest

  let lo = 0
  let hi = MAX_RATE
  for (let i = 0; i < MAX_ITER; i++) {
    const mid = (lo + hi) / 2
    const f = calcEmi(P, mid, n) - emi
    if (Math.abs(f) < TOL) return mid * 12 * 100
    if (f > 0) hi = mid
    else lo = mid
  }
  return ((lo + hi) / 2) * 12 * 100
}

/**
 * Generate amortization schedule for a loan
 */
export function generateSchedule(
  P: number,
  emi: number,
  n: number,
  startDate: Date,
  monthlyRate: number,
): { monthNumber: number; dueDate: Date; beginningBalance: number; emi: number; interest: number; principal: number; endingBalance: number }[] {
  const r = monthlyRate / 12 / 100
  const schedule: {
    monthNumber: number
    dueDate: Date
    beginningBalance: number
    emi: number
    interest: number
    principal: number
    endingBalance: number
  }[] = []
  let balance = P
  for (let i = 1; i <= n; i++) {
    const interest = balance * r
    const principal = Math.min(emi - interest, balance)
    const endingBalance = balance - principal
    const dueDate = new Date(startDate)
    dueDate.setMonth(dueDate.getMonth() + i - 1)
    schedule.push({
      monthNumber: i,
      dueDate,
      beginningBalance: Math.round(balance * 100) / 100,
      emi,
      interest: Math.round(interest * 100) / 100,
      principal: Math.round(principal * 100) / 100,
      endingBalance: Math.round(endingBalance * 100) / 100,
    })
    balance = endingBalance
  }
  return schedule
}
