"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { invoiceSchema } from "@/lib/validations"
import { assertCan } from "@/lib/permissions"
import { logActivity } from "./activity"
import { ensureExpenseDebit } from "./bank"
import { generateInvoiceNumber, getFinancialYear, getGstRate, getGstRateWithConfig } from "@/lib/utils"
import { getGstConfig } from "@/lib/gst-config"

function calculateGST(subtotal: number, state: string | null | undefined, config?: { cgstRate: number; sgstRate: number; igstRate: number }) {
  const rate = config ? getGstRateWithConfig(state, config) : getGstRate(state)
  return {
    cgst: Math.round((subtotal * rate.cgst) / 100 * 100) / 100,
    sgst: Math.round((subtotal * rate.sgst) / 100 * 100) / 100,
    igst: Math.round((subtotal * rate.igst) / 100 * 100) / 100,
  }
}

type RawInvoiceData = {
  date: string
  customerId: string
  vehicleId?: string
  productId: string
  quantity: number
  rate: number
  loadingCharges: number
  transportCharges: number
  discount: number
  paymentMode: string
  paymentStatus: string
  remarks?: string
  status: string
  transportFundedByOwner?: boolean
  dispatchDate?: string
  dispatchTime?: string
  loadedQuantity?: number
  deliveryAddress?: string
}

