import { prisma } from "@/lib/db"
import { NextResponse } from "next/server"
import { createElement } from "react"
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer"
import { parseTemplate } from "@/lib/invoice-template"
import { numberToWords } from "@/components/invoice/invoice-blocks"
import { downloadFileAsBuffer } from "@/lib/supabase-storage"

function makeStyles() {
  return StyleSheet.create({
    page: {
      fontFamily: "Helvetica",
      fontSize: 8.5,
      color: "#1a1a1a",
      padding: "20 24",
      lineHeight: 1.4,
    },

    /* header */
    header: { textAlign: "center", borderBottomWidth: 2, borderBottomColor: "#1a1a1a", paddingBottom: 4, marginBottom: 5 },
    companyName: { fontSize: 18, fontWeight: "bold", letterSpacing: 0.5, textAlign: "center", marginBottom: 8 },
    brand: { fontSize: 9, color: "#555", marginTop: 1 },
    colTitle: { fontSize: 7.5, fontWeight: "bold", marginBottom: 2, color: "#1a1a1a", textTransform: "uppercase", letterSpacing: 0.5 },
    address: { fontSize: 8, color: "#444", marginTop: 1 },
    contactRow: { flexDirection: "row", justifyContent: "center", fontSize: 7.5, color: "#444", marginTop: 2 },

    /* title */
    titleWrap: { textAlign: "center", marginVertical: 4 },
    titleBox: { fontSize: 11, fontWeight: "bold", borderWidth: 1.5, borderColor: "#1a1a1a", padding: "2 14", letterSpacing: 1.5, alignSelf: "center" },
    titleGst: { backgroundColor: "#1a1a1a", color: "#ffffff" },

    /* details */
    detailsRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 5, fontSize: 8.5 },
    detailsLeft: { width: "55%" },
    detailsRight: { width: "40%", textAlign: "right" },
    label: { color: "#666", fontSize: 7.5 },
    value: { color: "#1a1a1a", fontWeight: "500" },
    detailLine: { marginBottom: 1 },

    /* table */
    table: { width: "100%", marginTop: 4, marginBottom: 4 },
    tableHeader: { flexDirection: "row", backgroundColor: "#f8f8f8", borderTopWidth: 1.5, borderTopColor: "#1a1a1a", borderBottomWidth: 1, borderBottomColor: "#ddd", fontWeight: "bold", fontSize: 7.5 },
    tableRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#eee" },
    tableLastRow: { flexDirection: "row", borderBottomWidth: 1.5, borderBottomColor: "#1a1a1a" },
    cell: { padding: "2.5 4", fontSize: 8.5 },
    cellNo: { width: "5%", textAlign: "center" },
    cellProduct: { width: "52%" },
    cellQty: { width: "8%", textAlign: "center" },
    cellRate: { width: "16%", textAlign: "right" },
    cellAmount: { width: "16%", textAlign: "right" },
    hsn: { fontSize: 7, color: "#666" },

    /* bottom row: extra + totals */
    bottomRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, marginBottom: 4, gap: 10 },
    extraCol: { flex: 1 },
    extraLine: { fontSize: 8, marginBottom: 1 },
    wordsLine: { fontSize: 8, marginTop: 2, marginBottom: 1 },
    totalsCol: { width: 180 },
    totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 1.5, fontSize: 8.5 },
    grandRow: { flexDirection: "row", justifyContent: "space-between", fontWeight: "bold", fontSize: 10, borderTopWidth: 1.5, borderTopColor: "#1a1a1a", paddingTop: 3, marginTop: 2 },

    /* pay info */
    payInfo: { flexDirection: "row", gap: 10, marginTop: 3, marginBottom: 3, fontSize: 8 },
    bankCol: { flex: 1 },
    upiImg: { maxWidth: 60, maxHeight: 60, marginTop: 2, borderWidth: 0.5, borderColor: "#ddd" },

    /* terms */
    terms: { marginTop: 3 },
    termsTitle: { fontSize: 7.5, fontWeight: "bold", color: "#444", marginBottom: 1 },
    termsBody: { fontSize: 7, color: "#555", lineHeight: 1.35 },

    /* signature - customer */
    custSig: { textAlign: "right", marginTop: 8 },
    sigImg: { maxWidth: 110, maxHeight: 35, alignSelf: "flex-end", marginBottom: 3 },
    signatoryLine: { fontSize: 8.5, fontWeight: "bold", borderTopWidth: 0.5, borderTopColor: "#ccc", paddingTop: 3, marginTop: 14 },
    sigLabel: { fontSize: 7, color: "#666", marginTop: 1 },
    stampImg: { maxWidth: 70, maxHeight: 70, alignSelf: "flex-end", marginTop: 4 },

    /* signature - driver */
    driverSig: { marginTop: 8 },
    driverTitle: { fontSize: 8, fontWeight: "bold", color: "#444", borderTopWidth: 0.5, borderTopStyle: "dashed", borderTopColor: "#bbb", paddingTop: 4, marginBottom: 5 },
    sigField: { flexDirection: "row", alignItems: "center", marginBottom: 10, fontSize: 8 },
    sigFieldLabel: { width: 70, fontWeight: "500", color: "#333" },
    sigLine: { flex: 1, borderBottomWidth: 0.5, borderBottomColor: "#aaa" },

    /* copy badge */
    copyBadge: { position: "absolute", top: 10, right: 14, fontSize: 7, fontWeight: "bold", letterSpacing: 1, color: "#555", borderWidth: 0.5, borderColor: "#aaa", padding: "1 5" },
    cutLine: { position: "absolute", top: 0, borderLeftWidth: 0.5, borderLeftStyle: "dashed", borderLeftColor: "#aaa" },
  })
}

