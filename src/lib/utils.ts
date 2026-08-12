import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(amount)
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(date))
}

export function formatDateTime(date: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date))
}

export function generateInvoiceNumber(year: number, seq: number, prefix: string = "VE"): string {
  return `${prefix}-${year}-${String(seq).padStart(6, "0")}`
}

export function getFinancialYear(): number {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  return month >= 3 ? year : year - 1
}

export type GstConfig = {
  cgstRate: number
  sgstRate: number
  igstRate: number
}

export function getGstRateWithConfig(
  state: string | null | undefined,
  config: GstConfig
): { cgst: number; sgst: number; igst: number } {
  if (!state || state.toLowerCase() === "jharkhand") {
    return { cgst: config.cgstRate, sgst: config.sgstRate, igst: 0 }
  }
  return { cgst: 0, sgst: 0, igst: config.igstRate }
}

export function getGstRate(state: string | null | undefined): {
  cgst: number
  sgst: number
  igst: number
} {
  if (!state || state.toLowerCase() === "jharkhand") {
    return { cgst: 9, sgst: 9, igst: 0 }
  }
  return { cgst: 0, sgst: 0, igst: 18 }
}


