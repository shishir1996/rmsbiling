import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { redirect, notFound } from "next/navigation"
import type { Metadata } from "next"
import { PrintButton } from "./print-button"
import { getSettings } from "@/actions/settings"
import { parseTemplate } from "@/lib/invoice-template"
import { InvoiceLayout, type InvoiceLike } from "@/components/invoice/invoice-blocks"

async function getInvoiceData(id: string) {
  return prisma.invoice.findUnique({
    where: { id },
    include: { customer: true, vehicle: true, items: { include: { product: true } } },
  })
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const invoice = await getInvoiceData((await params).id)
  if (!invoice) return {}
  return { title: `${invoice.customer.companyName} - ${invoice.invoiceNumber}` }
}

export default async function InvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")

  const invoice = await getInvoiceData((await params).id)
  if (!invoice) notFound()

  const settings = await getSettings()
  const template = parseTemplate(settings.invoiceTemplate)
  const inv = invoice as unknown as InvoiceLike

  return (
    <div className="print-page print-page--landscape">
      <div className="screen-bar">
        <div className="screen-bar-inner">
          <h1>Print Preview</h1>
          <div className="screen-bar-right">
            <span>A4 Landscape · Customer + Driver</span>
            <PrintButton />
          </div>
        </div>
      </div>

      <div className="print-area">
        <div className="print-half">
          <div className="print-copy-badge">CUSTOMER COPY</div>
          <div className="print-half-inner">
            <InvoiceLayout invoice={inv} settings={settings} copy="customer" />
          </div>
        </div>
        <div className="print-cutline" />
        <div className="print-half">
          <div className="print-copy-badge">DRIVER COPY</div>
          <div className="print-half-inner">
            <InvoiceLayout invoice={inv} settings={settings} copy="driver" />
          </div>
        </div>
      </div>

      <style>{`
        @page {
          size: A4 landscape;
          margin: 0;
        }
        *, *::before, *::after { box-sizing: border-box; }
        html, body { margin: 0; padding: 0; }
        body {
          font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
          font-size: 9px;
          color: #1a1a1a;
          line-height: 1.4;
          background: #f0f0f0;
        }

        .screen-bar { background: #fff; border-bottom: 1px solid #d0d0d0; }
        .screen-bar-inner { max-width: 1100px; margin: 0 auto; padding: 10px 20px; display: flex; align-items: center; justify-content: space-between; }
        .screen-bar h1 { font-size: 15px; font-weight: 700; margin: 0; }
        .screen-bar-right { display: flex; align-items: center; gap: 10px; font-size: 11px; color: #666; }

        .print-area {
          max-width: 1100px;
          margin: 16px auto;
          padding: 0 12px;
          display: flex;
          background: #fff;
          box-shadow: 0 1px 4px rgba(0,0,0,0.1);
        }

        .print-half {
          flex: 1;
          min-width: 0;
          overflow: hidden;
          position: relative;
        }
        .print-half-inner {
          width: 100%;
          padding: 8mm 10mm;
        }
        .print-copy-badge {
          position: absolute;
          top: 3mm;
          right: 4mm;
          font-size: 7px;
          font-weight: 700;
          letter-spacing: 1px;
          color: #555;
          border: 1px solid #aaa;
          padding: 1px 5px;
          z-index: 10;
        }
        .print-half--single .print-half-inner { max-width: 210mm; margin: 0 auto; }

        .print-cutline {
          width: 0;
          border-left: 1.5px dashed #bbb;
          flex-shrink: 0;
        }

        /* ── Invoice Layout Styles ── */
        .inv-layout {
          width: 100%;
          color: #1a1a1a;
          line-height: 1.4;
        }
        .inv-layout h1, .inv-layout h2, .inv-layout h3, .inv-layout p { margin: 0; }
        .inv-layout table { border-collapse: collapse; width: 100%; }

        .inv-h-header {
          border-bottom: 2px solid #1a1a1a;
          padding-bottom: 4px;
          margin-bottom: 6px;
        }
        .inv-h-company { font-size: 18px; font-weight: 700; letter-spacing: 0.5px; text-align: center; margin-bottom: 12px; }
        .inv-h-header-cols { display: flex; justify-content: space-between; font-size: 8px; color: #444; line-height: 1.4; }
        .inv-h-header-left p, .inv-h-header-right p { margin: 1px 0; }
        .inv-h-header-right { text-align: right; }
        .inv-h-col-title { font-weight: 700; font-size: 8px; text-transform: uppercase; letter-spacing: 0.5px; color: #1a1a1a; margin-bottom: 2px !important; }

        .inv-h-title { text-align: center; margin: 5px 0; }
        .inv-h-title h2 {
          font-size: 11px; font-weight: 700; border: 1.5px solid #1a1a1a;
          display: inline-block; padding: 2px 14px; letter-spacing: 1.5px;
        }
        .inv-h-title--gst h2 { background: #1a1a1a; color: #fff; }

        .inv-h-details { display: flex; gap: 10px; margin-bottom: 5px; font-size: 8.5px; line-height: 1.5; }
        .inv-h-details-left, .inv-h-details-right { flex: 1; }
        .inv-h-details p { margin: 1px 0; }
        .inv-h-label { color: #666; font-size: 7.5px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.3px; }

        .inv-h-table { margin: 4px 0; font-size: 8.5px; }
        .inv-h-table th {
          background: #f8f8f8; border-top: 1.5px solid #1a1a1a; border-bottom: 1px solid #ddd;
          padding: 2.5px 4px; text-align: left; font-size: 7.5px; font-weight: 600; color: #444;
          text-transform: uppercase; letter-spacing: 0.3px;
        }
        .inv-h-table td { border-bottom: 1px solid #eee; padding: 2.5px 4px; vertical-align: top; }
        .inv-h-table tr:last-child td { border-bottom: 1.5px solid #1a1a1a; }
        .inv-h-tc { text-align: center; }
        .inv-h-tr { text-align: right; }
        .inv-h-hsn { color: #666; font-size: 7px; }

        .inv-h-bottom { display: flex; gap: 10px; margin: 5px 0; }
        .inv-h-extra { flex: 1; font-size: 8px; line-height: 1.5; }
        .inv-h-extra p { margin: 1px 0; }
        .inv-h-words { margin-top: 2px; }
        .inv-h-totals { width: 190px; flex-shrink: 0; font-size: 8.5px; }
        .inv-h-trow { display: flex; justify-content: space-between; padding: 1.5px 0; }
        .inv-h-grand { font-weight: 700; font-size: 10px; border-top: 1.5px solid #1a1a1a; padding-top: 3px; margin-top: 2px; }

        .inv-h-payinfo { display: flex; gap: 16px; margin: 4px 0; font-size: 8px; }
        .inv-h-bank { flex: 1; }
        .inv-h-upi img { max-width: 60px; max-height: 60px; margin-top: 2px; border: 1px solid #ddd; }

        .inv-h-terms { margin-top: 4px; }
        .inv-h-terms-title { font-size: 7.5px; font-weight: 600; color: #444; margin-bottom: 1px; }
        .inv-h-terms-body { font-size: 7px; color: #555; line-height: 1.35; white-space: pre-wrap; }

        .inv-h-customer-sig { text-align: right; margin-top: 8px; }
        .inv-h-sigimg { max-width: 110px; max-height: 35px; object-fit: contain; margin-left: auto; display: block; }
        .inv-h-sigline-top { font-size: 8.5px; font-weight: 600; border-top: 1px solid #ccc; padding-top: 3px; margin-top: 14px; }
        .inv-h-siglabel { font-size: 7px; color: #666; margin-top: 1px; }
        .inv-h-stampimg { max-width: 70px; max-height: 70px; object-fit: contain; margin-left: auto; margin-top: 4px; opacity: 0.85; }

        .inv-h-driver-sig { margin-top: 8px; }
        .inv-h-driver-title { font-size: 8px; font-weight: 600; color: #444; border-top: 1px dashed #bbb; padding-top: 4px; margin-bottom: 5px; }
        .inv-h-sigfield { display: flex; align-items: center; gap: 6px; margin-bottom: 12px; font-size: 8px; }
        .inv-h-sigfield span { white-space: nowrap; font-weight: 500; color: #333; }
        .inv-h-sigline { flex: 1; border-bottom: 1px solid #aaa; }

        @media print {
          html, body { background: #fff; }
          .screen-bar { display: none !important; }
          .print-area { max-width: none; margin: 0; padding: 0; box-shadow: none; }
          .inv-h-table th, .inv-h-title--gst h2 { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .inv-h-sigline { border-bottom: 1px solid #333 !important; }
        }
      `}</style>
    </div>
  )
}