function fmt(n: number) {
  return "Rs. " + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

async function readImg(src: string | undefined): Promise<Buffer | undefined> {
  if (!src) return undefined
  // Supabase URL — download via fetch
  if (src.startsWith("http")) {
    return (await downloadFileAsBuffer(src)) || undefined
  }
  // Local fallback (dev)
  if (src.startsWith("/uploads/")) {
    try {
      const { readFileSync } = await import("fs")
      const pathMod = await import("path")
      return readFileSync(pathMod.join(process.cwd(), "public", src.replace(/^\//, "")))
    } catch { return undefined }
  }
  return undefined
}

function wrapAddress(text: string, maxLen = 30): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ""
  for (const w of words) {
    if (current && (current.length + 1 + w.length) > maxLen) {
      lines.push(current)
      current = w
    } else {
      current = current ? current + " " + w : w
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : [""]
}

async function buildHalf(invoice: any, settings: Record<string, string>, s: ReturnType<typeof makeStyles>, copy: "customer" | "driver") {
  const th = createElement
  const companyName = settings.companyName || "VISHNU ENTERPRISE"
  const brandName = settings.brandName || ""
  const address = settings.address || ""
  const phone = settings.phone || ""
  const email = settings.email || ""
  const gstin = settings.gstin || ""
  const terms = settings.termsAndConditions || ""
  const signatory = settings.authorisedSignatory || "For VISHNU ENTERPRISE"
  const bankDetails = settings.bankDetails || ""
  const nonGstDocType = settings.nonGstDocumentType || "Delivery Challan"
  const isGst = invoice.type === "GST"
  const cgstRate = settings.gstCgstRate || "6"
  const sgstRate = settings.gstSgstRate || "6"
  const igstRate = settings.gstIgstRate || "12"

  const L = (label: string, val: string) => th(Text, { style: s.detailLine }, th(Text, { style: s.label }, label), th(Text, { style: s.value }, val))

  // header
  const hdr: any[] = [th(Text, { style: s.companyName }, companyName)]

  // two-column header: left = address, right = phones + email
  const leftHdr: any[] = [th(Text, { key: "addr-title", style: s.colTitle }, "Address")]
  if (address) {
    wrapAddress(address).forEach((line, i) => {
      leftHdr.push(th(Text, { key: "addr-" + i, style: s.detailLine }, line))
    })
  }

  const rightHdr: any[] = [th(Text, { key: "contact-title", style: s.colTitle }, "Contact")]
  if (phone) {
    phone.split(/[,]+/).forEach((p, i) => {
      rightHdr.push(th(Text, { key: "ph-" + i, style: s.detailLine }, "Ph: " + p.trim()))
    })
  }
  if (email) rightHdr.push(th(Text, { key: "email", style: s.detailLine }, "Email: " + email))
  if (isGst && gstin) rightHdr.push(th(Text, { key: "gstin", style: s.detailLine }, "GSTIN: " + gstin))

  if (leftHdr.length || rightHdr.length) {
    hdr.push(th(View, { style: { flexDirection: "row", justifyContent: "space-between", marginTop: 3, fontSize: 7.5, color: "#444" }, key: "hdr-cols" },
      th(View, { style: { flex: 1, alignItems: "flex-start" } }, ...leftHdr),
      th(View, { style: { flex: 1, alignItems: "flex-end" } }, ...rightHdr),
    ))
  }

  // details
  const left: any[] = [
    L(isGst ? "Invoice No: " : "Challan No: ", invoice.invoiceNumber),
    L("Date: ", fmtDate(invoice.date)),
    L("Buyer: ", invoice.customer.companyName),
  ]
  if (isGst && invoice.customer.gstin) left.push(L("GSTIN: ", invoice.customer.gstin))
  if (invoice.customer.billingAddress) left.push(L("Address: ", invoice.customer.billingAddress))
  if (invoice.customer.state) left.push(L("State: ", invoice.customer.state))

  const right: any[] = []
  if (invoice.vehicle) right.push(L("Vehicle: ", invoice.vehicle.regNumber))
  if (invoice.dispatchDate) right.push(L("Dispatch: ", fmtDate(invoice.dispatchDate) + (invoice.dispatchTime ? " " + invoice.dispatchTime : "")))
  if (invoice.deliveryAddress) right.push(L("Delivery: ", invoice.deliveryAddress))
  if (invoice.customer.phone) right.push(L("Buyer Ph: ", invoice.customer.phone))

  // items
  const rows = invoice.items.map((item: any, i: number) => {
    const isLast = i === invoice.items.length - 1
    const rowStyle = isLast ? s.tableLastRow : s.tableRow
    return th(View, { key: item.id, style: rowStyle },
      th(Text, { style: [s.cell, s.cellNo] }, String(i + 1)),
      th(Text, { style: [s.cell, s.cellProduct] },
        item.product.name,
        item.product.hsnCode ? th(Text, { style: s.hsn }, " (HSN: " + item.product.hsnCode + ")") : null,
      ),
      th(Text, { style: [s.cell, s.cellQty] }, String(item.quantity)),
      th(Text, { style: [s.cell, s.cellRate] }, fmt(item.rate)),
      th(Text, { style: [s.cell, s.cellAmount] }, fmt(item.amount)),
    )
  })

  // totals
  const tots: any[] = [
    th(View, { key: "sub", style: s.totalRow }, th(Text, null, "Subtotal"), th(Text, null, fmt(invoice.subtotal))),
  ]
  if (invoice.loadingCharges > 0) tots.push(th(View, { key: "load", style: s.totalRow }, th(Text, null, "Loading Charges"), th(Text, null, fmt(invoice.loadingCharges))))
  if (invoice.transportCharges > 0) tots.push(th(View, { key: "trn", style: s.totalRow }, th(Text, null, "Transport Charges"), th(Text, null, fmt(invoice.transportCharges))))
  if (invoice.discount > 0) tots.push(th(View, { key: "disc", style: s.totalRow }, th(Text, null, "Discount"), th(Text, null, "-" + fmt(invoice.discount))))
  if (isGst && invoice.cgst > 0) tots.push(th(View, { key: "cgst", style: s.totalRow }, th(Text, null, "CGST @ " + cgstRate + "%"), th(Text, null, fmt(invoice.cgst))))
  if (isGst && invoice.sgst > 0) tots.push(th(View, { key: "sgst", style: s.totalRow }, th(Text, null, "SGST @ " + sgstRate + "%"), th(Text, null, fmt(invoice.sgst))))
  if (isGst && invoice.igst > 0) tots.push(th(View, { key: "igst", style: s.totalRow }, th(Text, null, "IGST @ " + igstRate + "%"), th(Text, null, fmt(invoice.igst))))
  tots.push(th(View, { key: "grand", style: s.grandRow }, th(Text, null, "Grand Total"), th(Text, null, fmt(invoice.grandTotal))))

  // extra
  const extra: any[] = [
    th(Text, { key: "pay", style: s.extraLine }, th(Text, { style: s.label }, "Payment: "), invoice.paymentStatus, th(Text, { style: s.label }, " | "), invoice.paymentMode),
    th(Text, { key: "words", style: s.wordsLine }, th(Text, { style: s.label }, "Amount in Words: "), numberToWords(invoice.grandTotal)),
  ]
  if (invoice.remarks) extra.push(th(Text, { key: "rem", style: s.extraLine }, th(Text, { style: s.label }, "Remarks: "), invoice.remarks))

  // bank / upi
  const upiImg = await readImg(settings.upiQr)
  const payInfoChildren: any[] = []
  if (bankDetails) payInfoChildren.push(th(View, { key: "bank", style: s.bankCol }, th(Text, { style: s.label }, "Bank: "), th(Text, null, bankDetails)))
  if (upiImg) payInfoChildren.push(th(View, { key: "upi" }, th(Text, { style: s.label }, "UPI QR"), th(Image, { src: upiImg, style: s.upiImg })))

  // terms
  const termsNode = terms ? th(View, { style: s.terms }, th(Text, { style: s.termsTitle }, "Terms & Conditions:"), th(Text, { style: s.termsBody }, terms)) : null

  // signature
  const sigImg = await readImg(settings.signatureImage)
  const stampImg = await readImg(settings.stampImage)
  let sigNode: any
  if (copy === "driver") {
    sigNode = th(View, { style: s.driverSig },
      th(Text, { style: s.driverTitle }, "Receiver's Acknowledgement"),
      th(View, { style: s.sigField }, th(Text, { style: s.sigFieldLabel }, "Signature:"), th(View, { style: s.sigLine })),
      th(View, { style: s.sigField }, th(Text, { style: s.sigFieldLabel }, "Name:"), th(View, { style: s.sigLine })),
      th(View, { style: s.sigField }, th(Text, { style: s.sigFieldLabel }, "Date:"), th(View, { style: s.sigLine })),
    )
  } else {
    sigNode = th(View, { style: s.custSig },
      sigImg ? th(Image, { src: sigImg, style: s.sigImg }) : null,
      th(Text, { style: s.signatoryLine }, signatory),
      th(Text, { style: s.sigLabel }, "Authorised Signatory"),
      stampImg ? th(Image, { src: stampImg, style: s.stampImg }) : null,
    )
  }

  const title = isGst ? "TAX INVOICE" : nonGstDocType.toUpperCase()

  return [
    th(View, { style: s.header, key: "hdr" }, ...hdr),
    th(View, { style: s.titleWrap, key: "title" },
      th(Text, { style: isGst ? [s.titleBox, s.titleGst] : s.titleBox }, title),
    ),
    th(View, { style: s.detailsRow, key: "det" },
      th(View, { style: s.detailsLeft }, ...left),
      th(View, { style: s.detailsRight }, ...right),
    ),
    th(View, { style: s.table, key: "tbl" },
      th(View, { style: s.tableHeader, key: "th" },
        th(Text, { style: [s.cell, s.cellNo] }, "#"),
        th(Text, { style: [s.cell, s.cellProduct] }, "Description of Goods"),
        th(Text, { style: [s.cell, s.cellQty] }, "Qty"),
        th(Text, { style: [s.cell, s.cellRate] }, "Rate (₹/pc)"),
        th(Text, { style: [s.cell, s.cellAmount] }, "Amount"),
      ),
      ...rows,
    ),
    th(View, { style: s.bottomRow, key: "bot" },
      th(View, { style: s.extraCol }, ...extra),
      th(View, { style: s.totalsCol }, ...tots),
    ),
    payInfoChildren.length ? th(View, { style: s.payInfo, key: "pay" }, ...payInfoChildren) : null,
    termsNode,
    sigNode,
  ]
}

async function renderPdf(invoice: any, settings: Record<string, string>) {
  const template = parseTemplate(settings.invoiceTemplate)
  const s = makeStyles()
  const th = createElement
  const companyName = settings.companyName || "VISHNU ENTERPRISE"

  const nodes = await buildHalf(invoice, settings, s, "customer")

  return renderToBuffer(
    th(Document, { title: invoice.customer.companyName + " - " + invoice.invoiceNumber, author: companyName },
      th(Page, {
        size: "A4",
        style: s.page,
      }, ...nodes),
    ),
  )
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { customer: true, vehicle: true, items: { include: { product: true } } },
    })
    if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 })

    const settings = await prisma.companySetting.findMany()
    const settingsMap: Record<string, string> = {}
    for (const s of settings) settingsMap[s.key] = s.value

    const pdfBuffer = await renderPdf(invoice as any, settingsMap)
    return new NextResponse(new Uint8Array(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoice.invoiceNumber}.pdf"`,
      },
    })
  } catch (error) {
    console.error("PDF generation failed:", error)
    return NextResponse.json({ error: "Failed to generate PDF" }, { status: 500 })
  }
}
