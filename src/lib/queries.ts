import { prisma } from "@/lib/db"

export async function getLowStockProducts() {
  const products = await prisma.product.findMany({
    where: { minStockLevel: { gt: 0 } },
    orderBy: { currentStock: "asc" },
  })
  return products.filter((p) => p.currentStock <= p.minStockLevel)
}

export async function getDashboardStats() {
  const now = new Date()
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    todaySales,
    monthSales,
    totalCustomers,
    gstCustomers,
    nonGstCustomers,
    todayInvoices,
    monthInvoices,
    totalInvoices,
    outstanding,
  ] = await Promise.all([
    prisma.invoice.aggregate({
      where: {
        date: { gte: startOfDay },
        status: { not: "CANCELLED" },
      },
      _sum: { grandTotal: true },
    }),
    prisma.invoice.aggregate({
      where: {
        date: { gte: startOfMonth },
        status: { not: "CANCELLED" },
      },
      _sum: { grandTotal: true },
    }),
    prisma.customer.count(),
    prisma.customer.count({ where: { type: "GST" } }),
    prisma.customer.count({ where: { type: "NON_GST" } }),
    prisma.invoice.count({
      where: {
        date: { gte: startOfDay },
        status: { not: "CANCELLED" },
      },
    }),
    prisma.invoice.count({
      where: {
        date: { gte: startOfMonth },
        status: { not: "CANCELLED" },
      },
    }),
    prisma.invoice.count({ where: { status: { not: "CANCELLED" } } }),
    prisma.invoice.aggregate({
      where: {
        paymentStatus: { in: ["PENDING", "PARTIAL"] },
        status: { not: "CANCELLED" },
      },
      _sum: { grandTotal: true },
    }),
  ])

  return {
    todaySales: todaySales._sum.grandTotal || 0,
    monthSales: monthSales._sum.grandTotal || 0,
    totalCustomers,
    gstCustomers,
    nonGstCustomers,
    todayDispatch: todayInvoices,
    monthDispatch: monthInvoices,
    totalInvoices,
    outstanding: outstanding._sum.grandTotal || 0,
  }
}

export async function getMonthlySales(year: number) {
  const sales = await prisma.invoice.groupBy({
    by: ["date"],
    where: {
      date: {
        gte: new Date(year, 0, 1),
        lte: new Date(year, 11, 31, 23, 59, 59),
      },
      status: { not: "CANCELLED" },
    },
    _sum: { grandTotal: true },
  })

  const monthly: number[] = Array(12).fill(0)
  for (const s of sales) {
    const month = new Date(s.date).getMonth()
    monthly[month] += s._sum.grandTotal || 0
  }

  return monthly.map((total, i) => ({
    month: new Date(year, i).toLocaleString("default", { month: "short" }),
    total: Math.round(total * 100) / 100,
  }))
}

export async function getGstVsNonGst() {
  const [gst, nonGst] = await Promise.all([
    prisma.invoice.aggregate({
      where: { type: "GST", status: { not: "CANCELLED" } },
      _sum: { grandTotal: true },
    }),
    prisma.invoice.aggregate({
      where: { type: "NON_GST", status: { not: "CANCELLED" } },
      _sum: { grandTotal: true },
    }),
  ])

  return {
    gst: Math.round((gst._sum.grandTotal || 0) * 100) / 100,
    nonGst: Math.round((nonGst._sum.grandTotal || 0) * 100) / 100,
  }
}

export async function getTopCustomers(limit = 5) {
  const invoices = await prisma.invoice.groupBy({
    by: ["customerId"],
    where: { status: { not: "CANCELLED" } },
    _sum: { grandTotal: true },
    orderBy: { _sum: { grandTotal: "desc" } },
    take: limit,
  })

  const customerIds = invoices.map((i) => i.customerId)
  const customers = await prisma.customer.findMany({
    where: { id: { in: customerIds } },
    select: { id: true, companyName: true },
  })

  const customerMap = new Map(customers.map((c) => [c.id, c.companyName]))

  return invoices.map((i) => ({
    name: customerMap.get(i.customerId) || "Unknown",
    total: Math.round((i._sum.grandTotal || 0) * 100) / 100,
  }))
}

export async function getVehicleUsage() {
  const vehicles = await prisma.vehicle.findMany({
    where: { status: "ACTIVE" },
    select: {
      id: true,
      regNumber: true,
      _count: { select: { invoices: true } },
    },
    orderBy: { invoices: { _count: "desc" } },
    take: 10,
  })

  return vehicles.map((v) => ({
    name: v.regNumber,
    trips: v._count.invoices,
  }))
}

export async function getRecentInvoices(limit = 10) {
  return prisma.invoice.findMany({
    where: { status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      customer: { select: { companyName: true } },
      vehicle: { select: { regNumber: true } },
    },
  })
}

