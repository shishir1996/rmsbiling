import { z } from "zod"

export const vehicleSchema = z.object({
  regNumber: z.string().min(1, "Registration number is required"),
  type: z.enum(["TRACTOR", "MINI_TRUCK", "TRUCK"]),
  capacity: z.coerce.number().int().positive("Capacity must be positive"),
  driverName: z.string().optional().or(z.literal("")),
  driverPhone: z.string().optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]),
})

export type VehicleFormData = z.infer<typeof vehicleSchema>