export async function createInvoice(data: RawInvoiceData) {
  const session = await assertCan("invoice.create")

  const parsed = invoiceSchema.parse(data)

  const customer = await prisma.customer.findUnique({
    where: { id: parsed.customerId },
  })
  if (!customer) throw new Error("Customer not found")

  const product = await prisma.product.findUnique({
    where: { id: parsed.productId },
  })
  if (!product) throw new Error("Product not found")

  if (parsed.status === "FINAL" && product.currentStock < parsed.quantity) {
    throw new Error(`Insufficient stock. Available: ${product.currentStock}, Required: ${parsed.quantity}`)
  }

  const gstConfig = await getGstConfig()
  const subtotal = Math.round(parsed.quantity * parsed.rate * 100) / 100
  const beforeGst = Math.round((subtotal + parsed.loadingCharges + parsed.transportCharges - parsed.discount) * 100) / 100

  const gst = customer.type === "GST" ? calculateGST(beforeGst, customer.state, gstConfig) : { cgst: 0, sgst: 0, igst: 0 }
  const grandTotal = Math.round((beforeGst + gst.cgst + gst.sgst + gst.igst) * 100) / 100

  const year = getFinancialYear()
  const counter = await prisma.invoiceCounter.upsert({
    where: { year },
    create: { year, seq: 1 },
    update: { seq: { increment: 1 } },
  })

  const prefix = (await prisma.companySetting.findUnique({ where: { key: "invoicePrefix" } }))?.value || "VE"
  const invoiceNumber = generateInvoiceNumber(year, counter.year === year ? counter.seq : 1, prefix)

  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber,
      date: new Date(parsed.date),
      type: customer.type as "GST" | "NON_GST",
      status: parsed.status,
      customerId: parsed.customerId,
      vehicleId: parsed.vehicleId || null,
      quantity: parsed.quantity,
      rate: parsed.rate,
      loadingCharges: parsed.loadingCharges,
      transportCharges: parsed.transportCharges,
      discount: parsed.discount,
      subtotal: beforeGst,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      grandTotal,
      paymentMode: parsed.paymentMode,
      paymentStatus: parsed.paymentStatus,
      receivedBy: parsed.receivedBy || null,
      transportFundedByOwner: parsed.transportFundedByOwner,
      remarks: parsed.remarks || null,
      deliveryAddress: parsed.deliveryAddress || null,
      dispatchDate: parsed.dispatchDate ? new Date(parsed.dispatchDate) : null,
      dispatchTime: parsed.dispatchTime || null,
      loadedQuantity: parsed.loadedQuantity || null,
      items: {
        create: {
          productId: parsed.productId,
          quantity: parsed.quantity,
          rate: parsed.rate,
          amount: subtotal,
        },
      },
    },
    include: {
      customer: true,
      vehicle: true,
      items: { include: { product: true } },
    },
  })

  if (parsed.status === "FINAL") {
    await prisma.product.update({
      where: { id: parsed.productId },
      data: { currentStock: { decrement: parsed.quantity } },
    })
  }

  // Create owner transaction when payment received
  if (
    parsed.receivedBy &&
    (parsed.paymentStatus === "PAID" || parsed.paymentStatus === "PARTIAL")
  ) {
    await prisma.ownerTransaction.create({
      data: {
        ownerName: parsed.receivedBy,
        type: "PAYMENT_COLLECTED",
        amount: grandTotal,
        date: new Date(parsed.date),
        description: `Invoice ${invoiceNumber} — ${customer.companyName || "customer"}`,
        invoiceId: invoice.id,
      },
    })
  }

  // Auto-create transport expense when the owner funded the trip
  if (parsed.vehicleId && parsed.transportFundedByOwner && invoice.vehicle) {
    const vehicle = invoice.vehicle
    const feeSetting = await prisma.companySetting.findUnique({
      where: { key: `transportFee_${vehicle.type}` },
    })
    const fee = parseFloat(feeSetting?.value || "0") || 0
    if (fee > 0) {
      const capacity = vehicle.capacity || 1500
      const trips = Math.ceil(parsed.quantity / Math.max(capacity, 1))
      const amount = Math.round(trips * fee * 100) / 100
      const transportCat = await prisma.expenseCategory.findUnique({ where: { name: "Transportation" } })
      if (transportCat) {
        const expense = await prisma.expense.create({
          data: {
            date: new Date(parsed.date),
            category: "Transportation",
            expenseCategoryId: transportCat.id,
            amount,
            vendorName: "Vishnu Enterprise",
            description: `Transport — ${vehicle.regNumber} (${vehicle.type}) — ${parsed.quantity} bricks, ${trips} trip${trips > 1 ? "s" : ""} × ₹${fee} — Invoice ${invoice.invoiceNumber} — ${customer.companyName || "customer"}`,
            paymentMode: parsed.paymentMode,
            status: "APPROVED",
            fundedBy: "Vishnu Enterprise",
            deductFromBank: true,
            userId: session.user.id,
          },
        })
        await ensureExpenseDebit({
          id: expense.id,
          date: expense.date,
          amount: expense.amount,
          description: expense.description,
          fundedBy: expense.fundedBy,
          userId: session.user.id,
        })
      }
    }
  }

  await logActivity(
    session.user.id,
    "Invoice Created",
    "invoice",
    invoice.id,
    JSON.stringify({ invoiceNumber, grandTotal })
  )

  revalidatePath("/dashboard/invoices")
  return invoice
}

export async function getInvoices(params?: {
  search?: string
  status?: string
  type?: string
  month?: number
  year?: number
  page?: number
  limit?: number
}) {
  const { search, status, type, month, year, page = 1, limit = 20 } = params || {}

  const where: any = {}

  if (status) where.status = status
  if (type) where.type = type

  if (search) {
    where.OR = [
      { invoiceNumber: { contains: search, mode: "insensitive" } },
      { customer: { companyName: { contains: search, mode: "insensitive" } } },
      { customer: { gstin: { contains: search } } },
      { customer: { phone: { contains: search } } },
      { vehicle: { regNumber: { contains: search, mode: "insensitive" } } },
    ]
  }

  if (year) {
    const startDate = month
      ? new Date(year, month - 1, 1)
      : new Date(year, 0, 1)
    const endDate = month
      ? new Date(year, month, 0, 23, 59, 59)
      : new Date(year, 11, 31, 23, 59, 59)

    where.date = { gte: startDate, lte: endDate }
  }

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        customer: { select: { companyName: true, gstin: true, type: true } },
        vehicle: { select: { regNumber: true, type: true } },
        items: { include: { product: { select: { name: true } } } },
      },
    }),
    prisma.invoice.count({ where }),
  ])

  return { invoices, total, pages: Math.ceil(total / limit) }
}

