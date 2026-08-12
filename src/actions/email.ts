"use server"

import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { logActivity } from "./activity"
import { Resend } from "resend"

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null

export async function sendInvoiceEmail(invoiceId: string, recipient: string, pdfBase64?: string) {
  const session = await auth()
  if (!session) throw new Error("Unauthorized")

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { customer: true },
  })
  if (!invoice) throw new Error("Invoice not found")

  const fromEmail = process.env.RESEND_FROM_EMAIL || "billing@vishnenterprise.com"
  const companyName = (await prisma.companySetting.findUnique({ where: { key: "companyName" } }))?.value || "VISHNU ENTERPRISE"

  let emailStatus = "SENT"
  let emailError: string | null = null

  if (resend && pdfBase64) {
    try {
      await resend.emails.send({
        from: `${companyName} <${fromEmail}>`,
        to: recipient,
        subject: `Invoice ${invoice.invoiceNumber} from ${companyName}`,
        html: `<p>Dear ${invoice.customer.companyName},</p>
               <p>Please find attached invoice ${invoice.invoiceNumber} for ${invoice.quantity} bricks.</p>
               <p>Amount: ₹${invoice.grandTotal.toFixed(2)}</p>
               <p>Thank you for your business.</p>
               <p>Regards,<br/>${companyName}</p>`,
        attachments: [
          {
            filename: `Invoice-${invoice.invoiceNumber}.pdf`,
            content: pdfBase64,
            contentType: "application/pdf",
          },
        ],
      })
    } catch (error: any) {
      emailStatus = "FAILED"
      emailError = error.message
    }
  } else {
    emailStatus = "SKIPPED"
    emailError = !resend ? "Resend not configured" : "No PDF attached"
  }

  const emailLog = await prisma.emailLog.create({
    data: {
      invoiceId,
      recipient,
      status: emailStatus,
      error: emailError,
    },
  })

  await logActivity(session.user.id, "Email Sent", "email", emailLog.id, `${invoice.invoiceNumber} -> ${recipient}: ${emailStatus}`)

  return emailLog
}
