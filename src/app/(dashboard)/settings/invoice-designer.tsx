"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { getSettings, updateSetting } from "@/actions/settings"
import {
  CANVAS,
  INVOICE_BLOCK_LABELS,
  BLOCK_IDS,
  blockPx,
  defaultTemplate,
  parseTemplate,
  serializeTemplate,
  type InvoiceBlock,
  type InvoiceTemplate,
} from "@/lib/invoice-template"
import { InvoiceStyles, InvoiceBlockContent, type InvoiceLike } from "@/components/invoice/invoice-blocks"

const ACCENT_PRESETS = ["#1a1a1a", "#2563eb", "#0f766e", "#b91c1c", "#a16207", "#7c3aed", "#be185d", "#374151"]

const SAMPLE_INVOICE: InvoiceLike = {
  invoiceNumber: "VE-2026-0042",
  date: new Date(),
  type: "GST",
  cgst: 1143.18,
  sgst: 1143.18,
  igst: 0,
  subtotal: 38106,
  loadingCharges: 0,
  transportCharges: 2400,
  discount: 0,
  grandTotal: 42792.36,
  paymentStatus: "PAID",
  paymentMode: "UPI",
  remarks: "Site delivery — Hirak Road, Baliapur",
  customer: {
    companyName: "M/S Baliapur Constructions",
    gstin: "20ABCDE1234F1Z5",
    billingAddress: "Hirak Road, Baliapur, Dhanbad",
    state: "Jharkhand",
    phone: "9876543210",
    email: "baliapur.constructions@gmail.com",
  },
  vehicle: { regNumber: "JH10 AB 1234" },
  dispatchDate: new Date(),
  dispatchTime: "10:30 AM",
  deliveryAddress: "Kola Kushma, Baliapur",
  items: [
    { id: "s1", quantity: 5000, rate: 6.34, amount: 31700, product: { name: "RMS Fly Ash Brick", hsnCode: "6904" } },
    { id: "s2", quantity: 1000, rate: 6.4, amount: 6406, product: { name: "RMS Fly Ash Brick", hsnCode: "6904" } },
  ],
}

const FONT_SIZES = [
  { value: 0.9, label: "Small" },
  { value: 1, label: "Normal" },
  { value: 1.1, label: "Large" },
]

