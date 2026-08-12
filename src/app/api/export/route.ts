import { prisma } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import JSZip from "jszip"

function csvEscape(val: unknown): string {
  const s = String(val ?? "")
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\n")
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session || (session.user.role !== "owner" && session.user.role !== "accountant")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const exportType = req.nextUrl.searchParams.get("type") || "gst-return"
  const month = parseInt(req.nextUrl.searchParams.get("month") || String(new Date().getMonth() + 1))
  const year = parseInt(req.nextUrl.searchParams.get("year") || String(new Date().getFullYear()))

  const startDate = new Date(year, month - 1, 1)
  const endDate = new Date(year, month, 0, 23, 59, 59)

  const zip = new JSZip()

  async function getGstSales() {
    const invoices = await prisma.invoice.findMany({
      where: {
        type: "GST",
        status: { not: "CANCELLED" },
        date: { gte: startDate, lte: endDate },
      },
      include: { customer: true },
      orderBy: { date: "asc" },
    })
    const headers = ["Invoice #", "Date", "Customer", "GSTIN", "Qty", "Rate", "Subtotal", "CGST", "SGST", "IGST", "Grand Total"]
    const rows = invoices.map((inv) => [
      inv.invoiceNumber,
      inv.date.toISOString().split("T")[0],
      inv.customer.companyName || "",
      inv.customer.gstin || "",
      inv.quantity,
      inv.rate,
      inv.subtotal,
      inv.cgst,
      inv.sgst,
      inv.igst,
      inv.grandTotal,
    ])
    return toCsv(headers, rows)
  }

  async function getGstr1() {
    const invoices = await prisma.invoice.findMany({
      where: {
        type: "GST",
        status: { not: "CANCELLED" },
        date: { gte: startDate, lte: endDate },
      },
      include: { customer: true },
      orderBy: { date: "asc" },
    })
    const headers = [
      "GSTIN of Recipient",
      "Invoice Number",
      "Invoice Date",
      "Invoice Value",
      "Place of Supply",
      "Rate",
      "Taxable Value",
      "CGST",
      "SGST",
      "IGST",
      "Total Tax",
    ]
    const rows = invoices.map((inv) => {
      const totalGst = inv.cgst + inv.sgst + inv.igst
      const rate = inv.subtotal > 0 ? Math.round((totalGst / inv.subtotal) * 100) : 0
      return [
        inv.customer.gstin || "",
        inv.invoiceNumber,
        inv.date.toISOString().split("T")[0],
        inv.grandTotal,
        inv.customer.state || "",
        rate,
        inv.subtotal,
        inv.cgst || 0,
        inv.sgst || 0,
        inv.igst || 0,
        totalGst,
      ]
    })
    return toCsv(headers, rows)
  }

  async function getGstr3b() {
    const [gstCollected, gstPaid, totalExpenses, gstInvoices] = await Promise.all([
      prisma.invoice.aggregate({
        where: {
          type: "GST",
          status: { not: "CANCELLED" },
          date: { gte: startDate, lte: endDate },
        },
        _sum: { cgst: true, sgst: true, igst: true, grandTotal: true, subtotal: true },
      }),
      prisma.expense.aggregate({
        where: {
          category: "GST_PURCHASE",
          date: { gte: startDate, lte: endDate },
        },
        _sum: { gstAmount: true, amount: true, cgst: true, sgst: true, igst: true },
      }),
      prisma.expense.aggregate({
        where: {
          date: { gte: startDate, lte: endDate },
        },
        _sum: { amount: true },
      }),
      prisma.invoice.count({
        where: {
          type: "GST",
          status: { not: "CANCELLED" },
          date: { gte: startDate, lte: endDate },
        },
      }),
    ])

    const outputCgst = gstCollected._sum.cgst || 0
    const outputSgst = gstCollected._sum.sgst || 0
    const outputIgst = gstCollected._sum.igst || 0
    const inputGstSplit = (gstPaid._sum.cgst || 0) + (gstPaid._sum.sgst || 0) + (gstPaid._sum.igst || 0)
    const inputGstTotal = inputGstSplit || (gstPaid._sum.gstAmount || 0)
    const totalTaxableOutward = gstCollected._sum.subtotal || 0
    const totalOutwardSupply = gstCollected._sum.grandTotal || 0
    const totalTaxableInward = gstPaid._sum.amount || 0

    const headers = ["Section", "Description", "Value"]
    const rows: unknown[][] = [
      ["3.1(a)", "Outward Taxable Supplies (Other than Reverse Charge)", totalOutwardSupply],
      ["3.1(b)", "Outward Taxable Supplies (Reverse Charge)", 0],
      ["4(A)", "ITC Available (Import of Goods)", 0],
      ["4(D)", "ITC Available (Inward Supplies from Unregistered)", 0],
      ["", "", ""],
      ["5.1", "Total ITC Claimed", inputGstTotal],
      ["", "", ""],
      ["6.1", "Output CGST", outputCgst],
      ["6.2", "Output SGST", outputSgst],
      ["6.3", "Output IGST", outputIgst],
      ["", "", ""],
      ["7.1", "Input CGST (Eligible ITC)", gstPaid._sum.cgst || 0],
      ["7.2", "Input SGST (Eligible ITC)", gstPaid._sum.sgst || 0],
      ["7.3", "Input IGST (Eligible ITC)", gstPaid._sum.igst || 0],
      ["", "", ""],
      ["", "Net Tax Payable (Output - Input)", Math.max(outputCgst + outputSgst + outputIgst - inputGstTotal, 0)],
      ["", "GST Invoices Count", gstInvoices],
      ["", "GST Purchase Count", await prisma.expense.count({ where: { category: "GST_PURCHASE", date: { gte: startDate, lte: endDate } } })],
    ]
    return toCsv(headers, rows)
  }

  async function getGstPurchases() {
    const expenses = await prisma.expense.findMany({
      where: {
        category: "GST_PURCHASE",
        date: { gte: startDate, lte: endDate },
      },
      orderBy: { date: "asc" },
    })
    const headers = ["Date", "Vendor", "Amount", "GST Amount", "Description", "Payment Mode"]
    const rows = expenses.map((e) => [
      e.date.toISOString().split("T")[0],
      e.vendorName || "",
      e.amount,
      e.gstAmount,
      e.description || "",
      e.paymentMode,
    ])
    return toCsv(headers, rows)
  }

  async function getAllSales() {
    const invoices = await prisma.invoice.findMany({
      where: {
        status: { not: "CANCELLED" },
        date: { gte: startDate, lte: endDate },
      },
      include: { customer: true },
      orderBy: { date: "asc" },
    })
    const headers = ["Invoice #", "Date", "Type", "Customer", "GSTIN", "Qty", "Rate", "Subtotal", "Grand Total", "Payment Status"]
    const rows = invoices.map((inv) => [
      inv.invoiceNumber,
      inv.date.toISOString().split("T")[0],
      inv.type,
      inv.customer.companyName || "",
      inv.customer.gstin || "",
      inv.quantity,
      inv.rate,
      inv.subtotal,
      inv.grandTotal,
      inv.paymentStatus,
    ])
    return toCsv(headers, rows)
  }

  async function getAllExpenses() {
    const expenses = await prisma.expense.findMany({
      where: {
        date: { gte: startDate, lte: endDate },
      },
      orderBy: { date: "asc" },
    })
    const headers = ["Date", "Category", "Vendor", "Amount", "GST Amount", "Description", "Payment Mode"]
    const rows = expenses.map((e) => [
      e.date.toISOString().split("T")[0],
      e.category,
      e.vendorName || "",
      e.amount,
      e.gstAmount,
      e.description || "",
      e.paymentMode,
    ])
    return toCsv(headers, rows)
  }

  try {
    if (exportType === "gstr1") {
      zip.file("gstr1_b2b.csv", await getGstr1())
    } else if (exportType === "gstr3b") {
      zip.file("gstr3b_summary.csv", await getGstr3b())
    } else if (exportType === "gst-return") {
      zip.file("all_sales.csv", await getAllSales())
    } else if (exportType === "all-expenses") {
      zip.file("all_expenses.csv", await getAllExpenses())
    } else {
      zip.file("all_sales.csv", await getAllSales())
      zip.file("all_expenses.csv", await getAllExpenses())
    }

    const blob = await zip.generateAsync({ type: "blob" })

    const monthName = new Date(year, month - 1).toLocaleString("en-US", { month: "short" })
    const filename = `${exportType}_${monthName}_${year}.zip`

    return new NextResponse(blob, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: "Export failed" }, { status: 500 })
  }
}
