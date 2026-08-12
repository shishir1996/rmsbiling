export type ShiftType = "DAY" | "NIGHT"

export type ShiftConfig = {
  label: string
  slots: number[]
  breakHour: number
  shiftHours: number
  shiftLabel: string
  breakLabel: string
}

export const SHIFT_CONFIGS: Record<ShiftType, ShiftConfig> = {
  DAY: {
    label: "Day Shift",
    slots: [9, 10, 11, 12, 14, 15, 16],
    breakHour: 13,
    shiftHours: 7,
    shiftLabel: "9 AM – 5 PM",
    breakLabel: "Break 1–2 PM",
  },
  NIGHT: {
    label: "Night Shift",
    slots: [17, 18, 19, 20, 22, 23, 0],
    breakHour: 21,
    shiftHours: 7,
    shiftLabel: "5 PM – 1 AM",
    breakLabel: "Break 9–10 PM",
  },
}