export function InvoiceDesigner({ canWrite }: { canWrite: boolean }) {
  const [template, setTemplate] = useState<InvoiceTemplate>(defaultTemplate)
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const canvasRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ id: string; mode: "move" | "resize"; startX: number; startY: number; ox: number; oy: number; ow: number } | null>(null)
  const [scale, setScale] = useState(0.6)

  const canvas = CANVAS[template.orientation]

  useLayoutEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const compute = () => {
      const w = el.clientWidth
      setScale(Math.min(1, (w - 8) / canvas.w))
    }
    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(el)
    return () => ro.disconnect()
  }, [canvas.w])

  useEffect(() => {
    getSettings().then((s) => {
      setSettings(s)
      setTemplate(parseTemplate(s.invoiceTemplate))
    })
  }, [])

  const updateBlock = useCallback((id: string, patch: Partial<InvoiceBlock>) => {
    setTemplate((t) => ({
      ...t,
      blocks: t.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }))
  }, [])

  function onPointerDown(e: React.PointerEvent, block: InvoiceBlock, mode: "move" | "resize") {
    if (!canWrite) return
    e.preventDefault()
    e.stopPropagation()
    const p = blockPx(template, block)
    dragRef.current = { id: block.id, mode, startX: e.clientX, startY: e.clientY, ox: p.left, oy: p.top, ow: p.width }
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    const dx = (e.clientX - drag.startX) / scale
    const dy = (e.clientY - drag.startY) / scale
    if (drag.mode === "resize") {
      const w = Math.max(20, Math.min(canvas.w, drag.ow + dx))
      updateBlock(drag.id, { w: Math.round((w / canvas.w) * 10000) / 10000 })
    } else {
      const x = Math.max(0, Math.min(canvas.w - drag.ow, drag.ox + dx))
      const y = Math.max(0, Math.min(canvas.h - 20, drag.oy + dy))
      updateBlock(drag.id, { x: Math.round((x / canvas.w) * 10000) / 10000, y: Math.round((y / canvas.h) * 10000) / 10000 })
    }
  }

  function onPointerUp() {
    dragRef.current = null
  }

  async function handleSave() {
    setSaving(true)
    try {
      await updateSetting("invoiceTemplate", serializeTemplate(template))
      toast.success("Invoice template saved — print & PDF now use it")
    } catch (error: any) {
      toast.error(error.message || "Failed to save template")
    } finally {
      setSaving(false)
    }
  }

  const visibleBlocks = template.blocks.filter((b) => b.visible)

  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm">
      <h2 className="text-sm font-semibold">Invoice Designer</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Drag blocks on the preview to move them, drag a right edge to resize. Applies to browser print and PDF export.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[280px_1fr]">
        {/* ── Controls ── */}
        <div className="space-y-4 rounded-lg border bg-muted/20 p-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-2xs font-medium text-muted-foreground uppercase">Page</label>
              <select
                className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                value={template.orientation}
                onChange={(e) => setTemplate((t) => ({ ...t, orientation: e.target.value as InvoiceTemplate["orientation"] }))}
              >
                <option value="landscape">A4 landscape (2 halves)</option>
                <option value="portrait">A4 portrait</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-2xs font-medium text-muted-foreground uppercase">Copies</label>
              <select
                className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                value={template.copies}
                onChange={(e) => setTemplate((t) => ({ ...t, copies: e.target.value as InvoiceTemplate["copies"] }))}
              >
                <option value="both">Customer + driver</option>
                <option value="single">Single copy</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={template.cutLine}
              onChange={(e) => setTemplate((t) => ({ ...t, cutLine: e.target.checked }))}
            />
            Show cut line between copies
          </label>

          <div className="space-y-1">
            <label className="text-2xs font-medium text-muted-foreground uppercase">Accent color</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTemplate((t) => ({ ...t, accent: c }))}
                  className={`h-6 w-6 rounded-full border ${template.accent === c ? "ring-2 ring-primary ring-offset-1" : "border-border"}`}
                  style={{ background: c }}
                  aria-label={`accent ${c}`}
                />
              ))}
              <input
                type="color"
                value={template.accent}
                onChange={(e) => setTemplate((t) => ({ ...t, accent: e.target.value }))}
                className="h-6 w-8 cursor-pointer rounded border bg-transparent p-0"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-2xs font-medium text-muted-foreground uppercase">Font size</label>
            <select
              className="h-8 w-full rounded-md border bg-background px-2 text-xs"
              value={template.fontSize}
              onChange={(e) => setTemplate((t) => ({ ...t, fontSize: parseFloat(e.target.value) }))}
            >
              {FONT_SIZES.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-2xs font-medium text-muted-foreground uppercase">Blocks — click to select, toggle to show/hide</label>
            <div className="space-y-1">
              {template.blocks.map((b) => (
                <div
                  key={b.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1 text-xs transition-colors ${
                    selected === b.id ? "border-primary bg-primary/10" : "border-border bg-card"
                  }`}
                  onClick={() => setSelected(b.id)}
                >
                  <input
                    type="checkbox"
                    checked={b.visible}
                    onChange={(e) => updateBlock(b.id, { visible: e.target.checked })}
                    onClick={(e) => e.stopPropagation()}
                  />
                  <span className="flex-1">{INVOICE_BLOCK_LABELS[b.id]}</span>
                  <span className="text-2xs text-muted-foreground tabular-nums">
                    {Math.round(b.x * 100)}%,{Math.round(b.y * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button type="button" size="sm" className="flex-1" onClick={handleSave} disabled={saving || !canWrite}>
              {saving ? "Saving…" : "Save template"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTemplate(defaultTemplate())}
              disabled={!canWrite}
            >
              Reset
            </Button>
          </div>
          {!canWrite && <p className="text-2xs text-muted-foreground">You need settings write permission to edit.</p>}
        </div>

        {/* ── Canvas preview ── */}
        <div ref={canvasRef} className="min-w-0 overflow-x-auto rounded-lg border bg-slate-100 dark:bg-slate-900 p-2">
          <div
            className="inv-doc relative mx-auto"
            style={{
              width: canvas.w * scale,
              height: canvas.h * scale,
              "--inv-accent": template.accent,
              "--inv-fs": template.fontSize,
            } as React.CSSProperties}
          >
            <div
              className="relative"
              style={{ width: canvas.w, height: canvas.h, transform: `scale(${scale})`, transformOrigin: "top left" }}
              onPointerDown={() => setSelected(null)}
            >
              <InvoiceStyles />
              {visibleBlocks.map((b) => {
                const p = blockPx(template, b)
                const isSel = selected === b.id
                return (
                  <div
                    key={b.id}
                    className={`inv-block absolute bg-white shadow-sm ${isSel ? "ring-2 ring-primary" : ""}`}
                    style={{ left: p.left, top: p.top, width: p.width, cursor: canWrite ? "move" : "default", touchAction: "none" }}
                    onPointerDown={(e) => onPointerDown(e, b, "move")}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelected(b.id)
                    }}
                  >
                    <InvoiceBlockContent id={b.id} invoice={SAMPLE_INVOICE} settings={settings} />
                    {isSel && canWrite && (
                      <div
                        className="absolute -right-1 top-0 h-full w-2 cursor-ew-resize bg-primary/60"
                        onPointerDown={(e) => onPointerDown(e, b, "resize")}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                      />
                    )}
                    {isSel && (
                      <span className="absolute -top-5 left-0 z-10 rounded bg-primary px-1.5 py-0.5 text-2xs font-medium text-primary-foreground">
                        {INVOICE_BLOCK_LABELS[b.id]}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
