export const ROLES = {
  OWNER: "owner",
  ACCOUNTANT: "accountant",
  OPERATOR: "operator",
  VIEWER: "viewer",
} as const

export const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  accountant: "Accountant",
  operator: "Operator",
  viewer: "Viewer (read-only)",
}

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  owner: "Full access — create, edit, approve, delete, settings",
  accountant: "Create and edit all records, but cannot approve or delete",
  operator: "Invoices, customers, vehicles and production only",
  viewer: "Can see everything, but cannot create or edit anything",
}

export const ROLE_HIERARCHY: Record<string, number> = {
  viewer: 0,
  operator: 1,
  accountant: 2,
  owner: 3,
}

export const PERMISSION_GROUPS: { id: string; label: string; permissions: { key: string; label: string }[] }[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    permissions: [{ key: "dashboard.view", label: "View dashboard" }],
  },
  {
    id: "invoices",
    label: "Invoices",
    permissions: [
      { key: "invoice.view", label: "View invoices" },
      { key: "invoice.create", label: "Create invoices" },
      { key: "invoice.update", label: "Edit invoices" },
      { key: "invoice.cancel", label: "Cancel invoices" },
      { key: "invoice.delete", label: "Delete invoices" },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    permissions: [
      { key: "customer.view", label: "View customers" },
      { key: "customer.create", label: "Add customers" },
      { key: "customer.update", label: "Edit customers" },
      { key: "customer.delete", label: "Delete customers" },
    ],
  },
  {
    id: "vehicles",
    label: "Vehicles",
    permissions: [
      { key: "vehicle.view", label: "View vehicles" },
      { key: "vehicle.create", label: "Add vehicles" },
      { key: "vehicle.update", label: "Edit vehicles" },
      { key: "vehicle.delete", label: "Delete vehicles" },
    ],
  },
  {
    id: "products",
    label: "Products",
    permissions: [
      { key: "product.view", label: "View products" },
      { key: "product.create", label: "Add products" },
      { key: "product.update", label: "Edit products" },
      { key: "product.delete", label: "Delete products" },
    ],
  },
  {
    id: "production",
    label: "Production",
    permissions: [
      { key: "production.view", label: "View production" },
      { key: "production.create", label: "Record production" },
      { key: "production.delete", label: "Delete production" },
      { key: "costsheet.write", label: "Write cost sheets" },
    ],
  },
  {
    id: "labour",
    label: "Labour & Attendance",
    permissions: [
      { key: "labour.view", label: "View labour" },
      { key: "labour.write", label: "Manage workers, attendance, payments" },
    ],
  },
  {
    id: "expenses",
    label: "Expenses",
    permissions: [
      { key: "expense.view", label: "View expenses" },
      { key: "expense.create", label: "Add expenses" },
      { key: "expense.update", label: "Edit expenses" },
      { key: "expense.delete", label: "Delete expenses" },
      { key: "expense.approve", label: "Approve expenses" },
      { key: "category.write", label: "Manage expense categories" },
    ],
  },
  {
    id: "bank",
    label: "Bank",
    permissions: [
      { key: "bank.view", label: "View bank" },
      { key: "bank.create", label: "Deposits, withdrawals, charges" },
      { key: "bank.delete", label: "Edit or delete bank entries" },
      { key: "bank.migrate", label: "Migrate old deposits" },
    ],
  },
  {
    id: "loans",
    label: "Loans",
    permissions: [
      { key: "loan.view", label: "View loans" },
      { key: "loan.create", label: "Create loans" },
      { key: "loan.update", label: "Edit loans" },
      { key: "loan.repay", label: "Record repayments" },
      { key: "loan.delete", label: "Delete loans" },
    ],
  },
  {
    id: "gst",
    label: "GST",
    permissions: [
      { key: "gst.view", label: "View GST ledger & payments" },
      { key: "gst.write", label: "Record GST payments" },
    ],
  },
  {
    id: "adjustments",
    label: "Credit / Debit Notes",
    permissions: [
      { key: "adjustment.view", label: "View notes" },
      { key: "adjustment.create", label: "Create notes" },
      { key: "adjustment.delete", label: "Delete notes" },
    ],
  },
  {
    id: "reports",
    label: "Reports & Export",
    permissions: [
      { key: "report.view", label: "View reports" },
      { key: "report.export", label: "Export data" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    permissions: [
      { key: "settings.view", label: "View settings" },
      { key: "settings.write", label: "Edit company info & categories" },
    ],
  },
]

export const PERMISSION_KEYS: string[] = PERMISSION_GROUPS.flatMap((g) =>
  g.permissions.map((p) => p.key)
)

const ALL_VIEW_KEYS = PERMISSION_KEYS.filter((k) => k.endsWith(".view"))

export const PERMISSIONS: Record<string, string[]> = {
  owner: ["*"],
  accountant: [
    ...ALL_VIEW_KEYS,
    "invoice.create",
    "invoice.update",
    "customer.create",
    "customer.update",
    "vehicle.create",
    "vehicle.update",
    "product.create",
    "product.update",
    "production.create",
    "costsheet.write",
    "expense.create",
    "expense.update",
    "labour.write",
    "loan.create",
    "loan.update",
    "loan.repay",
    "bank.create",
    "adjustment.create",
  ],
  operator: [
    "dashboard.view",
    "invoice.view",
    "invoice.create",
    "invoice.update",
    "customer.view",
    "customer.create",
    "customer.update",
    "vehicle.view",
    "vehicle.create",
    "vehicle.update",
    "production.view",
    "production.create",
  ],
  viewer: [...ALL_VIEW_KEYS],
}

export const CUSTOMER_TYPES = {
  GST: "GST",
  NON_GST: "NON_GST",
} as const

export const VEHICLE_TYPES = {
  TRACTOR: { label: "Tractor", capacity: 1500 },
  MINI_TRUCK: { label: "Mini Truck", capacity: 1500 },
  TRUCK: { label: "Truck", capacity: 3000 },
} as const

export const VEHICLE_STATUS = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
} as const

export const PAYMENT_MODES = {
  CASH: "Cash",
  UPI: "UPI",
  BANK: "Bank",
  CREDIT: "Credit",
} as const

export const FUNDED_BY_OPTIONS = [
  "Shishir Kumar Mandal",
  "Rishikesh Singh",
  "Binod Kumar Singh",
  "Manindra Mandal",
  "Vishnu Enterprise",
] as const

export const BANK_CHARGE_DESCRIPTION = "Bank charges deducted"

export const PAYMENT_STATUS = {
  PAID: "Paid",
  PARTIAL: "Partial",
  PENDING: "Pending",
} as const

export const INVOICE_STATUS = {
  DRAFT: "Draft",
  FINAL: "Final",
  CANCELLED: "Cancelled",
} as const

export const INVOICE_TYPES = {
  GST: "GST",
  NON_GST: "Non-GST",
} as const

export const EXPENSE_GROUPS = {
  RAW_MATERIAL: "Raw Material",
  MANUFACTURING: "Manufacturing",
  ADMINISTRATIVE: "Administrative",
  FINANCE: "Finance",
  MARKETING: "Marketing",
  TRANSPORT: "Transport",
  UTILITIES: "Utilities",
  OFFICE: "Office",
  OTHER: "Other",
} as const

export const EXPENSE_STATUS = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
} as const

