import { prisma } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session || (session.user.role !== "owner" && session.user.role !== "accountant")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const type = req.nextUrl.searchParams.get("type") || "daily"
  const now = new Date()

  try {
    let data: { label: string; total: number; count: number; type?: string }[] = []

    switch (type) {
      case "daily": {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
        const invoices = await prisma.invoice.findMany({
          where: { date: { gte: startOfMonth }, status: { not: "CANCELLED" } },
          select: { date: true, grandTotal: true },
        })
        const days: Record<string, { total: number; count: number }> = {}
        for (const inv of invoices) {
          const key = new Date(inv.date).toLocaleDateString("en-IN")
          if (!days[key]) days[key] = { total: 0, count: 0 }
          days[key].total += inv.grandTotal
          days[key].count++
        }
        data = Object.entries(days).map(([label, vals]) => ({
          label,
          total: Math.round(vals.total * 100) / 100,
          count: vals.count,
        }))
        break
      }

      case "monthly": {
        const startOfYear = new Date(now.getFullYear(), 0, 1)
        const invoices = await prisma.invoice.findMany({
          where: { date: { gte: startOfYear }, status: { not: "CANCELLED" } },
          select: { date: true, grandTotal: true },
        })
        const months: Record<string, { total: number; count: number }> = {}
        for (const inv of invoices) {
          const key = new Date(inv.date).toLocaleString("default", { month: "long", year: "numeric" })
          if (!months[key]) months[key] = { total: 0, count: 0 }
          months[key].total += inv.grandTotal
          months[key].count++
        }
        data = Object.entries(months).map(([label, vals]) => ({
          label,
          total: Math.round(vals.total * 100) / 100,
          count: vals.count,
        }))
        break
      }

      case "yearly": {
        const invoices = await prisma.invoice.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { date: true, grandTotal: true },
        })
        const years: Record<string, { total: number; count: number }> = {}
        for (const inv of invoices) {
          const key = String(new Date(inv.date).getFullYear())
          if (!years[key]) years[key] = { total: 0, count: 0 }
          years[key].total += inv.grandTotal
          years[key].count++
        }
        data = Object.entries(years).map(([label, vals]) => ({
          label,
          total: Math.round(vals.total * 100) / 100,
          count: vals.count,
        }))
        break
      }

      case "gst":
      case "nonGst": {
        const typeFilter = type === "gst" ? "GST" : "NON_GST"
        const invoices = await prisma.invoice.findMany({
          where: { type: typeFilter, status: { not: "CANCELLED" } },
          select: { grandTotal: true },
        })
        data = [{
          label: typeFilter === "GST" ? "GST Sales" : "Non-GST Sales",
          total: Math.round(invoices.reduce((s, i) => s + i.grandTotal, 0) * 100) / 100,
          count: invoices.length,
        }]
        break
      }

      case "vehicle": {
        const vehicles = await prisma.vehicle.findMany({
          include: {
            invoices: {
              where: { status: { not: "CANCELLED" } },
              select: { grandTotal: true },
            },
          },
        })
        data = vehicles.map((v) => ({
          label: v.regNumber,
          total: Math.round(v.invoices.reduce((s, i) => s + i.grandTotal, 0) * 100) / 100,
          count: v.invoices.length,
        }))
        break
      }

      case "customer": {
        const customers = await prisma.customer.findMany({
          include: {
            invoices: {
              where: { status: { not: "CANCELLED" } },
              select: { grandTotal: true },
            },
          },
        })
        data = customers.map((c) => ({
          label: c.companyName || "Unknown",
          total: Math.round(c.invoices.reduce((s, i) => s + i.grandTotal, 0) * 100) / 100,
          count: c.invoices.length,
        }))
        data.sort((a, b) => b.total - a.total)
        break
      }

      case "outstanding": {
        const invoices = await prisma.invoice.findMany({
          where: {
            paymentStatus: { in: ["PENDING", "PARTIAL"] },
            status: { not: "CANCELLED" },
          },
          include: { customer: { select: { companyName: true } } },
        })
        const custMap: Record<string, { total: number; count: number }> = {}
        for (const inv of invoices) {
          const name = inv.customer.companyName || "Unknown"
          if (!custMap[name]) custMap[name] = { total: 0, count: 0 }
          custMap[name].total += inv.grandTotal
          custMap[name].count++
        }
        data = Object.entries(custMap).map(([label, vals]) => ({
          label,
          total: Math.round(vals.total * 100) / 100,
          count: vals.count,
        }))
        break
      }

      case "transport": {
        const invoices = await prisma.invoice.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { transportCharges: true, invoiceNumber: true },
        })
        const total = invoices.reduce((s, i) => s + i.transportCharges, 0)
        data = [{
          label: "Total Transport Charges",
          total: Math.round(total * 100) / 100,
          count: invoices.filter((i) => i.transportCharges > 0).length,
        }]
        break
      }
    }

    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 })
  }
}