export async function getInvoice(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      vehicle: true,
      items: { include: { product: true } },
      payments: true,
      emailLogs: true,
    },
  })
}

export async function getInvoiceByNumber(number: string) {
  return prisma.invoice.findUnique({
    where: { invoiceNumber: number },
    include: {
      customer: true,
      vehicle: true,
      items: { include: { product: true } },
    },
  })
}

export async function cancelInvoice(id: string) {
  const session = await assertCan("invoice.cancel")

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: { select: { productId: true, quantity: true } } },
  })
  if (!invoice) throw new Error("Invoice not found")

  const updated = await prisma.invoice.update({
    where: { id },
    data: { status: "CANCELLED" },
  })

  if (invoice.status === "FINAL") {
    for (const item of invoice.items) {
      await prisma.product.update({
        where: { id: item.productId },
        data: { currentStock: { increment: item.quantity } },
      })
    }
  }

  // Remove owner transactions linked to this invoice
  await prisma.ownerTransaction.deleteMany({ where: { invoiceId: id } })

  await logActivity(session.user.id, "Invoice Cancelled", "invoice", id, invoice.invoiceNumber)
  revalidatePath("/dashboard/invoices")
  return updated
}

export async function recordInvoicePayment(
  invoiceId: string,
  amount: number,
  ownerName: string,
  mode: string
) {
  const session = await assertCan("invoice.update")

  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } })
  if (!invoice) throw new Error("Invoice not found")

  const newStatus = amount >= invoice.grandTotal ? "PAID" : "PARTIAL"

  await prisma.payment.create({
    data: {
      invoiceId,
      amount,
      mode,
      date: new Date(),
      notes: `Received by ${ownerName}`,
    },
  })

  await prisma.invoice.update({
    where: { id: invoiceId },
    data: { paymentStatus: newStatus },
  })

  await prisma.ownerTransaction.create({
    data: {
      ownerName,
      type: "PAYMENT_COLLECTED",
      amount,
      date: new Date(),
      description: `Payment for ${invoice.invoiceNumber}`,
      invoiceId,
    },
  })

  await logActivity(
    session.user.id,
    "Payment Recorded",
    "invoice",
    invoiceId,
    `${invoice.invoiceNumber} — ₹${amount} by ${ownerName}`
  )
  revalidatePath("/invoices")
}