export const EXPENSE_CATEGORIES = {
  GST_PURCHASE: "GST Purchase",
  NON_GST_PURCHASE: "Non-GST Purchase",
  LABOUR: "Labour",
  ELECTRICITY: "Electricity",
  BANK_EMI: "Bank EMI",
  LABOUR_PAYMENT: "Labour Payment",
  OPERATOR_PAYMENT: "Operator Payment",
  LAND_RENT: "Land Rent",
  OTHER: "Other",
} as const

export const ACTIONS = {
  INVOICE_CREATED: "Invoice Created",
  INVOICE_EDITED: "Invoice Edited",
  INVOICE_CANCELLED: "Invoice Cancelled",
  CUSTOMER_CREATED: "Customer Created",
  CUSTOMER_UPDATED: "Customer Updated",
  CUSTOMER_DELETED: "Customer Deleted",
  VEHICLE_CREATED: "Vehicle Created",
  VEHICLE_UPDATED: "Vehicle Updated",
  VEHICLE_DELETED: "Vehicle Deleted",
  PRODUCT_CREATED: "Product Created",
  PRODUCT_UPDATED: "Product Updated",
  EXPENSE_CREATED: "Expense Created",
  EXPENSE_UPDATED: "Expense Updated",
  EXPENSE_DELETED: "Expense Deleted",
  SETTINGS_CHANGED: "Settings Changed",
  EMAIL_SENT: "Email Sent",
  LOGIN: "Login",
  LOGOUT: "Logout",
} as const

export const DEFAULT_SETTINGS = {
  companyName: "VISHNU ENTERPRISE",
  brandName: "RMS Fly Ash Brick",
  address: "Kola Kushma, Baliapur Hirak Road, Near JP Hospital, Dhanbad, Jharkhand 828127",
  gstin: "20ABBFV8316N1Z0",
  phone: "",
  email: "",
  bankDetails: "",
  upiQr: "",
  invoicePrefix: "VE",
  nonGstDocumentType: "Delivery Challan",
  termsAndConditions: "1. Goods once sold will not be taken back.\n2. Payment must be made within the agreed credit period.\n3. Interest @ 18% p.a. will be charged on overdue payments.",
  authorisedSignatory: "For VISHNU ENTERPRISE",
  gstCgstRate: "6",
  gstSgstRate: "6",
  gstIgstRate: "12",
  plantLatitude: "23.70",
  plantLongitude: "86.35",
  lightRainMm: "1",
  heavyRainMm: "2.5",
  recoveryHour: "true",
  profitBand: "60",
  bearableBand: "50",
  stopBand: "45",
  labourRatePerBrick: "0",
} as const

export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
] as const
