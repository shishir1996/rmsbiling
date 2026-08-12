"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { toast } from "sonner"
import {
  Calculator,
  Loader2,
  Factory,
  Users,
  Save,
  Trash2,
  Download,
  Landmark,
  PiggyBank,
  FlaskConical,
  SlidersHorizontal,
  ArrowRight,
  Settings2,
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudDrizzle,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudOff,
  Snowflake,
  Umbrella,
  CalendarDays,
  Wrench,
  Plus,
  X,
  Gauge,
  TriangleAlert,
  TrendingUp,
  TrendingDown,
  StickyNote,
  Info,
  CheckCircle2,
  OctagonAlert,
  CircleX,
  Lock,
  Coffee,
} from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency, formatDate } from "@/lib/utils"
import {
  getCostSheetMonth,
  getCostSheetRates,
  getLabourCostForDate,
  getProductionCostSheet,
  getProductionForDate,
  upsertProductionCostSheet,
  deleteProductionCostSheet,
  saveDefaultRates,
  saveMonthlyFixedCosts,
  saveFixedCosts,
  getLabourRatePerBrick,
  saveLabourRatePerBrick,
} from "@/actions/production-costs"
import type { MixPresets } from "@/actions/production-costs"
import { getPredictionFactors, getRunDecision, savePlantNote, type PredictionFactors } from "@/actions/prediction"
import type { RunDecisionResponse } from "@/actions/prediction"
import { type ShiftType, SHIFT_CONFIGS } from "@/lib/shift-config"
import {
  computeMixMaterials,
  DEFAULT_PRESET_1,
  DEFAULT_PRESET_2,
  type MixMode,
} from "@/lib/mix-cost"

import { hasPerm } from "@/hooks/use-current-role"
function weatherMeta(code: number | null): { label: string; Icon: typeof Sun } {
  if (code == null) return { label: "Unavailable", Icon: CloudOff }
  if (code === 0) return { label: "Clear", Icon: Sun }
  if (code <= 2) return { label: "Partly cloudy", Icon: CloudSun }
  if (code === 3) return { label: "Overcast", Icon: Cloud }
  if (code === 45 || code === 48) return { label: "Fog", Icon: Cloud }
  if (code >= 51 && code <= 57) return { label: "Drizzle", Icon: CloudDrizzle }
  if (code >= 61 && code <= 67) return { label: "Rain", Icon: CloudRain }
  if (code >= 71 && code <= 77) return { label: "Snow", Icon: Snowflake }
  if (code >= 80 && code <= 82) return { label: "Showers", Icon: CloudRain }
  if (code >= 85 && code <= 86) return { label: "Snow showers", Icon: CloudSnow }
  return { label: "Thunderstorm", Icon: CloudLightning }
}

type Sheet = Awaited<ReturnType<typeof getProductionCostSheet>>
type MonthReport = Awaited<ReturnType<typeof getCostSheetMonth>>

function verdictLabel(v: string) {
  const map: Record<string, string> = {
    RUN: "RUN — profitable day",
    BEARABLE: "BEARABLE — thin margin",
    BORDERLINE: "BORDERLINE — run only with orders",
    STOP: "STOP — non-bearable",
    CLOSED: "CLOSED — plant shut",
  }
  return map[v] || v
}

function verdictPill(v: string) {
  const map: Record<string, string> = {
    RUN: "bg-emerald-500",
    BEARABLE: "bg-amber-500",
    BORDERLINE: "bg-orange-500",
    STOP: "bg-red-500",
    CLOSED: "bg-slate-500",
  }
  return map[v] || "bg-muted"
}

function verdictText(v: string) {
  const map: Record<string, string> = {
    RUN: "text-emerald-600 dark:text-emerald-400",
    BEARABLE: "text-amber-600 dark:text-amber-400",
    BORDERLINE: "text-orange-600 dark:text-orange-400",
    STOP: "text-red-600 dark:text-red-400",
    CLOSED: "text-slate-500 dark:text-slate-400",
  }
  return map[v] || "text-muted-foreground"
}

function verdictBar(v: string) {
  const map: Record<string, string> = {
    RUN: "bg-emerald-500",
    BEARABLE: "bg-amber-500",
    BORDERLINE: "bg-orange-500",
    STOP: "bg-red-500",
    CLOSED: "bg-slate-400",
  }
  return map[v] || "bg-muted"
}

function verdictBorder(v: string) {
  const map: Record<string, string> = {
    RUN: "border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/10",
    BEARABLE: "border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/10",
    BORDERLINE: "border-orange-500/40 bg-orange-50/50 dark:bg-orange-950/10",
    STOP: "border-red-500/40 bg-red-50/50 dark:bg-red-950/10",
    CLOSED: "border-slate-400/40 bg-slate-50/50 dark:bg-slate-900/20",
  }
  return map[v] || "border-border"
}

function verdictIconBg(v: string) {
  const map: Record<string, string> = {
    RUN: "bg-emerald-100 dark:bg-emerald-900/40",
    BEARABLE: "bg-amber-100 dark:bg-amber-900/40",
    BORDERLINE: "bg-orange-100 dark:bg-orange-900/40",
    STOP: "bg-red-100 dark:bg-red-900/40",
    CLOSED: "bg-slate-100 dark:bg-slate-800",
  }
  return map[v] || "bg-muted"
}

function verdictHeroIcon(v: string) {
  const map: Record<string, React.ReactNode> = {
    RUN: <CheckCircle2 className="h-7 w-7" />,
    BEARABLE: <TriangleAlert className="h-7 w-7" />,
    BORDERLINE: <OctagonAlert className="h-7 w-7" />,
    STOP: <CircleX className="h-7 w-7" />,
    CLOSED: <Lock className="h-7 w-7" />,
  }
  return map[v] || <Gauge className="h-7 w-7" />
}

const ALERT_VERDICTS = ["BORDERLINE", "STOP", "CLOSED"]

function decisionCta(d: RunDecisionResponse): { text: string; Icon: typeof ArrowRight } {
  const units = d.expectedUnits.toLocaleString("en-IN")
  const profit =
    d.expectedProfit != null
      ? `net ${d.expectedProfit >= 0 ? "+" : "−"}${formatCurrency(Math.abs(d.expectedProfit))}`
      : null
  if (d.verdict === "CLOSED")
    return { text: `Keep the plant shut — ${d.blocks[0] || "closed day"}`, Icon: Lock }
  if (d.verdict === "STOP")
    return { text: `Shut the plant — only ${d.utilization}% of the shift is usable`, Icon: OctagonAlert }
  if (d.verdict === "BORDERLINE")
    return { text: `Open only with confirmed orders — expect ≈${units} bricks · ${profit || "no profit data"}`, Icon: TriangleAlert }
  if (d.verdict === "BEARABLE")
    return { text: `Open, but margin is thin — expect ≈${units} bricks · ${profit || "no profit data"}`, Icon: TriangleAlert }
  return { text: `Open the plant — expect ≈${units} bricks · ${profit || "no profit data"}`, Icon: ArrowRight }
}

function cellIcon(mm: number | null, storm: boolean, isBreak: boolean) {
  if (isBreak) return <Coffee className="h-3.5 w-3.5" />
  if (storm) return <CloudLightning className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
  if (mm == null) return <CloudOff className="h-3.5 w-3.5" />
  if (mm < 1) return <Sun className="h-3.5 w-3.5" />
  if (mm < 2.5) return <CloudDrizzle className="h-3.5 w-3.5" />
  return <CloudRain className="h-3.5 w-3.5" />
}

function cellLoss(mm: number | null, isBreak: boolean): string | null {
  if (isBreak || mm == null) return null
  if (mm >= 2.5) return "−1h"
  if (mm >= 1) return "−0.5h"
  return null
}

