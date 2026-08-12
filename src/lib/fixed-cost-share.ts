/**
 * Fixed-cost allocation for monthly obligations (EMI, land rent, ...).
 *
 * Every calendar day of the month carries an equal slice of the monthly
 * obligation: daily = monthly / daysInMonth. No day is ever ignored:
 *
 *   - If the plant operates on a day, that day's slice is recovered by that
 *     day's production.
 *   - If the plant does not operate on a day, that day's slice is carried
 *     forward and recovered by the NEXT production day.
 *
 * A production day D therefore recovers the slices of every calendar day
 * since the previous production day (including D itself):
 *
 *   share(D) = (D - prev) * (monthly / daysInMonth)     prev = 0 at month start
 *
 * Closed days are never cancelled and their cost rides on to the next
 * production day, so 100% of the monthly obligation is recovered through
 * production.
 *
 * When `finalize` is true the month is treated as complete (e.g. a past
 * month): the LAST production day absorbs the entire remaining balance, so
 * the month always totals exactly the monthly amount and there is never an
 * unrecovered balance.
 */

export type DailyShare = {
  day: number
  share: number
}

/**
 * Compute the per-day share of a monthly fixed cost.
 *
 * @param monthly        total monthly obligation (e.g. 37600)
 * @param daysInMonth    calendar days in that month (28/29/30/31)
 * @param operatingDays  day-of-month numbers where the plant operated, ascending
 * @param finalize       true when the month is complete — the last operating
 *                       day absorbs the residual so the total equals `monthly`
 */
export function computeDailyShares(
  monthly: number,
  daysInMonth: number,
  operatingDays: number[],
  finalize = false
): DailyShare[] {
  if (monthly <= 0 || daysInMonth <= 0 || operatingDays.length === 0) return []

  const days = [...new Set(operatingDays)]
    .filter((d) => d >= 1 && d <= daysInMonth)
    .sort((a, b) => a - b)

  const daily = monthly / daysInMonth
  let remaining = monthly
  const result: DailyShare[] = []

  days.forEach((day, idx) => {
    const isLastProductionDay = idx === days.length - 1
    const prev = idx === 0 ? 0 : days[idx - 1]

    let share: number
    if (finalize && isLastProductionDay) {
      // Recover everything left so the month totals exactly `monthly`
      share = remaining
    } else {
      share = Math.round((day - prev) * daily * 100) / 100
    }
    remaining = Math.max(0, Math.round((remaining - share) * 100) / 100)
    result.push({ day, share })
  })

  return result
}
