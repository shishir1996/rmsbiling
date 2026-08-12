import { z } from "zod"

export const expenseSchema = z.object({
  date: z.string().min(1, "Date is required"),
  category: z.string().min(1, "Category is required"),
  expenseCategoryId: z.string().optional(),
  amount: z.coerce.number().positive("Amount must be positive"),
  gstAmount: z.coerce.number().min(0).default(0),
  cgst: z.coerce.number().min(0).default(0),
  sgst: z.coerce.number().min(0).default(0),
  igst: z.coerce.number().min(0).default(0),
  vendorName: z.string().optional().default(""),
  vendorGstin: z.string().optional().default(""),
  invoiceNumber: z.string().optional().default(""),
  description: z.string().optional().default(""),
  paymentMode: z.string().min(1, "Payment mode is required"),
  status: z.string().default("APPROVED"),
  fundedBy: z.string().optional().default(""),
  fundingSource: z.string().optional().default("BANK"),
  collectedAmount: z.coerce.number().min(0).default(0),
  selfFundedAmount: z.coerce.number().min(0).default(0),
  deductFromBank: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional()
    .default(false)
    .transform((v) => v === true || v === "true"),
  approvedBy: z.string().optional().default(""),
  notes: z.string().optional().default(""),
})

export type ExpenseFormData = z.input<typeof expenseSchema>