export async function getProfitData(startDate: Date, endDate: Date) {
  const [revenue, expenses, gstCollected, gstPaid] = await Promise.all([
    prisma.invoice.aggregate({
      where: {
        date: { gte: startDate, lte: endDate },
        status: { not: "CANCELLED" },
      },
      _sum: { grandTotal: true },
    }),
    prisma.expense.aggregate({
      where: {
        date: { gte: startDate, lte: endDate },
      },
      _sum: { amount: true },
    }),
    prisma.invoice.aggregate({
      where: {
        type: "GST",
        date: { gte: startDate, lte: endDate },
        status: { not: "CANCELLED" },
      },
      _sum: { cgst: true, sgst: true, igst: true },
    }),
    prisma.expense.aggregate({
      where: {
        date: { gte: startDate, lte: endDate },
        OR: [
          { expenseCategoryId: null, category: "GST_PURCHASE" },
          { categoryRel: { gstEligible: true } },
        ],
      },
      _sum: { gstAmount: true, cgst: true, sgst: true, igst: true },
    }),
  ])

  const totalRevenue = revenue._sum.grandTotal || 0
  const totalExpenses = expenses._sum.amount || 0
  const outputGst =
    (gstCollected._sum.cgst || 0) +
    (gstCollected._sum.sgst || 0) +
    (gstCollected._sum.igst || 0)
  const inputGstSplit =
    (gstPaid._sum.cgst || 0) + (gstPaid._sum.sgst || 0) + (gstPaid._sum.igst || 0)
  const inputGst = inputGstSplit || (gstPaid._sum.gstAmount || 0)
  const netGst = outputGst - inputGst
  const netProfit = totalRevenue - totalExpenses
  const profitAfterTax = netProfit - Math.max(netGst, 0)

  return {
    revenue: Math.round(totalRevenue * 100) / 100,
    expenses: Math.round(totalExpenses * 100) / 100,
    gstCollected: Math.round(outputGst * 100) / 100,
    gstPaid: Math.round(inputGst * 100) / 100,
    netGst: Math.round(netGst * 100) / 100,
    netProfit: Math.round(netProfit * 100) / 100,
    profitAfterTax: Math.round(profitAfterTax * 100) / 100,
  }
}

export async function getGstLedger(month?: string, year?: string) {
  const y = year ? parseInt(year) : new Date().getFullYear()
  const m = month ? parseInt(month) - 1 : new Date().getMonth()

  const startDate = new Date(y, m, 1)
  const endDate = new Date(y, m + 1, 0, 23, 59, 59)

  const [outputInvoices, inputExpenses] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        type: "GST",
        status: { not: "CANCELLED" },
        date: { gte: startDate, lte: endDate },
      },
      include: {
        customer: { select: { companyName: true, gstin: true } },
      },
      orderBy: { date: "desc" },
    }),
    prisma.expense.findMany({
      where: {
        date: { gte: startDate, lte: endDate },
        OR: [
          { expenseCategoryId: null, category: "GST_PURCHASE" },
          { categoryRel: { gstEligible: true } },
        ],
      },
      orderBy: { date: "desc" },
    }),
  ])

  const summary = {
    outputGst: 0,
    inputGst: 0,
    taxableOutput: 0,
    taxableInput: 0,
    invoiceCount: outputInvoices.length,
    expenseCount: inputExpenses.length,
  }

  for (const inv of outputInvoices) {
    const gst = (inv.cgst || 0) + (inv.sgst || 0) + (inv.igst || 0)
    summary.outputGst += gst
    summary.taxableOutput += inv.subtotal
  }

  for (const exp of inputExpenses) {
    const splitGst = (exp.cgst || 0) + (exp.sgst || 0) + (exp.igst || 0)
    summary.inputGst += splitGst || (exp.gstAmount || 0)
    summary.taxableInput += exp.amount
  }

  const netGst = summary.outputGst - summary.inputGst

  return {
    summary: {
      outputGst: Math.round(summary.outputGst * 100) / 100,
      inputGst: Math.round(summary.inputGst * 100) / 100,
      netGst: Math.round(netGst * 100) / 100,
      taxableOutput: Math.round(summary.taxableOutput * 100) / 100,
      taxableInput: Math.round(summary.taxableInput * 100) / 100,
      invoiceCount: summary.invoiceCount,
      expenseCount: summary.expenseCount,
    },
    outputInvoices: outputInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      date: inv.date,
      customerName: inv.customer.companyName,
      customerGstin: inv.customer.gstin,
      taxableValue: inv.subtotal,
      cgst: inv.cgst || 0,
      sgst: inv.sgst || 0,
      igst: inv.igst || 0,
      totalGst: (inv.cgst || 0) + (inv.sgst || 0) + (inv.igst || 0),
      grandTotal: inv.grandTotal,
    })),
    inputExpenses: inputExpenses.map((exp) => {
      const splitGst = (exp.cgst || 0) + (exp.sgst || 0) + (exp.igst || 0)
      const gstTotal = splitGst || (exp.gstAmount || 0)
      return {
        id: exp.id,
        date: exp.date,
        vendorName: exp.vendorName,
        description: exp.description,
        taxableValue: exp.amount,
        cgst: exp.cgst || 0,
        sgst: exp.sgst || 0,
        igst: exp.igst || 0,
        gstAmount: gstTotal,
        totalAmount: (exp.amount || 0) + gstTotal,
      }
    }),
  }
}

