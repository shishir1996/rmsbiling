import { z } from "zod"

const gstPattern = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/

export const gstCustomerSchema = z.object({
  type: z.literal("GST"),
  companyName: z.string().min(1, "Company name is required"),
  contactPerson: z.string().min(1, "Contact person is required"),
  gstin: z.string().regex(gstPattern, "Invalid GST number format"),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().min(10, "Phone must be at least 10 digits").max(15),
  billingAddress: z.string().min(1, "Billing address is required"),
  deliveryAddress: z.string().optional().or(z.literal("")),
  state: z.string().min(1, "State is required"),
  notes: z.string().optional().or(z.literal("")),
})

export const nonGstCustomerSchema = z.object({
  type: z.literal("NON_GST"),
  companyName: z.string().min(1, "Customer name is required"),
  contactPerson: z.string().optional().or(z.literal("")),
  gstin: z.string().optional().or(z.literal("")),
  email: z.string().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().min(10, "Phone must be at least 10 digits").max(15),
  billingAddress: z.string().min(1, "Address is required"),
  deliveryAddress: z.string().optional().or(z.literal("")),
  state: z.string().optional().or(z.literal("")),
  notes: z.string().optional().or(z.literal("")),
})

export const customerSchema = z.discriminatedUnion("type", [
  gstCustomerSchema,
  nonGstCustomerSchema,
])

export type CustomerFormData = z.infer<typeof customerSchema>
