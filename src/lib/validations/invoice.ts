import { z } from "zod"

export const invoiceSchema = z.object({
  date: z.string().min(1, "Date is required"),
  customerId: z.string().min(1, "Customer is required"),
  vehicleId: z.string().optional().or(z.literal("")),
  productId: z.string().min(1, "Product is required"),
  quantity: z.coerce.number().int().positive("Quantity must be positive"),
  rate: z.coerce.number().positive("Rate must be positive"),
  loadingCharges: z.coerce.number().min(0).default(0),
  transportCharges: z.coerce.number().min(0).default(0),
  discount: z.coerce.number().min(0).default(0),
  paymentMode: z.enum(["CASH", "UPI", "BANK", "CREDIT"]),
  paymentStatus: z.enum(["PAID", "PARTIAL", "PENDING"]),
  receivedBy: z.string().optional().or(z.literal("")),
  remarks: z.string().optional().or(z.literal("")),
  status: z.enum(["DRAFT", "FINAL"]),
  transportFundedByOwner: z.boolean().optional().default(false),
  dispatchDate: z.string().optional().or(z.literal("")),
  dispatchTime: z.string().optional().or(z.literal("")),
  loadedQuantity: z.coerce.number().int().optional(),
  deliveryAddress: z.string().optional().or(z.literal("")),
})

export type InvoiceFormData = z.infer<typeof invoiceSchema>
