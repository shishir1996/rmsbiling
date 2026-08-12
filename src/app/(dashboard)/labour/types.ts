import type { getWorkers } from "@/actions/labour"

export type Worker = Awaited<ReturnType<typeof getWorkers>>[number]

export type AttendanceRow = {
  workerId: string
  workerName: string
  workerType: string
  wageType: string
  status: string | null
}

export type DayCellStatus = "PRESENT" | "ABSENT" | "HALF_DAY" | "OFF" | "SHUTDOWN" | null