export async function updateInvoice(id: string, data: RawInvoiceData) {
  const session = await assertCan("invoice.update")

  const existing = await prisma.invoice.findUnique({
    where: { id },
    include: { items: { select: { productId: true, quantity: true } } },
  })
  if (!existing) throw new Error("Invoice not found")
  if (existing.status === "CANCELLED") throw new Error("Cannot edit a cancelled invoice")

  const parsed = invoiceSchema.parse(data)

  const customer = await prisma.customer.findUnique({
    where: { id: parsed.customerId },
  })
  if (!customer) throw new Error("Customer not found")

  const product = await prisma.product.findUnique({
    where: { id: parsed.productId },
  })
  if (!product) throw new Error("Product not found")

  const oldQuantity = existing.items.reduce((sum, item) => sum + item.quantity, 0)
  const stockDiff = parsed.quantity - oldQuantity

  if (parsed.status === "FINAL" && stockDiff > 0 && product.currentStock < stockDiff) {
    throw new Error(
      `Insufficient stock. Available: ${product.currentStock}, Need additional: ${stockDiff}`
    )
  }

  const gstConfig = await getGstConfig()
  const subtotal = Math.round(parsed.quantity * parsed.rate * 100) / 100
  const beforeGst = Math.round((subtotal + parsed.loadingCharges + parsed.transportCharges - parsed.discount) * 100) / 100

  const gst = customer.type === "GST" ? calculateGST(beforeGst, customer.state, gstConfig) : { cgst: 0, sgst: 0, igst: 0 }
  const grandTotal = Math.round((beforeGst + gst.cgst + gst.sgst + gst.igst) * 100) / 100

  // Restore old stock if it was previously deducted
  if (existing.status === "FINAL") {
    await prisma.product.update({
      where: { id: existing.items[0].productId },
      data: { currentStock: { increment: oldQuantity } },
    })
  }

  // Delete old invoice items and create new ones
  await prisma.invoiceItem.deleteMany({ where: { invoiceId: id } })

  const invoice = await prisma.invoice.update({
    where: { id },
    data: {
      date: new Date(parsed.date),
      type: customer.type as "GST" | "NON_GST",
      customerId: parsed.customerId,
      vehicleId: parsed.vehicleId || null,
      quantity: parsed.quantity,
      rate: parsed.rate,
      loadingCharges: parsed.loadingCharges,
      transportCharges: parsed.transportCharges,
      discount: parsed.discount,
      subtotal: beforeGst,
      cgst: gst.cgst,
      sgst: gst.sgst,
      igst: gst.igst,
      grandTotal,
      status: parsed.status,
      paymentMode: parsed.paymentMode,
      paymentStatus: parsed.paymentStatus,
      receivedBy: parsed.receivedBy || null,
      transportFundedByOwner: parsed.transportFundedByOwner,
      remarks: parsed.remarks || null,
      deliveryAddress: parsed.deliveryAddress || null,
      dispatchDate: parsed.dispatchDate ? new Date(parsed.dispatchDate) : null,
      dispatchTime: parsed.dispatchTime || null,
      loadedQuantity: parsed.loadedQuantity || null,
      items: {
        create: {
          productId: parsed.productId,
          quantity: parsed.quantity,
          rate: parsed.rate,
          amount: subtotal,
        },
      },
    },
    include: {
      customer: true,
      vehicle: true,
      items: { include: { product: true } },
    },
  })

  // Deduct new stock if FINAL
  if (parsed.status === "FINAL") {
    await prisma.product.update({
      where: { id: parsed.productId },
      data: { currentStock: { decrement: parsed.quantity } },
    })
  }

  // Update owner transactions: remove old, create new if needed
  await prisma.ownerTransaction.deleteMany({ where: { invoiceId: id } })
  if (
    parsed.receivedBy &&
    (parsed.paymentStatus === "PAID" || parsed.paymentStatus === "PARTIAL")
  ) {
    await prisma.ownerTransaction.create({
      data: {
        ownerName: parsed.receivedBy,
        type: "PAYMENT_COLLECTED",
        amount: grandTotal,
        date: new Date(parsed.date),
        description: `Invoice ${invoice.invoiceNumber} — ${customer.companyName || "customer"}`,
        invoiceId: invoice.id,
      },
    })
  }

  await logActivity(
    session.user.id,
    "Invoice Edited",
    "invoice",
    id,
    JSON.stringify({ invoiceNumber: existing.invoiceNumber, grandTotal })
  )

  revalidatePath("/invoices")
  return invoice
}

export async function updatePaymentStatus(
  id: string,
  status: string
) {
  const session = await assertCan("invoice.update")

  const invoice = await prisma.invoice.update({
    where: { id },
    data: { paymentStatus: status as any },
  })

  await logActivity(
    session.user.id,
    "Payment Status Updated",
    "invoice",
    id,
    `${invoice.invoiceNumber} → ${status}`
  )

  revalidatePath("/invoices")
  return invoice
}

export async function deleteInvoice(id: string) {
  const session = await assertCan("invoice.delete")

  await prisma.invoice.delete({ where: { id } })
  await logActivity(session.user.id, "Invoice Deleted", "invoice", id, "")
  revalidatePath("/invoices")
}
