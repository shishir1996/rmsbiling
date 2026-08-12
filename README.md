# VISHNU ENTERPRISE Billing & Dispatch Management System

A production-ready web application for fly ash brick manufacturing business management — billing, dispatch, customers, vehicles, GST invoices, delivery challans, and reports.

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS + shadcn/ui
- **Database:** PostgreSQL (Supabase compatible)
- **ORM:** Prisma 7
- **Auth:** Auth.js (NextAuth v5)
- **Forms:** React Hook Form + Zod
- **Tables:** TanStack Table
- **Charts:** Recharts
- **PDF:** HTML-to-PDF (print-friendly)
- **Email:** Resend
- **Icons:** Lucide React

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database (local or Supabase)
- npm

### 1. Clone and Install

```bash
git clone <repo-url> vishnu-enterprise
cd vishnu-enterprise
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your database URL and other settings:

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `AUTH_SECRET` | Run `openssl rand -base64 32` to generate |
| `RESEND_API_KEY` | (Optional) Resend API key for email |
| `RESEND_FROM_EMAIL` | Sender email address |

### 3. Database Setup

```bash
npx prisma db push
```

This creates all tables in your PostgreSQL database.

### 4. Seed Data

```bash
npm run db:seed
```

This creates default data including:

**Users:**

| Email | Password | Role |
|---|---|---|
| owner@vishnuenterprise.com | owner@123 | Owner |
| accountant@vishnuenterprise.com | accountant@123 | Accountant |
| operator@vishnuenterprise.com | operator@123 | Operator |

Also creates: Company settings, default product (RMS Fly Ash Brick), sample customers, sample vehicles.

### 5. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and login with the owner credentials.

### 6. Build for Production

```bash
npm run build
npm start
```

## Project Structure

```
src/
├── app/
│   ├── (auth)/login/           # Login page
│   ├── (dashboard)/            # Protected dashboard pages
│   │   ├── page.tsx            # Dashboard home (stats + charts)
│   │   ├── customers/          # Customer management
│   │   ├── vehicles/           # Vehicle management
│   │   ├── products/           # Product management
│   │   ├── invoices/           # Invoice system
│   │   ├── reports/            # Reports
│   │   └── settings/           # Company settings
│   ├── api/                    # API routes (auth, reports, pdf)
│   └── providers.tsx           # Theme + Session + Query providers
├── components/
│   ├── ui/                     # shadcn/ui components
│   ├── layout/                 # Sidebar
│   ├── forms/                  # Form components
│   └── tables/                 # Data table wrapper
├── lib/
│   ├── db.ts                   # Prisma client
│   ├── auth.ts                 # Auth.js config
│   ├── utils.ts                # Utilities
│   └── validations/            # Zod schemas
├── actions/                    # Server Actions
├── hooks/                      # Custom React hooks
├── config/constants.ts         # App constants
├── types/                      # TypeScript type extensions
└── proxy.ts                    # Auth middleware
```

## Features

### Authentication & Roles
- **Owner:** Full access to everything including settings and cancellations
- **Accountant:** Billing, customers, reports (no settings)
- **Operator:** Can create bills only

### Dashboard
- Today's and monthly sales figures
- Customer counts (GST vs Non-GST)
- Dispatch statistics
- Interactive charts (monthly sales, GST breakdown, top customers, vehicle usage)
- Recent invoices list

### Customer Management
- GST customers (with GSTIN, company name, billing/delivery addresses)
- Non-GST customers (simplified form)
- Search by name, phone, or GSTIN
- Filter by type
- Invoice history per customer

### Vehicle Management
- Vehicle types: Tractor (1500), Mini Truck (1500), Truck (3000)
- Driver details
- Active/Inactive status
- Trip history

### Product Management
- Default product: RMS Fly Ash Brick
- Configurable pricing and HSN codes

### Invoice System (Core)
- Auto-generated invoice numbers (`VE-2026-000001`)
- GST logic: CGST+SGST (Jharkhand) or IGST (other states)
- Real-time calculation of totals
- Dispatch information (vehicle, date, time, loaded quantity)
- Payment tracking (Paid/Partial/Pending, Cash/UPI/Bank/Credit)
- Invoice status: Draft → Final → Cancelled

### PDF Generation
- **Tax Invoice** (GST customers): Full GST details, breakup, company GSTIN
- **Delivery Challan** (Non-GST customers): Same layout, hides GST details, renames title
- Print-friendly A4 format
- One-click download

### Email Integration
- Send invoices via email with PDF attachment
- Email history tracking
- Resend capability

### Reports
- Daily, monthly, yearly sales
- GST vs Non-GST sales
- Vehicle-wise and customer-wise analysis
- Outstanding payments
- Transport charges
- CSV export

### Settings
- All company details configurable (no code changes)
- Company name, brand, address, GSTIN
- Bank details, UPI QR
- Invoice prefix
- Non-GST document type (Delivery Challan/Cash Memo)
- Terms and conditions
- Authorised signatory

### Other Features
- Dark mode support
- Responsive (desktop, tablet, mobile)
- Loading skeletons
- Empty states with guidance
- Confirmation dialogs for destructive actions
- Toast notifications
- Search everywhere with debounced input
- Paginated tables

## API Routes

| Endpoint | Description |
|---|---|
| `POST /api/auth/[...nextauth]` | Auth.js authentication |
| `GET /api/invoices/[id]/pdf` | Generate invoice PDF HTML |
| `GET /api/reports?type=...` | Report data (JSON) |

## Environment Variables

See `.env.example` for all required variables.

## Database Management

```bash
npx prisma studio        # Open database UI
npx prisma db push       # Push schema changes
npx prisma generate      # Regenerate Prisma client
npm run db:seed          # Reset seed data
```

## License

Private — For VISHNU ENTERPRISE use only.