export async function getHsnSummary(month?: string, year?: string) {
  const y = year ? parseInt(year) : new Date().getFullYear()
  const m = month ? parseInt(month) - 1 : new Date().getMonth()

  const startDate = new Date(y, m, 1)
  const endDate = new Date(y, m + 1, 0, 23, 59, 59)

  const invoices = await prisma.invoice.findMany({
    where: {
      type: "GST",
      status: { not: "CANCELLED" },
      date: { gte: startDate, lte: endDate },
    },
    include: {
      items: {
        include: { product: { select: { hsnCode: true, name: true } } },
      },
    },
    orderBy: { date: "desc" },
  })

  const hsnMap = new Map<string, {
    hsnCode: string
    productName: string
    quantity: number
    taxableValue: number
    cgst: number
    sgst: number
    igst: number
    totalGst: number
  }>()

  for (const inv of invoices) {
    for (const item of inv.items) {
      const hsn = item.product.hsnCode || "OTHER"
      const entry = hsnMap.get(hsn) || {
        hsnCode: hsn,
        productName: item.product.name,
        quantity: 0,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalGst: 0,
      }
      entry.quantity += item.quantity
      entry.taxableValue += item.amount
      entry.cgst += (inv.subtotal > 0 ? (item.amount / inv.subtotal) * inv.cgst : 0) || 0
      entry.sgst += (inv.subtotal > 0 ? (item.amount / inv.subtotal) * inv.sgst : 0) || 0
      entry.igst += (inv.subtotal > 0 ? (item.amount / inv.subtotal) * inv.igst : 0) || 0
      hsnMap.set(hsn, entry)
    }
  }

  const rows = Array.from(hsnMap.values()).map((r) => ({
    ...r,
    taxableValue: Math.round(r.taxableValue * 100) / 100,
    cgst: Math.round(r.cgst * 100) / 100,
    sgst: Math.round(r.sgst * 100) / 100,
    igst: Math.round(r.igst * 100) / 100,
    totalGst: Math.round((r.cgst + r.sgst + r.igst) * 100) / 100,
  }))

  const totals = rows.reduce(
    (acc, r) => ({
      quantity: acc.quantity + r.quantity,
      taxableValue: acc.taxableValue + r.taxableValue,
      cgst: acc.cgst + r.cgst,
      sgst: acc.sgst + r.sgst,
      igst: acc.igst + r.igst,
      totalGst: acc.totalGst + r.totalGst,
    }),
    { quantity: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 }
  )

  return { rows, totals }
}

export async function getItcLedger() {
  const [inputGstAgg, outputGstAgg, adjustments, gstPayments] = await Promise.all([
    prisma.expense.aggregate({
      where: {
        OR: [
          { expenseCategoryId: null, category: "GST_PURCHASE" },
          { categoryRel: { gstEligible: true } },
        ],
      },
      _sum: { gstAmount: true, amount: true },
    }),
    prisma.invoice.aggregate({
      where: { type: "GST", status: { not: "CANCELLED" } },
      _sum: { cgst: true, sgst: true, igst: true },
    }),
    prisma.adjustmentNote.findMany({
      orderBy: { date: "desc" },
    }),
    prisma.gstPayment.aggregate({
      _sum: { amount: true },
    }),
  ])

  const itcAvailable = inputGstAgg._sum.gstAmount || 0
  const outputGst =
    (outputGstAgg._sum.cgst || 0) +
    (outputGstAgg._sum.sgst || 0) +
    (outputGstAgg._sum.igst || 0)
  const itcUtilized = Math.min(itcAvailable, outputGst)
  const itcBalance = itcAvailable - itcUtilized
  const netLiability = Math.max(outputGst - itcUtilized, 0)
  const totalPaid = gstPayments._sum.amount || 0
  const remainingLiability = netLiability - totalPaid

  let creditNoteTotal = 0
  let debitNoteTotal = 0
  for (const adj of adjustments) {
    if (adj.type === "CREDIT") creditNoteTotal += adj.totalAmount
    else debitNoteTotal += adj.totalAmount
  }

  return {
    itcAvailable: Math.round(itcAvailable * 100) / 100,
    itcUtilized: Math.round(itcUtilized * 100) / 100,
    itcBalance: Math.round(itcBalance * 100) / 100,
    taxablePurchases: Math.round((inputGstAgg._sum.amount || 0) * 100) / 100,
    outputGst: Math.round(outputGst * 100) / 100,
    netLiability: Math.round(netLiability * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    remainingLiability: Math.round(Math.max(remainingLiability, 0) * 100) / 100,
    creditNoteTotal: Math.round(creditNoteTotal * 100) / 100,
    debitNoteTotal: Math.round(debitNoteTotal * 100) / 100,
  }
}

export type ItcLedger = Awaited<ReturnType<typeof getItcLedger>>