function DecisionChip({ label, icon, alert }: { label: string; icon?: React.ReactNode; alert?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium ${
        alert
          ? "border-red-400/50 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300"
          : "border-border bg-card text-muted-foreground"
      }`}
    >
      {icon}
      {label}
    </span>
  )
}

function todayKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0")
}

function thisMonthKey() {
  const d = new Date()
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0")
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  toast.success("CSV downloaded")
}

type MaterialField = {
  key: "cementBags" | "hardenerKg" | "flyAshTonnes" | "stoneDustTonnes" | "electricityUnits"
  rateKey: "cementRate" | "hardenerRate" | "flyAshRate" | "stoneDustRate" | "electricityRate"
  label: string
  unit: string
  hint: string
}

const MATERIALS: MaterialField[] = [
  { key: "cementBags", rateKey: "cementRate", label: "Cement", unit: "bags", hint: "50 kg bags" },
  { key: "hardenerKg", rateKey: "hardenerRate", label: "Hardener", unit: "kg", hint: "" },
  { key: "flyAshTonnes", rateKey: "flyAshRate", label: "Fly ash", unit: "tonnes", hint: "" },
  { key: "stoneDustTonnes", rateKey: "stoneDustRate", label: "Stone dust", unit: "tonnes", hint: "" },
  { key: "electricityUnits", rateKey: "electricityRate", label: "Electricity", unit: "units", hint: "kWh" },
]

const MIX_COMPUTED: MaterialField["key"][] = ["cementBags", "flyAshTonnes", "stoneDustTonnes"]

type FormState = {
  units: number
  cementBags: number
  hardenerKg: number
  flyAshTonnes: number
  stoneDustTonnes: number
  electricityUnits: number
  cementRate: number
  hardenerRate: number
  flyAshRate: number
  stoneDustRate: number
  electricityRate: number
  labourCost: number
  otherMaterialCost: number
  transportFee: number
  mixMode: MixMode
  mixStoneDhama: number
  mixFlyAshDhama: number
  mixCementKg: number
  mixBricksPerCycle: number
  notes: string
}

const emptyForm: FormState = {
  units: 0, cementBags: 0, hardenerKg: 0, flyAshTonnes: 0, stoneDustTonnes: 0, electricityUnits: 0,
  cementRate: 0, hardenerRate: 0, flyAshRate: 0, stoneDustRate: 0, electricityRate: 0,
  labourCost: 0, otherMaterialCost: 0, transportFee: 0,
  mixMode: "RECORDED", mixStoneDhama: 0, mixFlyAshDhama: 0, mixCementKg: 0, mixBricksPerCycle: 0,
  notes: "",
}

function sheetToForm(s: NonNullable<Sheet>): FormState {
  return {
    units: s.units,
    cementBags: s.cementBags,
    hardenerKg: s.hardenerKg,
    flyAshTonnes: s.flyAshTonnes,
    stoneDustTonnes: s.stoneDustTonnes,
    electricityUnits: s.electricityUnits,
    cementRate: s.cementRate,
    hardenerRate: s.hardenerRate,
    flyAshRate: s.flyAshRate,
    stoneDustRate: s.stoneDustRate,
    electricityRate: s.electricityRate,
    labourCost: s.labourCost,
    otherMaterialCost: s.otherMaterialCost,
    transportFee: s.transportFee,
    mixMode: (["RECORDED", "PRESET_1", "PRESET_2", "MANUAL"].includes(s.mixMode) ? s.mixMode : "RECORDED") as MixMode,
    mixStoneDhama: s.mixStoneDhama,
    mixFlyAshDhama: s.mixFlyAshDhama,
    mixCementKg: s.mixCementKg,
    mixBricksPerCycle: s.mixBricksPerCycle,
    notes: s.notes || "",
  }
}

const MODES: { value: MixMode; label: string; sub: string }[] = [
  { value: "RECORDED", label: "Recorded", sub: "Enter actual quantities used" },
  { value: "PRESET_1", label: "12 × 15 → 140", sub: "12 dh stone + 15 dh fly ash + 25 kg cement per 140 bricks" },
  { value: "PRESET_2", label: "11 × 15 → 130", sub: "11 dh stone + 15 dh fly ash + 25 kg cement per 130 bricks" },
  { value: "MANUAL", label: "Manual ratio", sub: "Define your own recipe per cycle" },
]

export function CostSheetTab({ permissions }: { permissions: string[] }) {
  const router = useRouter()
  const canWrite = hasPerm(permissions, "costsheet.write")

  const [formDate, setFormDate] = useState(todayKey())
  const [form, setForm] = useState<FormState>(emptyForm)
  const [existingId, setExistingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [labourSuggestion, setLabourSuggestion] = useState(0)
  const [labourRatePerBrick, setLabourRatePerBrick] = useState(0)
  const [productionCount, setProductionCount] = useState(0)
  const [presets, setPresets] = useState<MixPresets | null>(null)

  // Fixed costs card
  const [fixedEmi, setFixedEmi] = useState(0)
  const [fixedRent, setFixedRent] = useState(0)
  const [savingFixed, setSavingFixed] = useState(false)
  const [extraFixed, setExtraFixed] = useState<{ id?: string; name: string; monthlyAmount: number }[]>([])

  // Month report
  const [reportMonth, setReportMonth] = useState(thisMonthKey())
  const [report, setReport] = useState<MonthReport | null>(null)
  const [reportLoading, setReportLoading] = useState(false)

  // Today strip (weather / factors)
  const [todayFactors, setTodayFactors] = useState<PredictionFactors | null>(null)

  // RUN/CLOSE decision for today & tomorrow
  const [decisions, setDecisions] = useState<{ today: RunDecisionResponse | null; tomorrow: RunDecisionResponse | null }>({ today: null, tomorrow: null })
  const [decisionDay, setDecisionDay] = useState<"today" | "tomorrow">("tomorrow")
  const [shiftType, setShiftType] = useState<ShiftType>("DAY")
  const [noteText, setNoteText] = useState("")
  const [noteRisk, setNoteRisk] = useState<"NONE" | "CAUTION" | "CLOSE">("NONE")
  const [savingNote, setSavingNote] = useState(false)

  const decision = decisions[decisionDay]

  useEffect(() => {
    getPredictionFactors(shiftType)
      .then(setTodayFactors)
      .catch(() => setTodayFactors(null))
    const tKey = todayKey()
    const mKey = new Date(new Date().getTime() + 86400000)
    const mKeyStr = mKey.getFullYear() + "-" + String(mKey.getMonth() + 1).padStart(2, "0") + "-" + String(mKey.getDate()).padStart(2, "0")
    Promise.all([getRunDecision(tKey, shiftType), getRunDecision(mKeyStr, shiftType)])
      .then(([t, m]) => {
        setDecisions({ today: t, tomorrow: m })
        setNoteText(m.note?.text || "")
        setNoteRisk(m.note?.riskFlag || "NONE")
      })
      .catch(() => setDecisions({ today: null, tomorrow: null }))
  }, [shiftType])

  useEffect(() => {
    if (!decision) return
    setNoteText(decision.note?.text || "")
    setNoteRisk(decision.note?.riskFlag || "NONE")
  }, [decisionDay, decision?.date])

  async function handleSaveNote() {
    if (!decision) return
    setSavingNote(true)
    try {
      await savePlantNote(decision.date, noteText, noteRisk)
      toast.success(noteText.trim() ? "Plant note saved — decision updated" : "Plant note cleared")
      const refreshed = await getRunDecision(decision.date)
      setDecisions((d) => ({ ...d, [decisionDay]: refreshed }))
      setNoteText(refreshed.note?.text || "")
      setNoteRisk(refreshed.note?.riskFlag || "NONE")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save note")
    } finally {
      setSavingNote(false)
    }
  }

  const loadReport = useCallback(async (monthKey: string) => {
    setReportLoading(true)
    try {
      const r = await getCostSheetMonth(monthKey)
      setReport(r)
      setFixedEmi(r.emi.amount)
      setFixedRent(r.landRentMonthly)
      setExtraFixed(r.fixedCosts.items.map((i) => ({ id: i.id, name: i.name, monthlyAmount: i.monthlyAmount })))
    } catch (error: any) {
      toast.error(error.message || "Failed to load report")
    } finally {
      setReportLoading(false)
    }
  }, [])

  useEffect(() => {
    loadReport(reportMonth)
  }, [loadReport, reportMonth])

  async function loadFormData(date: string) {
    setLoading(true)
    try {
      const [sheet, rates, labour, prodCount, month, labourRate] = await Promise.all([
        getProductionCostSheet(date),
        getCostSheetRates(),
        getLabourCostForDate(date),
        getProductionForDate(date),
        getCostSheetMonth(date.slice(0, 7)),
        getLabourRatePerBrick(),
      ])
      setPresets(rates.presets)
      setProductionCount(prodCount)
      setLabourRatePerBrick(labourRate)
      if (sheet) {
        setForm(sheetToForm(sheet))
        setExistingId(sheet.id)
      } else {
        const defaults: FormState = {
          ...emptyForm,
          cementRate: rates.rates.cementRatePerBag || 0,
          hardenerRate: rates.rates.hardenerRatePerKg || 0,
          flyAshRate: rates.rates.flyAshRatePerTonne || 0,
          stoneDustRate: rates.rates.stoneDustRatePerTonne || 0,
          electricityRate: rates.rates.electricityRatePerUnit || 0,
          transportFee: rates.rates.transportFee_TRACTOR ?? 800,
          units: prodCount || 0,
          mixMode: "PRESET_1",
        }
        setForm(defaults)
        setExistingId(null)
      }
      setLabourSuggestion(labour)
      if (reportMonth !== date.slice(0, 7)) setReportMonth(date.slice(0, 7))
      void month
    } catch (error: any) {
      toast.error(error.message || "Failed to load")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFormData(formDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDate])

  function useAttendance() {
    setForm((f) => ({ ...f, labourCost: labourSuggestion }))
    toast.success(`Labour cost set to ${formatCurrency(labourSuggestion)}`)
  }

  function setNum(key: keyof FormState, value: string) {
    setForm((f) => {
      const next = { ...f, [key]: parseFloat(value) || 0 }
      if (key === "units" && labourRatePerBrick > 0) {
        next.labourCost = Math.round(labourRatePerBrick * next.units * 100) / 100
      }
      return next
    })
  }

  function setMode(mode: MixMode) {
    setForm((f) => ({
      ...f,
      mixMode: mode,
      mixStoneDhama: mode === "MANUAL" && f.mixStoneDhama <= 0 ? DEFAULT_PRESET_1.stoneDhama : f.mixStoneDhama,
      mixFlyAshDhama: mode === "MANUAL" && f.mixFlyAshDhama <= 0 ? DEFAULT_PRESET_1.flyAshDhama : f.mixFlyAshDhama,
      mixCementKg: mode === "MANUAL" && f.mixCementKg <= 0 ? DEFAULT_PRESET_1.cementKg : f.mixCementKg,
      mixBricksPerCycle: mode === "MANUAL" && f.mixBricksPerCycle <= 0 ? DEFAULT_PRESET_1.bricksPerCycle : f.mixBricksPerCycle,
    }))
  }

  // ── Mix computation ──
  const mixRecipe =
    form.mixMode === "PRESET_1"
      ? presets?.preset1 ?? DEFAULT_PRESET_1
      : form.mixMode === "PRESET_2"
        ? presets?.preset2 ?? DEFAULT_PRESET_2
        : form.mixMode === "MANUAL"
          ? {
              stoneDhama: form.mixStoneDhama,
              flyAshDhama: form.mixFlyAshDhama,
              cementKg: form.mixCementKg,
              bricksPerCycle: form.mixBricksPerCycle,
            }
          : null

  const mixResult = mixRecipe
    ? computeMixMaterials(form.mixMode, form.units, mixRecipe, presets?.kgPerDhama ?? { stone: 18, flyAsh: 10 })
    : null

  const effFlyAsh = mixResult?.flyAshTonnes ?? form.flyAshTonnes
  const effStoneDust = mixResult?.stoneTonnes ?? form.stoneDustTonnes
  const effCementBags = mixResult?.cementBags ?? form.cementBags

  // ── Live math ──
  const materialCost = round2(
    effCementBags * form.cementRate +
      form.hardenerKg * form.hardenerRate +
      effFlyAsh * form.flyAshRate +
      effStoneDust * form.stoneDustRate
  )
  const electricityCost = round2(form.electricityUnits * form.electricityRate)
  const transportTrips = form.units > 0 ? Math.ceil(form.units / 1500) : 0
  const transportCost = round2(transportTrips * form.transportFee)

  // ── Fixed-cost share for this day ──
  // Mirrors the server: every calendar day carries an equal slice
  // (monthly ÷ days in month); this day recovers the slices of every day
  // since the previous production day (off days are carried forward).
  const daysInMonth = report?.days || 30
  const formDay = parseInt(formDate.slice(8), 10)
  const existingRow = report?.rows.find((r) => r.date === formDate)
  const formOpRows = (report?.rows ?? []).filter((r) => r.units > 0)
  const formPrev = Math.max(...formOpRows.filter((r) => parseInt(r.date.slice(8), 10) < formDay).map((r) => parseInt(r.date.slice(8), 10)), 0)
  const coversDays = formDay - formPrev

  function dayShare(monthly: number, day: number) {
    if (!monthly || form.units <= 0) return 0
    const otherRows = formOpRows
    const earlier = otherRows.filter((r) => parseInt(r.date.slice(8), 10) < day)
    const prev = earlier.length > 0 ? Math.max(...earlier.map((r) => parseInt(r.date.slice(8), 10))) : 0
    return Math.round((day - prev) * (monthly / daysInMonth) * 100) / 100
  }

  const rentShare = existingRow ? existingRow.rentShare : dayShare(report?.landRentMonthly || 0, formDay)
  const emiShare = existingRow ? existingRow.emiShare : dayShare(report?.emi.amount || 0, formDay)
  const fixedShare = existingRow ? existingRow.fixedCostsShare : dayShare(report?.fixedCosts?.amount || 0, formDay)

  const dailyTotal = round2(materialCost + electricityCost + form.labourCost + form.otherMaterialCost + transportCost + rentShare + emiShare + fixedShare)
  const costPerUnit = form.units > 0 ? round2(dailyTotal / form.units) : 0
  const labourPerUnit = form.units > 0 ? round2(form.labourCost / form.units) : 0
  const transportPerUnit = form.units > 0 ? round2(transportCost / form.units) : 0

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await upsertProductionCostSheet({
        date: formDate,
        ...form,
        cementBags: effCementBags,
        flyAshTonnes: effFlyAsh,
        stoneDustTonnes: effStoneDust,
        mixMode: form.mixMode,
        mixStoneDhama: mixRecipe?.stoneDhama ?? 0,
        mixFlyAshDhama: mixRecipe?.flyAshDhama ?? 0,
        mixCementKg: mixRecipe?.cementKg ?? 0,
        mixBricksPerCycle: mixRecipe?.bricksPerCycle ?? 0,
      })
      toast.success("Cost sheet saved")
      const sheet = await getProductionCostSheet(formDate)
      setExistingId(sheet?.id || null)
      loadReport(formDate.slice(0, 7))
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to save")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!existingId) return
    try {
      await deleteProductionCostSheet(existingId)
      toast.success("Cost sheet deleted")
      setExistingId(null)
      setForm({ ...emptyForm })
      loadFormData(formDate)
      loadReport(formDate.slice(0, 7))
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to delete")
    }
  }

  async function handleSaveRates() {
    try {
      await saveDefaultRates({
        cementRate: form.cementRate,
        hardenerRate: form.hardenerRate,
        flyAshRate: form.flyAshRate,
        stoneDustRate: form.stoneDustRate,
        electricityRate: form.electricityRate,
      })
      toast.success("Default rates saved")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    }
  }

  async function handleSaveFixed() {
    setSavingFixed(true)
    try {
      await Promise.all([
        saveMonthlyFixedCosts({ emiMonthly: fixedEmi, landRentMonthly: fixedRent }),
        saveFixedCosts(extraFixed),
      ])
      toast.success("Monthly fixed costs saved — shares adjust per operating day")
      loadReport(formDate.slice(0, 7))
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed")
    } finally {
      setSavingFixed(false)
    }
  }

  const materialRows = MATERIALS.map((m) => {
    const qty =
      m.key === "cementBags" ? effCementBags :
      m.key === "flyAshTonnes" ? effFlyAsh :
      m.key === "stoneDustTonnes" ? effStoneDust :
      form[m.key]
    const cost = round2(qty * form[m.rateKey])
    const computed = mixResult !== null && MIX_COMPUTED.includes(m.key)
    return { ...m, qty, cost, computed }
  })

  const modeBadge = (mode: string) => {
    const map: Record<string, { label: string; cls: string }> = {
      RECORDED: { label: "Rec", cls: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" },
      PRESET_1: { label: "12×15", cls: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200" },
      PRESET_2: { label: "11×15", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200" },
      MANUAL: { label: "Manual", cls: "bg-violet-100 text-violet-700 dark:bg-violet-900 dark:text-violet-200" },
    }
    const m = map[mode] || map.RECORDED
    return (
      <span className={`rounded px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-wide ${m.cls}`}>{m.label}</span>
    )
  }

  return (
    <div className="space-y-6">
      {decision && (
        <div key={decisionDay} className={`animate-fade-in-up rounded-xl border p-5 shadow-sm ${verdictBorder(decision.verdict)}`}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${verdictIconBg(decision.verdict)} ${
                  ALERT_VERDICTS.includes(decision.verdict) ? "animate-pulse-glow" : ""
                }`}
              >
                <span className={verdictText(decision.verdict)}>{verdictHeroIcon(decision.verdict)}</span>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex overflow-hidden rounded-lg border border-border text-2xs font-medium">
                    <button
                      type="button"
                      onClick={() => setDecisionDay("today")}
                      className={`px-2 py-1 transition-colors ${decisionDay === "today" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecisionDay("tomorrow")}
                      className={`px-2 py-1 transition-colors ${decisionDay === "tomorrow" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:bg-muted"}`}
                    >
                      Tomorrow
                    </button>
                  </div>
                  <div className="flex overflow-hidden rounded-lg border border-border text-2xs font-medium">
                    <button
                      type="button"
                      onClick={() => setShiftType("DAY")}
                      className={`px-2 py-1 transition-colors ${shiftType === "DAY" ? "bg-amber-500 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                    >
                      <Sun className="inline h-3 w-3 mr-0.5 -mt-0.5" />Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setShiftType("NIGHT")}
                      className={`px-2 py-1 transition-colors ${shiftType === "NIGHT" ? "bg-indigo-600 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                    >
                      <Moon className="inline h-3 w-3 mr-0.5 -mt-0.5" />Night
                    </button>
                  </div>
                  <h2 className="text-sm font-semibold">{decisionDay === "tomorrow" ? "Tomorrow" : "Today"} — {formatDate(decision.date)}</h2>
                </div>
                <p className={`mt-0.5 text-lg font-extrabold uppercase tracking-wide leading-tight ${verdictText(decision.verdict)}`}>
                  {verdictLabel(decision.verdict)}
                </p>
                <p className="text-xs text-muted-foreground">
                  Shift {SHIFT_CONFIGS[shiftType].shiftLabel} · {decision.shiftHours}h production · {SHIFT_CONFIGS[shiftType].breakLabel}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-4">
              {decision.expectedProfit != null && decision.contribution != null && (
                <div className="text-right">
                  <p className="text-2xs text-muted-foreground uppercase tracking-wider">Net profit (after fixed)</p>
                  <p className={`text-lg font-bold tabular-nums ${decision.expectedProfit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"}`}>
                    {decision.expectedProfit >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(decision.expectedProfit))}
                  </p>
                  <p className="text-2xs tabular-nums text-muted-foreground">
                    contribution {decision.contribution >= 0 ? "+" : "−"}
                    {formatCurrency(Math.abs(decision.contribution))} − fixed {formatCurrency(decision.fixedShare)}
                  </p>
                </div>
              )}
              <div className="text-right">
                <p className="text-2xs text-muted-foreground uppercase tracking-wider">Expected bricks</p>
                <p className="text-lg font-bold tabular-nums">{decision.expectedUnits.toLocaleString("en-IN")}</p>
              </div>
            </div>
          </div>

          {(() => {
            const cta = decisionCta(decision)
            const CtaIcon = cta.Icon
            return (
              <div className={`mt-3 flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${verdictBorder(decision.verdict)}`}>
                <CtaIcon className={`h-4 w-4 shrink-0 ${verdictText(decision.verdict)}`} />
                <span>{cta.text}</span>
              </div>
            )
          })()}

          <div className="mt-4">
            <div className="flex items-end justify-between gap-3 mb-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Expected shift utilization</p>
              <p className={`text-2xl font-extrabold tabular-nums leading-none ${verdictText(decision.verdict)}`}>
                {decision.utilization}%
              </p>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all duration-700 ${verdictBar(decision.verdict)}`}
                style={{ width: `${Math.max(0, Math.min(100, decision.utilization))}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-2xs text-muted-foreground">
              <span>0%</span>
              <span>STOP &lt;{decision.bands.stop}%</span>
              <span>borderline {decision.bands.stop}–{decision.bands.bearable - 1}%</span>
              <span>bearable {decision.bands.bearable}–{decision.bands.profit - 1}%</span>
              <span>profitable ≥{decision.bands.profit}%</span>
              <span>100%</span>
            </div>
          </div>

          {!decision.weather.offline && decision.weather.slots.length > 0 && (
            <div className="mt-3">
              <p className="mb-1 text-2xs text-muted-foreground uppercase tracking-wider">
                Hourly rain — shift window · {SHIFT_CONFIGS[shiftType].breakLabel} excluded
              </p>
              <div className="grid grid-cols-4 gap-1 sm:grid-cols-8">
                {decision.weather.slots.map((s) => {
                  const loss = cellLoss(s.mm, s.isBreak)
                  return (
                    <div
                      key={s.hour}
                      title={
                        s.isBreak
                          ? `${SHIFT_CONFIGS[shiftType].breakLabel} — rain here costs nothing`
                          : `${s.hour}:00–${s.hour + 1}:00 · ${s.mm != null ? s.mm + " mm/h" : "no data"}${s.storm ? " · storm" : ""}${loss ? ` · ${loss}` : ""}`
                      }
                      className={`rounded-md border px-1 py-1 text-center transition-transform hover:scale-105 ${
                        s.isBreak
                          ? "border-border bg-muted/40 text-muted-foreground"
                          : s.mm == null
                            ? "border-border bg-muted/40 text-muted-foreground"
                            : s.mm < 1
                              ? "border-emerald-500/30 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
                              : s.mm < 2.5
                                ? "border-amber-500/30 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
                                : "border-red-500/40 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400"
                      }`}
                    >
                      <p className="flex items-center justify-center gap-0.5 text-2xs font-semibold">
                        {cellIcon(s.mm, s.storm, s.isBreak)}
                        {s.isBreak ? "Break" : `${s.hour}:00`}
                      </p>
                      <p className="text-2xs tabular-nums leading-tight">
                        {s.isBreak
                          ? SHIFT_CONFIGS[shiftType].breakLabel.replace("Break ", "")
                          : s.mm == null
                            ? "—"
                            : `${s.mm < 0.05 ? 0 : s.mm} mm/h`}
                        {loss && <span className="ml-0.5 font-bold text-red-600 dark:text-red-400">{loss}</span>}
                      </p>
                      {s.storm && !s.isBreak && (
                        <CloudLightning className="mx-auto h-3 w-3 animate-pulse-glow text-amber-600 dark:text-amber-400" />
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
                <span>
                  {decision.shiftHours}h shift → <span className="font-semibold">{decision.shiftHours - decision.lostHours} usable</span> · {decision.lostHours}h lost
                </span>
                {decision.lostHours > decision.weather.lossHours && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    <Wrench className="h-3 w-3" /> +1h cleanup after speedy rain
                  </span>
                )}
                {decision.lostHours <= 0 && decision.weather.thunderstorm && (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Umbrella className="h-3 w-3" /> storm passes — no hour lost
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            <DecisionChip
              icon={<CloudRain className="h-3.5 w-3.5" />}
              label={
                decision.weather.offline
                  ? "weather offline — assumed neutral"
                  : decision.weather.lossHours <= 0
                    ? decision.weather.thunderstorm
                      ? "storm passes — shift stays workable"
                      : "no rain slows the shift"
                    : decision.weather.heavyRain
                      ? `speedy rain loses ≈${decision.lostHours}h of shift${decision.lostHours > decision.weather.lossHours ? " (+1h cleanup)" : ""}`
                      : `light rain loses ≈${decision.lostHours}h of shift`
              }
            />
            {decision.weather.rainProbMax != null && decision.weather.rainProbMax >= 30 && (
              <DecisionChip label={`rain prob ${decision.weather.rainProbMax}%`} />
            )}
            {decision.weather.windKmhMax != null && decision.weather.windKmhMax >= 25 && (
              <DecisionChip label={`wind ${Math.round(decision.weather.windKmhMax)} km/h`} />
            )}
            {decision.holiday && (
              <DecisionChip icon={<CalendarDays className="h-3.5 w-3.5" />} label={`${decision.holiday} (closed)`} alert />
            )}
            {decision.seasonalityFactor !== 1 && (
              <DecisionChip label={`season ×${decision.seasonalityFactor}`} />
            )}
            <DecisionChip label={`demand ${decision.demand.level} ×${decision.demand.factor}`} />
            {decision.demand.trend === "UP" && (
              <DecisionChip icon={<TrendingUp className="h-3.5 w-3.5" />} label="sales up (14d)" />
            )}
            {decision.demand.trend === "DOWN" && (
              <DecisionChip icon={<TrendingDown className="h-3.5 w-3.5" />} label="sales down (14d)" alert />
            )}
            {decision.demand.stockDays != null && (
              <DecisionChip label={`stock ≈${decision.demand.stockDays}d`} />
            )}
          </div>

          <div className="mt-3 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
            <p className="flex items-center gap-1.5 font-medium text-muted-foreground">
              <Info className="h-3.5 w-3.5" /> Why this decision
            </p>
            {decision.reasons.length > 0 ? (
              <ul className="mt-1 list-inside list-disc space-y-0.5 text-muted-foreground">
                {decision.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted-foreground">No limiting factors — a normal full day.</p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
              {decision.economics.sellingPrice > 0 && (
                <span className="inline-flex items-center gap-1">
                  <PiggyBank className="h-3 w-3" />
                  selling ₹{decision.economics.sellingPrice}/brick
                </span>
              )}
              {decision.economics.variablePerUnit > 0 && (
                <span>variable ~₹{decision.economics.variablePerUnit}/brick</span>
              )}
              {decision.economics.fixedCostPerDay > 0 && (
                <span>fixed ≈₹{decision.economics.fixedCostPerDay}/day (rent + EMI + other)</span>
              )}
              {decision.fixedShare > 0 && (
                <span className="font-semibold text-muted-foreground">this day: ₹{Math.round(decision.fixedShare)}</span>
              )}
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-2xs">
              <TriangleAlert className={`h-3.5 w-3.5 ${decision.confidence === "HIGH" ? "text-emerald-600" : decision.confidence === "MEDIUM" ? "text-amber-600" : "text-red-600"}`} />
              Confidence: <span className="font-semibold">{decision.confidence}</span>
              {decision.confidenceNotes.length > 0 && (
                <span className="text-muted-foreground">— {decision.confidenceNotes.join(" · ")}</span>
              )}
            </p>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 px-3 py-2">
            <StickyNote className="h-4 w-4 text-amber-600 shrink-0" />
            <Input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Owner note — e.g. road repair, labour shortage, site work… (overrides decision)"
              className="h-8 flex-1 min-w-40 border-amber-300/50 bg-background"
            />
            <Select value={noteRisk} onValueChange={(v) => setNoteRisk((v as "NONE" | "CAUTION" | "CLOSE") ?? "NONE")}>
              <SelectTrigger className="h-8 w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">None</SelectItem>
                <SelectItem value="CAUTION">Caution</SelectItem>
                <SelectItem value="CLOSE">Close plant</SelectItem>
              </SelectContent>
            </Select>
            <Button type="button" size="sm" className="h-8" onClick={handleSaveNote} disabled={savingNote}>
              {savingNote ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
              Save note
            </Button>
          </div>
          {decision.note && (
            <p className="mt-1.5 text-2xs text-muted-foreground">
              Active note ({decision.note.riskFlag}): {decision.note.text}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* ─── Daily sheet form ───────────────────── */}
        <div className="min-w-0 lg:col-span-3">
          <form onSubmit={handleSave} className="rounded-xl border bg-card p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/30 p-2">
                  <Factory className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold">Daily Cost Sheet</h2>
                  <p className="text-xs text-muted-foreground">Record any date — today or past</p>
                </div>
              </div>
              <div className="flex items-end gap-2">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Date</label>
                  <Input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} className="w-44" />
                </div>
                {existingId && canWrite && (
                  <AlertDialog>
                    <AlertDialogTrigger render={<Button type="button" variant="outline" size="icon" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>} />
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this cost sheet?</AlertDialogTitle>
                        <AlertDialogDescription>
                          The {formatDate(formDate)} cost sheet will be removed permanently.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </div>

            {todayFactors && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-sky-500/30 bg-sky-50 dark:bg-sky-950/20 px-4 py-2.5 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-sky-700 dark:text-sky-400">
                  <CloudSun className="h-4 w-4" />
                  Today at the plant
                </span>
                {todayFactors.offline ? (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <CloudOff className="h-3.5 w-3.5" /> weather feed offline — neutral factors
                  </span>
                ) : (
                  (() => {
                    const w = todayFactors.weather.find((x) => x.date === todayFactors.today.date)
                    const meta = w ? weatherMeta(w.weathercode) : null
                    const Icon = meta?.Icon ?? Sun
                    const td = decisions.today
                    return (
                      <>
                        {meta && (
                          <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
                            <Icon className="h-3.5 w-3.5" />
                            {meta.label} {w?.tempMax != null && `${Math.round(w.tempMax)}°C`}
                            {w?.rainMm != null && w.rainMm > 0 && ` · ${w.rainMm}mm rain`}
                          </span>
                        )}
                        {td ? (
                          <>
                            <span className={`inline-flex items-center rounded-full px-2 py-0.5 font-bold uppercase tracking-wide text-white ${verdictPill(td.verdict)}`}>
                              {verdictLabel(td.verdict)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              expect ≈
                              <span className="font-semibold">{td.expectedUnits.toLocaleString("en-IN")} bricks</span>
                              <span className="text-muted-foreground">(recent avg {todayFactors.recentAvgDaily.toLocaleString("en-IN")}/day)</span>
                            </span>
                            {td.expectedProfit != null && (
                              <span className={`inline-flex items-center gap-1.5 font-semibold ${td.expectedProfit >= 0 ? "text-emerald-700 dark:text-emerald-500" : "text-red-600"}`}>
                                {td.expectedProfit >= 0 ? "+" : "−"}
                                {formatCurrency(Math.abs(td.expectedProfit))} net profit
                              </span>
                            )}
                            {td.verdict !== "RUN" && (
                              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                see the RUN/CLOSE card above
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1.5">
                              today&apos;s factor
                              <span className="font-semibold">×{todayFactors.today.factor}</span>
                              {todayFactors.today.reasons.length > 0 && (
                                <span className="text-muted-foreground">({todayFactors.today.reasons.join(", ")})</span>
                              )}
                            </span>
                            {todayFactors.recentAvgDaily > 0 && (
                              <span className="inline-flex items-center gap-1.5">
                                expect ≈
                                <span className="font-semibold">{todayFactors.today.expected.toLocaleString("en-IN")} bricks</span>
                                <span className="text-muted-foreground">(recent avg {todayFactors.recentAvgDaily.toLocaleString("en-IN")}/day)</span>
                              </span>
                            )}
                          </>
                        )}
                      </>
                    )
                  })()
                )}
                {todayFactors.today.holiday && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {todayFactors.today.holiday} today — plant likely closed
                  </span>
                )}
                {decisions.tomorrow && decisions.tomorrow.verdict !== "RUN" && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-amber-600">
                    <Umbrella className="h-3.5 w-3.5" />
                    Tomorrow verdict: {verdictLabel(decisions.tomorrow.verdict)}
                    {todayFactors.tomorrow.rainMm != null && ` (~${todayFactors.tomorrow.rainMm}mm rain)`} — see the RUN/CLOSE card above
                  </span>
                )}
              </div>
            )}

            {loading ? (
              <div className="py-12 text-center"><Loader2 className="h-6 w-6 mx-auto animate-spin text-muted-foreground" /></div>
            ) : (
              <>
                {/* ── Mixing mode selector ── */}
                <div className="space-y-2">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <FlaskConical className="h-3.5 w-3.5" />Material Mixing Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {MODES.map((m) => (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => setMode(m.value)}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          form.mixMode === m.value
                            ? m.value === "RECORDED"
                              ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                              : m.value === "PRESET_2"
                                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                                : m.value === "MANUAL"
                                  ? "border-violet-500 bg-violet-50 dark:bg-violet-950/30"
                                  : "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                            : "border-border hover:border-primary/40"
                        }`}
                      >
                        <p className="text-sm font-semibold">{m.label}</p>
                        <p className="text-2xs text-muted-foreground leading-snug mt-0.5">{m.sub}</p>
                      </button>
                    ))}
                  </div>
                  {form.mixMode === "MANUAL" && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 rounded-lg border bg-muted/20 p-2.5">
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-muted-foreground uppercase">Stone (dhama)</label>
                        <Input type="number" min={0} step="0.1" value={form.mixStoneDhama || ""} onChange={(e) => setNum("mixStoneDhama", e.target.value)} className="h-8" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-muted-foreground uppercase">Fly ash (dhama)</label>
                        <Input type="number" min={0} step="0.1" value={form.mixFlyAshDhama || ""} onChange={(e) => setNum("mixFlyAshDhama", e.target.value)} className="h-8" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-muted-foreground uppercase">Cement (kg)</label>
                        <Input type="number" min={0} step="1" value={form.mixCementKg || ""} onChange={(e) => setNum("mixCementKg", e.target.value)} className="h-8" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-muted-foreground uppercase">Bricks/cycle</label>
                        <Input type="number" min={1} step="1" value={form.mixBricksPerCycle || ""} onChange={(e) => setNum("mixBricksPerCycle", e.target.value)} className="h-8" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Units Produced</label>
                    <Input type="number" min={0} value={form.units || ""} placeholder="e.g. 5000" onChange={(e) => setNum("units", e.target.value)} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Notes</label>
                    <Input value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Shift, batch, remarks..." />
                  </div>
                </div>
                {productionCount > 0 && productionCount !== form.units && (
                  <Button type="button" variant="ghost" size="sm" className="h-6 px-1.5 text-2xs text-blue-600 hover:text-blue-700"
                    onClick={() => setForm((f) => ({ ...f, units: productionCount }))}>
                    <ArrowRight className="h-3 w-3 mr-1" />Use production count: {productionCount.toLocaleString()}
                  </Button>
                )}

                {mixResult && (
                  <div className="rounded-lg border bg-blue-50/60 dark:bg-blue-950/20 p-3 text-sm grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <p className="text-2xs text-muted-foreground uppercase">Mixing cycles</p>
                      <p className="font-semibold">{mixResult.cycles}</p>
                    </div>
                    <div>
                      <p className="text-2xs text-muted-foreground uppercase">Stone dust</p>
                      <p className="font-semibold">{mixResult.stoneDhama} dh · {mixResult.stoneTonnes} t</p>
                    </div>
                    <div>
                      <p className="text-2xs text-muted-foreground uppercase">Fly ash</p>
                      <p className="font-semibold">{mixResult.flyAshDhama} dh · {mixResult.flyAshTonnes} t</p>
                    </div>
                    <div>
                      <p className="text-2xs text-muted-foreground uppercase">Cement</p>
                      <p className="font-semibold">{mixResult.cementBags} bags ({mixResult.cementBags * 50} kg)</p>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border overflow-hidden">
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/50">
                        <th className="text-left p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Material</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Consumed</th>
                        <th className="text-center p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground w-28">Rate (₹)</th>
                        <th className="text-right p-2.5 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Cost (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {materialRows.map((m) => (
                        <tr key={m.key} className="border-b last:border-0">
                          <td className="p-2.5">
                            <span className="font-medium">{m.label}</span>
                            {m.hint && <span className="ml-1.5 text-2xs text-muted-foreground">{m.hint}</span>}
                            {m.computed && (
                              <span className="ml-1.5 text-2xs font-semibold text-blue-600 dark:text-blue-400">auto</span>
                            )}
                          </td>
                          <td className="p-2.5 w-28">
                            <div className="flex items-center justify-end gap-1.5">
                              <Input type="number" min={0} step="0.01" value={m.qty || ""} placeholder="0"
                                disabled={m.computed}
                                onChange={(e) => setNum(m.key, e.target.value)} className="h-8 text-right" />
                              <span className="text-2xs text-muted-foreground whitespace-nowrap">{m.unit}</span>
                            </div>
                          </td>
                          <td className="p-2.5">
                            <Input type="number" min={0} step="0.01" value={form[m.rateKey] || ""} placeholder="0"
                              onChange={(e) => setNum(m.rateKey, e.target.value)} className="h-8 text-center" />
                          </td>
                          <td className="p-2.5 text-right font-semibold tabular-nums">{m.cost.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                      <tr className="bg-amber-50/60 dark:bg-amber-950/20">
                        <td className="p-2.5">
                          <span className="font-medium">Transport</span>
                          <span className="ml-1.5 text-2xs text-muted-foreground">1500 bricks / trip</span>
                        </td>
                        <td className="p-2.5 w-28">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="h-8 inline-flex items-center text-sm font-semibold tabular-nums">{transportTrips}</span>
                            <span className="text-2xs text-muted-foreground whitespace-nowrap">trips</span>
                          </div>
                        </td>
                        <td className="p-2.5">
                          <Input type="number" min={0} step="0.01" value={form.transportFee || ""} placeholder="0"
                            onChange={(e) => setNum("transportFee", e.target.value)} className="h-8 text-center" />
                        </td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{transportCost.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                      </tr>
                    </tbody>
                  </table>
                  </div>

                  {/* Mobile stacked material cards */}
                  <div className="sm:hidden divide-y">
                    {materialRows.map((m) => (
                      <div key={m.key} className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium flex items-center gap-1.5">
                            {m.label}
                            {m.hint && <span className="text-2xs text-muted-foreground font-normal">{m.hint}</span>}
                            {m.computed && (
                              <span className="text-2xs font-semibold text-blue-600 dark:text-blue-400">auto</span>
                            )}
                          </span>
                          <span className="text-sm font-semibold tabular-nums">{m.cost.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-2xs font-medium text-muted-foreground uppercase">Consumed</label>
                            <div className="flex items-center gap-1.5">
                              <Input type="number" min={0} step="0.01" value={m.qty || ""} placeholder="0"
                                disabled={m.computed}
                                onChange={(e) => setNum(m.key, e.target.value)} className="h-8 text-right flex-1" />
                              <span className="text-2xs text-muted-foreground whitespace-nowrap shrink-0">{m.unit}</span>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label className="text-2xs font-medium text-muted-foreground uppercase">Rate (₹)</label>
                            <Input type="number" min={0} step="0.01" value={form[m.rateKey] || ""} placeholder="0"
                              onChange={(e) => setNum(m.rateKey, e.target.value)} className="h-8 text-center" />
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="p-3 space-y-2 bg-amber-50/60 dark:bg-amber-950/20">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">
                          Transport
                          <span className="ml-1.5 text-2xs text-muted-foreground font-normal">1500 bricks / trip</span>
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-amber-700">{transportCost.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-2xs font-medium text-muted-foreground uppercase">Trips</label>
                          <div className="flex items-center gap-1.5">
                            <span className="h-8 flex-1 inline-flex items-center justify-end text-sm font-semibold tabular-nums">{transportTrips}</span>
                            <span className="text-2xs text-muted-foreground whitespace-nowrap shrink-0">trips</span>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-2xs font-medium text-muted-foreground uppercase">Rate (₹)</label>
                          <Input type="number" min={0} step="0.01" value={form.transportFee || ""} placeholder="0"
                            onChange={(e) => setNum("transportFee", e.target.value)} className="h-8 text-center" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="button" variant="outline" size="sm" onClick={handleSaveRates}>
                    <Save className="h-3.5 w-3.5 mr-1.5" />Save rates as defaults
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Rate per brick (₹)</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input type="number" min={0} step="0.01" value={labourRatePerBrick || ""} placeholder="0"
                      className="sm:max-w-[120px]"
                      onChange={(e) => {
                        const rate = parseFloat(e.target.value) || 0
                        setLabourRatePerBrick(rate)
                        saveLabourRatePerBrick(rate)
                        if (rate > 0 && form.units > 0) {
                          setForm((f) => ({ ...f, labourCost: Math.round(rate * f.units * 100) / 100 }))
                        }
                      }} />
                    {labourRatePerBrick > 0 && form.units > 0 && (
                      <span className="text-xs text-muted-foreground self-center">
                        = {formatCurrency(labourRatePerBrick)} × {form.units.toLocaleString("en-IN")} bricks
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Labour Cost (₹)</label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input type="number" min={0} step="0.01" value={form.labourCost || ""} placeholder="0" className="sm:flex-1"
                        onChange={(e) => setNum("labourCost", e.target.value)} />
                      <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={useAttendance} disabled={labourSuggestion <= 0}>
                        <Users className="h-3.5 w-3.5 mr-1.5" />Use attendance
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Other Material Cost (₹)</label>
                    <Input type="number" min={0} step="0.01" value={form.otherMaterialCost || ""} placeholder="Fuel, oil, etc." onChange={(e) => setNum("otherMaterialCost", e.target.value)} />
                  </div>
                </div>
                {labourSuggestion > 0 && (
                  <p className="text-2xs text-muted-foreground">Suggested from {formatDate(formDate)} attendance: {formatCurrency(labourSuggestion)}</p>
                )}

                <div className="rounded-lg bg-muted/30 p-4 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Materials (cement + hardener + fly ash + stone dust)</span>
                    <span className="font-medium">{formatCurrency(materialCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Electricity ({form.electricityUnits} units × {formatCurrency(form.electricityRate)})</span>
                    <span className="font-medium">{formatCurrency(electricityCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Labour</span>
                    <span className="font-medium">{formatCurrency(form.labourCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Other material</span>
                    <span className="font-medium">{formatCurrency(form.otherMaterialCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Transport ({transportTrips} trips × {formatCurrency(form.transportFee)}/1500 bricks)</span>
                    <span className="font-medium text-amber-700">{formatCurrency(transportCost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Land rent share ({formatCurrency(report?.landRentMonthly || 0)}/mo — operating-day share)
                      {report?.rent.source === "EXPECTED" && <span className="text-2xs text-amber-600"> (expected)</span>}
                      {report?.rent.source === "SETTING" && <span className="text-2xs text-blue-600"> (setting)</span>}
                    </span>
                    <span className="font-medium">{formatCurrency(rentShare)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      EMI share ({formatCurrency(report?.emi.amount || 0)}/mo — operating-day share)
                      {report?.emi.source === "EXPECTED" && <span className="text-2xs text-amber-600"> (expected)</span>}
                      {report?.emi.source === "SETTING" && <span className="text-2xs text-blue-600"> (setting)</span>}
                    </span>
                    <span className="font-medium">{formatCurrency(emiShare)}</span>
                  </div>
                  {report?.fixedCosts && report.fixedCosts.amount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Extra fixed share ({formatCurrency(report.fixedCosts.amount)}/mo — operating-day share)
                      </span>
                      <span className="font-medium">{formatCurrency(fixedShare)}</span>
                    </div>
                  )}
                  <p className="text-2xs text-muted-foreground -mt-1">
                    Adjusting share: every calendar day carries monthly ÷ days in month (EMI ÷ 31, rent ÷ 31, …). A production day recovers the cost of every day since the last production day — off days are carried forward, never cancelled. The month&apos;s final production day recovers the leftover, so the month totals exactly.
                  </p>
                  {form.units > 0 && !existingRow && coversDays > 0 && (
                    <p className="text-2xs text-amber-700 -mt-1">
                      Covers days {formPrev + 1}–{formDay} — {coversDays - 1} off day{coversDays - 1 === 1 ? "" : "s"} carried forward
                    </p>
                  )}
                  <div className="flex justify-between items-center rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2">
                    <span className="font-semibold text-emerald-800">Total daily cost</span>
                    <span className="text-xl font-bold text-emerald-700">{formatCurrency(dailyTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Cost per unit ({form.units || 0} units)</span>
                    <span className="font-bold">{formatCurrency(costPerUnit)}</span>
                  </div>
                  <div className="rounded-lg border bg-card px-3 py-2 space-y-1 text-2xs">
                    <p className="text-2xs font-medium uppercase tracking-wider text-muted-foreground">Per-unit breakdown</p>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Cement</span>
                      <span className="font-semibold">{formatCurrency(form.units > 0 ? round2((effCementBags * form.cementRate) / form.units) : 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Hardener</span>
                      <span className="font-semibold">{formatCurrency(form.units > 0 ? round2((form.hardenerKg * form.hardenerRate) / form.units) : 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fly ash</span>
                      <span className="font-semibold">{formatCurrency(form.units > 0 ? round2((effFlyAsh * form.flyAshRate) / form.units) : 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Stone dust</span>
                      <span className="font-semibold">{formatCurrency(form.units > 0 ? round2((effStoneDust * form.stoneDustRate) / form.units) : 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Electricity</span>
                      <span className="font-semibold">{formatCurrency(form.units > 0 ? round2((form.electricityUnits * form.electricityRate) / form.units) : 0)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Labour</span>
                      <span className="font-semibold text-amber-700">{formatCurrency(labourPerUnit)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Transport</span>
                      <span className="font-semibold text-amber-700">{formatCurrency(transportPerUnit)}</span>
                    </div>
                  </div>
                </div>

                <Button type="submit" disabled={saving} className="w-full bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-600 shadow-sm">
                  {saving ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Saving...</> : <><Save className="h-4 w-4 mr-2" />{existingId ? "Update" : "Save"} Cost Sheet</>}
                </Button>
              </>
            )}
          </form>
        </div>

        {/* ─── Month summary ──────────────────────── */}
        <div className="min-w-0 lg:col-span-2 space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2">
                <Settings2 className="h-4 w-4" />Monthly Fixed Costs
              </CardTitle>
              <Button size="sm" variant="outline" onClick={handleSaveFixed} disabled={savingFixed}>
                {savingFixed ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Save className="h-3.5 w-3.5 mr-1.5" />}
                Save
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-2xs font-medium text-muted-foreground uppercase flex items-center gap-1">
                    <PiggyBank className="h-3 w-3" />EMI / month
                  </label>
                  <Input type="number" min={0} step="0.01" value={fixedEmi || ""} onChange={(e) => setFixedEmi(parseFloat(e.target.value) || 0)} />
                  <p className="text-2xs text-muted-foreground">
                    {report?.emi.source === "PAID" ? "Actual Bank EMI expense" : report?.emi.source === "EXPECTED" ? "Expected Bank EMI" : report?.emi.source === "SETTING" ? "From setting (fallback)" : "No EMI configured"}
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-2xs font-medium text-muted-foreground uppercase flex items-center gap-1">
                    <Landmark className="h-3 w-3" />Land rent / month
                  </label>
                  <Input type="number" min={0} step="0.01" value={fixedRent || ""} onChange={(e) => setFixedRent(parseFloat(e.target.value) || 0)} />
                  <p className="text-2xs text-muted-foreground">
                    {report?.rent.source === "PAID" ? "Actual Land Rent expense" : report?.rent.source === "EXPECTED" ? "Expected expense" : report?.rent.source === "SETTING" ? "From setting (fallback)" : "No rent configured"}
                  </p>
                </div>
              </div>
              <div className="rounded-lg border bg-muted/20 p-2.5 space-y-2">
                <p className="text-2xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                  <Wrench className="h-3 w-3" />Extra fixed costs / month
                </p>
                {extraFixed.length === 0 && (
                  <p className="text-2xs text-muted-foreground">None added — e.g. generator maintenance, watchman, insurance…</p>
                )}
                {extraFixed.map((f, idx) => (
                  <div key={f.id || `new-${idx}`} className="grid grid-cols-[1fr_88px_auto] gap-2 items-center">
                    <Input value={f.name} placeholder="Name (e.g. Generator maint.)"
                      onChange={(e) => setExtraFixed((l) => l.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} />
                    <Input type="number" min={0} step="0.01" value={f.monthlyAmount || ""} placeholder="0"
                      onChange={(e) => setExtraFixed((l) => l.map((x, i) => (i === idx ? { ...x, monthlyAmount: parseFloat(e.target.value) || 0 } : x)))} />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive"
                      onClick={() => setExtraFixed((l) => l.filter((_, i) => i !== idx))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="h-7 text-2xs"
                  onClick={() => setExtraFixed((l) => [...l, { name: "", monthlyAmount: 0 }])}>
                  <Plus className="h-3 w-3 mr-1" />Add extra cost
                </Button>
              </div>
              <p className="text-2xs text-muted-foreground">
                Spread only over days the plant operated — each calendar day carries monthly ÷ days in month, and every production day recovers the days since the last production day (off days carried forward). The month&apos;s final production day recovers the leftover so the month totals exactly.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2"><Calculator className="h-4 w-4" />Monthly Overview — {reportMonth}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!report ? (
                <div className="py-8 text-center"><Loader2 className="h-5 w-5 mx-auto animate-spin text-muted-foreground" /></div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Units produced</p>
                      <p className="text-lg font-bold">{report.totals.units.toLocaleString()}</p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Cost per unit</p>
                      <p className="text-lg font-bold text-emerald-700">{formatCurrency(report.totals.costPerUnit)}</p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Landmark className="h-3 w-3" />Land rent {report.rent.source === "EXPECTED" ? "(expected)" : report.rent.source === "SETTING" ? "(setting)" : report.rent.source === "PAID" ? "paid" : ""}
                      </p>
                      <p className="text-lg font-bold">{formatCurrency(report.landRentMonthly)}/mo</p>
                      {report.rent.pending > 0 && (
                        <p className="text-2xs text-muted-foreground">{formatCurrency(report.rent.pending)} pending — lands on the month&apos;s final production day</p>
                      )}
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <PiggyBank className="h-3 w-3" />EMI {report.emi.source === "EXPECTED" ? "(expected)" : report.emi.source === "SETTING" ? "(setting)" : report.emi.source === "PAID" ? "paid" : ""}
                      </p>
                      <p className="text-lg font-bold">{formatCurrency(report.emi.amount)}</p>
                      {report.emi.pending > 0 && (
                        <p className="text-2xs text-muted-foreground">{formatCurrency(report.emi.pending)} pending — lands on the month&apos;s final production day</p>
                      )}
                    </div>
                    {report.fixedCosts.amount > 0 && (
                      <div className="rounded-lg border p-3">
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Wrench className="h-3 w-3" />Extra fixed
                        </p>
                        <p className="text-lg font-bold">{formatCurrency(report.fixedCosts.amount)}/mo</p>
                        {report.fixedCosts.pending > 0 && (
                          <p className="text-2xs text-muted-foreground">{formatCurrency(report.fixedCosts.pending)} pending — lands on the month&apos;s final production day</p>
                        )}
                      </div>
                    )}
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Transport ({report.totals.transportTrips} trips)</p>
                      <p className="text-lg font-bold text-amber-700">{formatCurrency(report.totals.transportCost)}</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 flex justify-between items-center">
                    <span className="text-sm font-semibold text-emerald-800">Month total cost</span>
                    <span className="text-xl font-bold text-emerald-700">{formatCurrency(report.totals.dailyTotal)}</span>
                  </div>
                  <p className="text-2xs text-muted-foreground">
                    {report.days} days in month · {report.workingDayCount} working days (excl. Sundays{report.shutdownCount > 0 ? ` + ${report.shutdownCount} shutdown` : ""}) · {report.rows.length} sheet{report.rows.length === 1 ? "" : "s"} · EMI+rent+extra fixed spread over {report.rows.filter((r) => r.units > 0).length} operating day{report.rows.filter((r) => r.units > 0).length === 1 ? "" : "s"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm flex items-center gap-2"><Calculator className="h-4 w-4" />Monthly Report</CardTitle>
              <Button
                size="sm"
                variant="outline"
                disabled={!report}
                onClick={() =>
                  report &&
                  downloadCsv(
                    `production_cost_${reportMonth}.csv`,
                    ["Date", "Mode", "Units", "Mix cycles", "Cement", "Hardener", "Fly ash", "Stone dust", "Electricity", "Materials", "Labour", "Transport", "Cem ₹/u", "Har ₹/u", "Fly ₹/u", "Stone ₹/u", "Elec ₹/u", "Lab ₹/u", "Trn ₹/u", "Other", "Rent share", "EMI share", "Extra fixed share", "Total", "Cost/unit"],
                    report.rows.map((r) => [r.date, r.mix.mode, r.units, r.mix.cycles, r.cement.cost, r.hardener.cost, r.flyAsh.cost, r.stoneDust.cost, r.electricity.cost, r.materialCost, r.labourCost, r.transportCost, r.cementPerUnit, r.hardenerPerUnit, r.flyAshPerUnit, r.stoneDustPerUnit, r.electricityPerUnit, r.labourPerUnit, r.transportPerUnit, r.otherMaterialCost, r.rentShare, r.emiShare, r.fixedCostsShare, r.dailyTotal, r.costPerUnit])
                  )
                }
              >
                <Download className="h-4 w-4 mr-2" />CSV
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input type="month" value={reportMonth} onChange={(e) => setReportMonth(e.target.value)} className="w-44" />
              {reportLoading || !report ? (
                <div className="py-8 text-center"><Loader2 className="h-5 w-5 mx-auto animate-spin text-muted-foreground" /></div>
              ) : report.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">No cost sheets recorded for this month</p>
              ) : (
                <div className="rounded-lg border overflow-hidden">
                  <div className="max-h-72 overflow-y-auto">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-muted/50">
                        <tr>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-left">Date</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-center">Mix</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Units</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Material</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Labour</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Trnsp</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">₹/unit breakdown</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Rent+EMI+Ext</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">Total</th>
                          <th className="p-2 text-2xs font-semibold uppercase tracking-wider text-muted-foreground text-right">₹/unit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.rows.map((r) => (
                          <tr key={r.id} className="border-t">
                            <td className="p-2 whitespace-nowrap text-muted-foreground text-xs">{formatDate(r.date)}</td>
                            <td className="p-2 text-center">{modeBadge(r.mix.mode)}</td>
                            <td className="p-2 text-right font-medium">{r.units.toLocaleString()}</td>
                            <td className="p-2 text-right">{formatCurrency(r.materialCost)}</td>
                            <td className="p-2 text-right">{formatCurrency(r.labourCost)}</td>
                            <td className="p-2 text-right text-amber-700">{formatCurrency(r.transportCost)}</td>
                            <td className="p-2 text-right">
                              <div className="text-right text-2xs leading-4 whitespace-nowrap">
                                <span className="text-muted-foreground">Cem</span> <b>{formatCurrency(r.cementPerUnit)}</b>
                                <span className="text-muted-foreground"> · Har</span> <b>{formatCurrency(r.hardenerPerUnit)}</b>
                                <span className="text-muted-foreground"> · Fly</span> <b>{formatCurrency(r.flyAshPerUnit)}</b>
                                <span className="text-muted-foreground"> · Stone</span> <b>{formatCurrency(r.stoneDustPerUnit)}</b>
                                <span className="text-muted-foreground"> · Elec</span> <b>{formatCurrency(r.electricityPerUnit)}</b>
                                <span className="text-muted-foreground"> · Lab</span> <b className="text-amber-700">{formatCurrency(r.labourPerUnit)}</b>
                                <span className="text-muted-foreground"> · Trn</span> <b className="text-amber-700">{formatCurrency(r.transportPerUnit)}</b>
                              </div>
                            </td>
                            <td className="p-2 text-right text-xs text-muted-foreground">{formatCurrency(r.rentShare + r.emiShare + r.fixedCostsShare)}</td>
                            <td className="p-2 text-right font-semibold">{formatCurrency(r.dailyTotal)}</td>
                            <td className="p-2 text-right text-emerald-700 font-semibold">{formatCurrency(r.costPerUnit)}</td>
                          </tr>
                        ))}
                        <tr className="border-t bg-muted/50 font-semibold">
                          <td className="p-2">TOTAL</td>
                          <td className="p-2 text-center"><SlidersHorizontal className="h-3 w-3 inline text-muted-foreground" /></td>
                          <td className="p-2 text-right">{report.totals.units.toLocaleString()}</td>
                          <td className="p-2 text-right">{formatCurrency(report.totals.materialCost)}</td>
                          <td className="p-2 text-right">{formatCurrency(report.totals.labourCost)}</td>
                          <td className="p-2 text-right text-amber-700">{formatCurrency(report.totals.transportCost)}</td>
                          <td className="p-2 text-right">
                            <div className="text-right text-2xs leading-4 whitespace-nowrap">
                              <span className="text-muted-foreground">Cem</span> <b>{formatCurrency(report.totals.cementPerUnit)}</b>
                              <span className="text-muted-foreground"> · Har</span> <b>{formatCurrency(report.totals.hardenerPerUnit)}</b>
                              <span className="text-muted-foreground"> · Fly</span> <b>{formatCurrency(report.totals.flyAshPerUnit)}</b>
                              <span className="text-muted-foreground"> · Stone</span> <b>{formatCurrency(report.totals.stoneDustPerUnit)}</b>
                              <span className="text-muted-foreground"> · Elec</span> <b>{formatCurrency(report.totals.electricityPerUnit)}</b>
                              <span className="text-muted-foreground"> · Lab</span> <b className="text-amber-700">{formatCurrency(report.totals.labourPerUnit)}</b>
                              <span className="text-muted-foreground"> · Trn</span> <b className="text-amber-700">{formatCurrency(report.totals.transportPerUnit)}</b>
                            </div>
                          </td>
                          <td className="p-2 text-right">{formatCurrency(report.totals.rentShare + report.totals.emiShare + report.totals.fixedCostsShare)}</td>
                          <td className="p-2 text-right">{formatCurrency(report.totals.dailyTotal)}</td>
                          <td className="p-2 text-right text-emerald-700">{formatCurrency(report.totals.costPerUnit)}</td>
                        </tr>
                      </tbody>
                    </table>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
