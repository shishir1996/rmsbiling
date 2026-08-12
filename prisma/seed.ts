import { PrismaClient } from "@prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import bcrypt from "bcryptjs"

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log("Seeding database...")

  // Create default users
  const ownerPassword = await bcrypt.hash("owner@123", 12)
  const accountantPassword = await bcrypt.hash("accountant@123", 12)
  const operatorPassword = await bcrypt.hash("operator@123", 12)

  const owner = await prisma.user.upsert({
    where: { email: "owner@vishnuenterprise.com" },
    update: {},
    create: {
      name: "Shishir Kumar (Owner)",
      email: "owner@vishnuenterprise.com",
      password: ownerPassword,
      role: "owner",
      isSuperAdmin: true,
    },
  })

  const accountant = await prisma.user.upsert({
    where: { email: "accountant@vishnuenterprise.com" },
    update: {},
    create: {
      name: "Accountant User",
      email: "accountant@vishnuenterprise.com",
      password: accountantPassword,
      role: "accountant",
    },
  })

  const operator = await prisma.user.upsert({
    where: { email: "operator@vishnuenterprise.com" },
    update: {},
    create: {
      name: "Operator User",
      email: "operator@vishnuenterprise.com",
      password: operatorPassword,
      role: "operator",
    },
  })

  console.log("Created users:", owner.email, accountant.email, operator.email)

  // Create default company settings
  const defaultSettings = [
    { key: "companyName", value: "VISHNU ENTERPRISE" },
    { key: "brandName", value: "RMS Fly Ash Brick" },
    { key: "address", value: "Kola Kushma\nBaliapur Hirak Road\nNear JP Hospital\nDhanbad, Jharkhand\n828127" },
    { key: "gstin", value: "20ABBFV8316N1Z0" },
    { key: "phone", value: "" },
    { key: "email", value: "" },
    { key: "bankDetails", value: "" },
    { key: "upiQr", value: "" },
    { key: "invoicePrefix", value: "VE" },
    { key: "nonGstDocumentType", value: "Delivery Challan" },
    { key: "termsAndConditions", value: "1. Goods once sold will not be taken back.\n2. Payment must be made within the agreed credit period.\n3. Interest @ 18% p.a. will be charged on overdue payments." },
    { key: "authorisedSignatory", value: "For VISHNU ENTERPRISE" },
  ]

  for (const setting of defaultSettings) {
    await prisma.companySetting.upsert({
      where: { key: setting.key },
      update: { value: setting.value },
      create: setting,
    })
  }

  console.log("Created default settings")

  // Create default product
  const product = await prisma.product.upsert({
    where: { id: "default-brick" },
    update: {},
    create: {
      id: "default-brick",
      name: "RMS Fly Ash Brick",
      unit: "Nos.",
      price: 10.0,
      hsnCode: "6810",
      description: "Premium quality fly ash brick",
      isDefault: true,
    },
  })

  console.log("Created default product:", product.name)

  // Create sample customers (skip if already exist)
  const existingGst = await prisma.customer.findUnique({ where: { gstin: "20ABCDE1234F1Z5" } })
  if (!existingGst) {
    const gstCustomer = await prisma.customer.create({
      data: {
        type: "GST",
        companyName: "ABC Constructions Pvt Ltd",
        contactPerson: "Rajesh Sharma",
        gstin: "20ABCDE1234F1Z5",
        email: "rajesh@abcconstructions.com",
        phone: "9876543210",
        billingAddress: "123, Industrial Area, Dhanbad",
        deliveryAddress: "456, Construction Site, Dhanbad",
        state: "Jharkhand",
      },
    })
    console.log("Created sample GST customer:", gstCustomer.companyName)
  } else {
    console.log("Sample GST customer already exists, skipping")
  }

  const existingNonGst = await prisma.customer.findFirst({ where: { phone: "9876543211" } })
  if (!existingNonGst) {
    const nonGstCustomer = await prisma.customer.create({
      data: {
        type: "NON_GST",
        companyName: "Local Buyer - Ramesh",
        phone: "9876543211",
        billingAddress: "789, Main Road, Dhanbad",
        state: "Jharkhand",
      },
    })
    console.log("Created sample non-GST customer:", nonGstCustomer.companyName)
  } else {
    console.log("Sample non-GST customer already exists, skipping")
  }

  // Create sample vehicles (skip if already exist)
  const existingTractor = await prisma.vehicle.findUnique({ where: { regNumber: "JH01AT1234" } })
  if (!existingTractor) {
    const tractor = await prisma.vehicle.create({
      data: {
        regNumber: "JH01AT1234",
        type: "TRACTOR",
        capacity: 1500,
        driverName: "Mohan Singh",
        driverPhone: "9876543212",
        status: "ACTIVE",
      },
    })
    console.log("Created sample tractor:", tractor.regNumber)
  } else {
    console.log("Sample tractor already exists, skipping")
  }

  const existingTruck = await prisma.vehicle.findUnique({ where: { regNumber: "JH01BT5678" } })
  if (!existingTruck) {
    const truck = await prisma.vehicle.create({
      data: {
        regNumber: "JH01BT5678",
        type: "TRUCK",
        capacity: 3000,
        driverName: "Suresh Yadav",
        driverPhone: "9876543213",
        status: "ACTIVE",
      },
    })
    console.log("Created sample truck:", truck.regNumber)
  } else {
    console.log("Sample truck already exists, skipping")
  }

  // Create sample invoice counter
  await prisma.invoiceCounter.upsert({
    where: { year: 2026 },
    update: {},
    create: { year: 2026, seq: 0 },
  })

  console.log("Created invoice counter for 2026")

  // Seed default expense categories
  const defaultCategories = [
    { name: "Cement", group: "RAW_MATERIAL", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Fly Ash", group: "RAW_MATERIAL", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 5 },
    { name: "Stone Dust", group: "RAW_MATERIAL", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 5 },
    { name: "Pigments", group: "RAW_MATERIAL", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Chemicals", group: "RAW_MATERIAL", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Labour", group: "MANUFACTURING", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 0 },
    { name: "Electricity", group: "MANUFACTURING", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 0 },
    { name: "Machine Maintenance", group: "MANUFACTURING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Spare Parts", group: "MANUFACTURING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Hydraulic Oil", group: "MANUFACTURING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Grease", group: "MANUFACTURING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 18 },
    { name: "Diesel", group: "MANUFACTURING", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 0 },
    { name: "Water", group: "MANUFACTURING", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 0 },
    { name: "Loading Charges", group: "TRANSPORT", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 0 },
    { name: "Transportation", group: "TRANSPORT", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: true, defaultGstRate: 5 },
    { name: "Land Rent", group: "ADMINISTRATIVE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Internet", group: "ADMINISTRATIVE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Mobile", group: "ADMINISTRATIVE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Stationery", group: "ADMINISTRATIVE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Professional Fees", group: "ADMINISTRATIVE", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "CA Fees", group: "ADMINISTRATIVE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Loan Interest", group: "FINANCE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Loan Principal", group: "FINANCE", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Bank EMI", group: "FINANCE", gstEligible: false, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Bank Charges", group: "FINANCE", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Advertisement", group: "MARKETING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Promotional Material", group: "MARKETING", gstEligible: true, incomeTaxDeductible: true, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Brick Machine", group: "OTHER", gstEligible: true, incomeTaxDeductible: false, capitalAsset: true, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Computer", group: "OTHER", gstEligible: true, incomeTaxDeductible: false, capitalAsset: true, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Printer", group: "OTHER", gstEligible: true, incomeTaxDeductible: false, capitalAsset: true, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Furniture", group: "OTHER", gstEligible: true, incomeTaxDeductible: false, capitalAsset: true, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Construction", group: "OTHER", gstEligible: true, incomeTaxDeductible: false, capitalAsset: true, cashOutflow: true, manufacturingCost: false, defaultGstRate: 18 },
    { name: "Partner Drawings", group: "FINANCE", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "GST Paid", group: "FINANCE", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Income Tax Paid", group: "FINANCE", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Miscellaneous", group: "OTHER", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: true, manufacturingCost: false, defaultGstRate: 0 },
    { name: "Bank Deposit", group: "OTHER", gstEligible: false, incomeTaxDeductible: false, capitalAsset: false, cashOutflow: false, manufacturingCost: false, isBankDeposit: true, defaultGstRate: 0 },
  ]

  for (let i = 0; i < defaultCategories.length; i++) {
    const cat = defaultCategories[i]
    await prisma.expenseCategory.upsert({
      where: { name: cat.name },
      update: {},
      create: { ...cat, sortOrder: i },
    })
  }

  console.log(`Created ${defaultCategories.length} expense categories`)

  // Backfill existing expenses — link to the category by name
  const allCategories = await prisma.expenseCategory.findMany()
  const categoryMap = new Map(allCategories.map((c) => [c.name, c.id]))
  const existingExpenses = await prisma.expense.findMany({ where: { expenseCategoryId: null } })
  let backfilled = 0
  for (const exp of existingExpenses) {
    const catId = categoryMap.get(exp.category)
    if (catId) {
      await prisma.expense.update({
        where: { id: exp.id },
        data: { expenseCategoryId: catId, status: "APPROVED" },
      })
      backfilled++
    }
  }
  console.log(`Backfilled ${backfilled} expenses with category relations`)

  console.log("\n✅ Seed completed successfully!")
  console.log("\nLogin credentials:")
  console.log("  Owner:      owner@vishnuenterprise.com / owner@123")
  console.log("  Accountant: accountant@vishnuenterprise.com / accountant@123")
  console.log("  Operator:   operator@vishnuenterprise.com / operator@123")
}

main()
  .catch((e) => {
    console.error("Seed failed:", e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
