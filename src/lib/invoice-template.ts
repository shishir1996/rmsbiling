export type InvoiceBlockId =
  | "header"
  | "title"
  | "details"
  | "items"
  | "totals"
  | "extra"
  | "terms"
  | "signature"
  | "bank"
  | "upi"

export type InvoiceBlock = {
  id: InvoiceBlockId
  visible: boolean
  x: number
  y: number
  w: number
}

export type InvoiceTemplate = {
  orientation: "landscape" | "portrait"
  copies: "both" | "single"
  cutLine: boolean
  accent: string
  fontSize: number
  blocks: InvoiceBlock[]
}

/** Half-page dimensions in mm. Each copy occupies one half-page. */
export const CANVAS: Record<"landscape" | "portrait", { w: number; h: number }> = {
  landscape: { w: 148.5, h: 210 },
  portrait: { w: 210, h: 297 },
}

/** Half-page dimensions in PDF points (1mm = 2.8346pt). */
export function pdfHalfPt(orientation: "landscape" | "portrait") {
  const c = CANVAS[orientation]
  return { pw: Math.round(c.w * 2.834645669 * 100) / 100, ph: Math.round(c.h * 2.834645669 * 100) / 100 }
}

export const BLOCK_IDS: InvoiceBlockId[] = [
  "header",
  "title",
  "details",
  "items",
  "totals",
  "extra",
  "terms",
  "signature",
  "bank",
  "upi",
]

export const INVOICE_BLOCK_LABELS: Record<InvoiceBlockId, string> = {
  header: "Company header",
  title: "Document title",
  details: "Customer & vehicle details",
  items: "Items table",
  totals: "Totals & GST",
  extra: "Payment & amount in words",
  terms: "Terms & conditions",
  signature: "Signature & stamp",
  bank: "Bank details",
  upi: "UPI QR code",
}

const BLOCK_DEFAULTS: Record<InvoiceBlockId, Omit<InvoiceBlock, "id">> = {
  header:    { visible: true,  x: 0.03, y: 0.02, w: 0.94 },
  title:     { visible: true,  x: 0.03, y: 0.14, w: 0.94 },
  details:   { visible: true,  x: 0.03, y: 0.19, w: 0.94 },
  items:     { visible: true,  x: 0.03, y: 0.34, w: 0.94 },
  totals:    { visible: true,  x: 0.55, y: 0.70, w: 0.42 },
  extra:     { visible: true,  x: 0.03, y: 0.78, w: 0.94 },
  terms:     { visible: true,  x: 0.03, y: 0.87, w: 0.50 },
  signature: { visible: true,  x: 0.55, y: 0.87, w: 0.42 },
  bank:      { visible: true,  x: 0.03, y: 0.93, w: 0.50 },
  upi:       { visible: true,  x: 0.55, y: 0.93, w: 0.30 },
}

export function defaultTemplate(): InvoiceTemplate {
  return {
    orientation: "landscape",
    copies: "both",
    cutLine: true,
    accent: "#1a1a1a",
    fontSize: 1,
    blocks: BLOCK_IDS.map((id) => ({ id, ...BLOCK_DEFAULTS[id] })),
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

export function parseTemplate(raw: string | undefined | null): InvoiceTemplate {
  const d = defaultTemplate()
  if (!raw) return d
  try {
    const j = JSON.parse(raw)
    const blocks: InvoiceBlock[] = BLOCK_IDS.map((id) => {
      const src = Array.isArray(j.blocks) ? j.blocks.find((b: any) => b?.id === id) : undefined
      const def = BLOCK_DEFAULTS[id]
      if (!src) return { id, ...def }
      return {
        id,
        visible: typeof src.visible === "boolean" ? src.visible : def.visible,
        x: typeof src.x === "number" ? clamp(src.x, 0, 0.95) : def.x,
        y: typeof src.y === "number" ? clamp(src.y, 0, 0.98) : def.y,
        w: typeof src.w === "number" ? clamp(src.w, 0.05, 1) : def.w,
      }
    })
    return {
      orientation: j.orientation === "portrait" ? "portrait" : "landscape",
      copies: j.copies === "single" ? "single" : "both",
      cutLine: typeof j.cutLine === "boolean" ? j.cutLine : d.cutLine,
      accent: typeof j.accent === "string" && /^#[0-9a-fA-F]{6}$/.test(j.accent) ? j.accent : d.accent,
      fontSize: typeof j.fontSize === "number" ? clamp(j.fontSize, 0.8, 1.3) : 1,
      blocks,
    }
  } catch {
    return d
  }
}

export function serializeTemplate(t: InvoiceTemplate): string {
  return JSON.stringify({
    ...t,
    blocks: t.blocks.map((b) => ({
      id: b.id,
      visible: b.visible,
      x: Math.round(b.x * 10000) / 10000,
      y: Math.round(b.y * 10000) / 10000,
      w: Math.round(b.w * 10000) / 10000,
    })),
  })
}

/** Convert block fractional coords to mm values for the half-page canvas. */
export function blockPx(t: InvoiceTemplate, b: InvoiceBlock) {
  const c = CANVAS[t.orientation]
  return {
    left: Math.round(b.x * c.w * 10) / 10,
    top: Math.round(b.y * c.h * 10) / 10,
    width: Math.round(b.w * c.w * 10) / 10,
  }
}
