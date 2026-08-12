import type { InvoiceBlockId } from "@/lib/invoice-template"

export type InvoiceLike = {
  invoiceNumber: string
  date: Date
  type: string
  cgst: number
  sgst: number
  igst: number
  subtotal: number
  loadingCharges: number
  transportCharges: number
  discount: number
  grandTotal: number
  paymentStatus: string
  paymentMode: string
  remarks: string | null
  customer: {
    companyName: string
    gstin: string | null
    billingAddress: string | null
    state: string | null
    phone: string | null
    email: string | null
  }
  vehicle: { regNumber: string } | null
  dispatchDate: Date | null
  dispatchTime: string | null
  deliveryAddress: string | null
  items: {
    id: string
    quantity: number
    rate: number
    amount: number
    product: { name: string; hsnCode: string | null }
  }[]
}

export function numberToWords(n: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"]
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]
  const teens = ["Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]

  function convert(num: number): string {
    if (num === 0) return ""
    let words = ""
    if (num >= 10000000) { words += convert(Math.floor(num / 10000000)) + " Crore "; num %= 10000000 }
    if (num >= 100000) { words += convert(Math.floor(num / 100000)) + " Lakh "; num %= 100000 }
    if (num >= 1000) { words += convert(Math.floor(num / 1000)) + " Thousand "; num %= 1000 }
    if (num >= 100) { words += convert(Math.floor(num / 100)) + " Hundred "; num %= 100 }
    if (num >= 20) { words += tens[Math.floor(num / 10)] + " "; num %= 10 }
    else if (num >= 10) { words += teens[num - 10] + " "; num = 0 }
    if (num > 0) words += ones[num] + " "
    return words
  }

  const whole = Math.floor(n)
  const fraction = Math.round((n - whole) * 100)
  let result = convert(whole).trim() + " Rupees"
  if (fraction > 0) result += " and " + convert(fraction).trim() + " Paise"
  return result + " Only"
}

function formatCurrency(n: number) {
  return "Rs. " + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
}

function wrapAddress(text: string, maxLen = 30): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ""
  for (const w of words) {
    if (current && (current.length + 1 + w.length) > maxLen) {
      lines.push(current)
      current = w
    } else {
      current = current ? current + " " + w : w
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : [""]
}

/* ── Keep InvoiceStyles + InvoiceBlockContent for the designer preview only ── */

export function InvoiceStyles() {
  return (
    <style>{`
      .inv-doc {
        color: #1a1a1a;
        font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
        --inv-accent: #1a1a1a;
        --inv-fs: 1;
        line-height: 1.4;
      }
      .inv-doc * { margin: 0; padding: 0; box-sizing: border-box; }
      .inv-doc .inv-header { text-align: center; border-bottom: 2px solid var(--inv-accent); padding-bottom: 4px; margin-bottom: 6px; }
      .inv-doc .inv-company-name { font-size: calc(15px * var(--inv-fs)); font-weight: 700; letter-spacing: 0.5px; color: var(--inv-accent); }
      .inv-doc .inv-brand { font-size: calc(9px * var(--inv-fs)); color: #555; margin-top: 1px; }
      .inv-doc .inv-address { font-size: calc(8px * var(--inv-fs)); color: #444; line-height: 1.3; white-space: pre-wrap; }
      .inv-doc .inv-contact-row { display: flex; justify-content: center; gap: 12px; font-size: calc(8px * var(--inv-fs)); color: #444; margin-top: 2px; }
      .inv-doc .inv-title-block { text-align: center; margin: 6px 0; }
      .inv-doc .inv-title-block h2 { font-size: calc(12px * var(--inv-fs)); font-weight: 700; border: 1.5px solid var(--inv-accent); display: inline-block; padding: 2px 16px; letter-spacing: 1.5px; color: var(--inv-accent); }
      .inv-doc .inv-title-block.inv-gst-title h2 { background: var(--inv-accent); color: #fff; }
      .inv-doc .inv-details { display: flex; gap: 12px; margin-bottom: 6px; font-size: calc(8.5px * var(--inv-fs)); line-height: 1.5; }
      .inv-doc .inv-details-left, .inv-doc .inv-details-right { flex: 1; }
      .inv-doc .inv-details p { margin: 1px 0; }
      .inv-doc .inv-label { color: #666; font-size: calc(7.5px * var(--inv-fs)); font-weight: 500; text-transform: uppercase; letter-spacing: 0.3px; }
      .inv-doc .inv-val { color: #1a1a1a; font-weight: 500; }
      .inv-doc .inv-items { width: 100%; border-collapse: collapse; margin: 4px 0; font-size: calc(8.5px * var(--inv-fs)); }
      .inv-doc .inv-items th { background: #f8f8f8; border-top: 1.5px solid var(--inv-accent); border-bottom: 1px solid #ddd; padding: 3px 4px; text-align: left; font-size: calc(7.5px * var(--inv-fs)); font-weight: 600; color: #444; text-transform: uppercase; letter-spacing: 0.3px; }
      .inv-doc .inv-items td { border-bottom: 1px solid #eee; padding: 3px 4px; font-size: calc(8.5px * var(--inv-fs)); vertical-align: top; }
      .inv-doc .inv-items tr:last-child td { border-bottom: 1.5px solid var(--inv-accent); }
      .inv-doc .inv-tc { text-align: center; }
      .inv-doc .inv-tr { text-align: right; }
      .inv-doc .inv-totals { margin-left: auto; width: 200px; font-size: calc(8.5px * var(--inv-fs)); }
      .inv-doc .inv-total-row { display: flex; justify-content: space-between; padding: 2px 0; }
      .inv-doc .inv-grand-total { font-weight: 700; font-size: calc(10px * var(--inv-fs)); border-top: 1.5px solid var(--inv-accent); padding-top: 3px; margin-top: 2px; color: var(--inv-accent); }
      .inv-doc .inv-extra { margin: 5px 0; font-size: calc(8px * var(--inv-fs)); line-height: 1.5; }
      .inv-doc .inv-extra p { margin: 1px 0; }
      .inv-doc .inv-terms { margin-top: 3px; }
      .inv-doc .inv-terms-label { font-size: calc(7.5px * var(--inv-fs)); font-weight: 600; color: #444; margin-bottom: 1px; }
      .inv-doc .inv-terms-text { font-size: calc(7px * var(--inv-fs)); color: #555; line-height: 1.35; white-space: pre-wrap; }
      .inv-doc .inv-bank { margin-top: 3px; font-size: calc(7.5px * var(--inv-fs)); line-height: 1.35; white-space: pre-wrap; color: #333; }
      .inv-doc .inv-upi { margin-top: 3px; }
      .inv-doc .inv-upi img { max-width: 80px; max-height: 80px; border: 1px solid #ddd; border-radius: 4px; }
      .inv-doc .inv-upi-label { font-size: calc(7.5px * var(--inv-fs)); font-weight: 600; color: #444; margin-bottom: 1px; }
      .inv-doc .inv-signature-section { text-align: right; }
      .inv-doc .inv-sig-img { max-width: 120px; max-height: 40px; object-fit: contain; margin-left: auto; display: block; }
      .inv-doc .inv-signature-line { font-size: calc(8.5px * var(--inv-fs)); font-weight: 600; color: #1a1a1a; border-top: 1px solid #ccc; padding-top: 3px; margin-top: 16px; }
      .inv-doc .inv-signature-label { font-size: calc(7px * var(--inv-fs)); color: #666; margin-top: 1px; }
      .inv-doc .inv-stamp-img { max-width: 75px; max-height: 75px; object-fit: contain; margin-left: auto; margin-top: 4px; opacity: 0.85; }
      .inv-doc .inv-driver-sig { margin-top: 10px; }
      .inv-doc .inv-driver-sig-title { font-size: calc(8px * var(--inv-fs)); font-weight: 600; color: #444; border-top: 1px dashed #bbb; padding-top: 4px; margin-bottom: 6px; }
      .inv-doc .inv-sig-fields { display: flex; flex-direction: column; gap: 14px; }
      .inv-doc .inv-sig-field { display: flex; align-items: center; gap: 6px; }
      .inv-doc .inv-sig-field-label { font-size: calc(8px * var(--inv-fs)); font-weight: 500; color: #333; white-space: nowrap; }
      .inv-doc .inv-sig-space { flex: 1; border-bottom: 1px solid #aaa; height: 1px; }
    `}</style>
  )
}

export function InvoiceBlockContent({
  id, invoice, settings, copy = "customer",
}: {
  id: InvoiceBlockId; invoice: InvoiceLike; settings: Record<string, string>; copy?: "customer" | "driver"
}) {
  const companyName = settings.companyName || "VISHNU ENTERPRISE"
  const brandName = settings.brandName || "RMS Fly Ash Brick"
  const address = settings.address || ""
  const phone = settings.phone || ""
  const email = settings.email || ""
  const gstin = settings.gstin || ""
  const terms = settings.termsAndConditions || ""
  const signatory = settings.authorisedSignatory || "For VISHNU ENTERPRISE"
  const bankDetails = settings.bankDetails || ""
  const upiQr = settings.upiQr || ""
  const signatureImage = settings.signatureImage || ""
  const stampImage = settings.stampImage || ""
  const nonGstDocType = settings.nonGstDocumentType || "Delivery Challan"
  const isGst = invoice.type === "GST"
  const gstTotal = invoice.cgst + invoice.sgst + invoice.igst
  const gstRateDisplay = gstTotal > 0 && invoice.subtotal > 0 ? Math.round((gstTotal / invoice.subtotal) * 100) : 0
  const cgstRate = settings.gstCgstRate || "6"
  const sgstRate = settings.gstSgstRate || "6"
  const igstRate = settings.gstIgstRate || "12"

  switch (id) {
    case "header":
      return (
        <div className="inv-header">
          <h1 className="inv-company-name">{companyName}</h1>
          {brandName && <p className="inv-brand">{brandName}</p>}
          <div className="inv-contact-row">
            {phone && <span>Ph: {phone}</span>}
            {email && <span>Email: {email}</span>}
            {isGst && gstin && <span>GSTIN: {gstin}</span>}
          </div>
        </div>
      )
    case "title":
      return <div className={`inv-title-block ${isGst ? "inv-gst-title" : ""}`}><h2>{isGst ? "TAX INVOICE" : nonGstDocType.toUpperCase()}</h2></div>
    case "details":
      return (
        <div className="inv-details">
          <div className="inv-details-left">
            <p><span className="inv-label">{isGst ? "Invoice No: " : "Challan No: "}</span><span className="inv-val">{invoice.invoiceNumber}</span></p>
            <p><span className="inv-label">Date: </span><span className="inv-val">{formatDate(invoice.date)}</span></p>
            <p><span className="inv-label">Buyer: </span><span className="inv-val">{invoice.customer.companyName}</span></p>
            {isGst && invoice.customer.gstin && <p><span className="inv-label">GSTIN: </span><span className="inv-val">{invoice.customer.gstin}</span></p>}
            {invoice.customer.billingAddress && <p><span className="inv-label">Address: </span><span className="inv-val">{invoice.customer.billingAddress}</span></p>}
            {invoice.customer.state && <p><span className="inv-label">State: </span><span className="inv-val">{invoice.customer.state}</span></p>}
          </div>
          <div className="inv-details-right">
            {invoice.vehicle && <p><span className="inv-label">Vehicle: </span><span className="inv-val">{invoice.vehicle.regNumber}</span></p>}
            {invoice.dispatchDate && <p><span className="inv-label">Dispatch: </span><span className="inv-val">{formatDate(invoice.dispatchDate)}{invoice.dispatchTime ? ` ${invoice.dispatchTime}` : ""}</span></p>}
            {invoice.deliveryAddress && <p><span className="inv-label">Delivery: </span><span className="inv-val">{invoice.deliveryAddress}</span></p>}
            {invoice.customer.phone && <p><span className="inv-label">Buyer Phone: </span><span className="inv-val">{invoice.customer.phone}</span></p>}
          </div>
        </div>
      )
    case "items":
      return (
        <table className="inv-items">
          <thead>
            <tr>
              <th className="inv-tc" style={{ width: 28 }}>#</th>
              <th>Description of Goods</th>
              <th className="inv-tc" style={{ width: 40 }}>Qty</th>
              <th className="inv-tr" style={{ width: 55 }}>Rate (₹/pc)</th>
              <th className="inv-tr" style={{ width: 65 }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, i) => (
              <tr key={item.id}>
                <td className="inv-tc">{i + 1}</td>
                <td>{item.product.name}{item.product.hsnCode && <span style={{ color: "#666", fontSize: "calc(7px * var(--inv-fs))" }}> (HSN: {item.product.hsnCode})</span>}</td>
                <td className="inv-tc">{item.quantity}</td>
                <td className="inv-tr">{formatCurrency(item.rate)}</td>
                <td className="inv-tr">{formatCurrency(item.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
    case "totals":
      return (
        <div className="inv-totals">
          <div className="inv-total-row"><span>Subtotal</span><span>{formatCurrency(invoice.subtotal)}</span></div>
          {invoice.loadingCharges > 0 && <div className="inv-total-row"><span>Loading Charges</span><span>{formatCurrency(invoice.loadingCharges)}</span></div>}
          {invoice.transportCharges > 0 && <div className="inv-total-row"><span>Transport Charges</span><span>{formatCurrency(invoice.transportCharges)}</span></div>}
          {invoice.discount > 0 && <div className="inv-total-row"><span>Discount</span><span>-{formatCurrency(invoice.discount)}</span></div>}
          {isGst && invoice.cgst > 0 && <div className="inv-total-row"><span>CGST @ {cgstRate}%</span><span>{formatCurrency(invoice.cgst)}</span></div>}
          {isGst && invoice.sgst > 0 && <div className="inv-total-row"><span>SGST @ {sgstRate}%</span><span>{formatCurrency(invoice.sgst)}</span></div>}
          {isGst && invoice.igst > 0 && <div className="inv-total-row"><span>IGST @ {igstRate}%</span><span>{formatCurrency(invoice.igst)}</span></div>}
          <div className="inv-total-row inv-grand-total"><span>Grand Total</span><span>{formatCurrency(invoice.grandTotal)}</span></div>
        </div>
      )
    case "extra":
      return (
        <div className="inv-extra">
          <p><span className="inv-label">Payment: </span><span className="inv-val">{invoice.paymentStatus}</span> <span className="inv-label">| Mode: </span><span className="inv-val">{invoice.paymentMode}</span></p>
          <p style={{ marginTop: 2 }}><span className="inv-label">Amount in Words: </span><span className="inv-val">{numberToWords(invoice.grandTotal)}</span></p>
          {invoice.remarks && <p style={{ marginTop: 2 }}><span className="inv-label">Remarks: </span>{invoice.remarks}</p>}
        </div>
      )
    case "terms":
      return terms ? <div className="inv-terms"><p className="inv-terms-label">Terms &amp; Conditions:</p><p className="inv-terms-text">{terms}</p></div> : null
    case "bank":
      return bankDetails ? <div className="inv-bank"><span className="inv-label" style={{ fontSize: "calc(7.5px * var(--inv-fs))", fontWeight: 600 }}>Bank Details: </span><span>{bankDetails}</span></div> : null
    case "upi":
      return upiQr ? <div className="inv-upi"><p className="inv-upi-label">UPI QR</p><img src={upiQr} alt="UPI QR Code" /></div> : null
    case "signature":
      if (copy === "driver") {
        return (
          <div className="inv-driver-sig">
            <p className="inv-driver-sig-title">Receiver&apos;s Acknowledgement</p>
            <div className="inv-sig-fields">
              <div className="inv-sig-field"><span className="inv-sig-field-label">Signature:</span><div className="inv-sig-space" /></div>
              <div className="inv-sig-field"><span className="inv-sig-field-label">Name:</span><div className="inv-sig-space" /></div>
              <div className="inv-sig-field"><span className="inv-sig-field-label">Date:</span><div className="inv-sig-space" /></div>
            </div>
          </div>
        )
      }
      return (
        <div className="inv-signature-section">
          {signatureImage && <img className="inv-sig-img" src={signatureImage} alt="Signature" />}
          <div className="inv-signature-line">{signatory}</div>
          <p className="inv-signature-label">Authorised Signatory</p>
          {stampImage && <img className="inv-stamp-img" src={stampImage} alt="Stamp" />}
        </div>
      )
    default:
      return null
  }
}

/* ── Flow-based Invoice Layout (used by print + PDF) ── */

export function InvoiceLayout({
  invoice,
  settings,
  copy = "customer",
}: {
  invoice: InvoiceLike
  settings: Record<string, string>
  copy?: "customer" | "driver"
}) {
  const companyName = settings.companyName || "VISHNU ENTERPRISE"
  const brandName = settings.brandName || "RMS Fly Ash Brick"
  const address = settings.address || ""
  const phone = settings.phone || ""
  const email = settings.email || ""
  const gstin = settings.gstin || ""
  const terms = settings.termsAndConditions || ""
  const signatory = settings.authorisedSignatory || "For VISHNU ENTERPRISE"
  const bankDetails = settings.bankDetails || ""
  const upiQr = settings.upiQr || ""
  const signatureImage = settings.signatureImage || ""
  const stampImage = settings.stampImage || ""
  const nonGstDocType = settings.nonGstDocumentType || "Delivery Challan"
  const isGst = invoice.type === "GST"
  const gstTotal = invoice.cgst + invoice.sgst + invoice.igst
  const cgstRate = settings.gstCgstRate || "6"
  const sgstRate = settings.gstSgstRate || "6"
  const igstRate = settings.gstIgstRate || "12"

  return (
    <div className="inv-layout">
      {/* Header */}
      <div className="inv-h-header">
        <h1 className="inv-h-company">{companyName}</h1>
        <div className="inv-h-header-cols">
          <div className="inv-h-header-left">
            <p className="inv-h-col-title">Address</p>
            {address && wrapAddress(address).map((line, i) => <p key={i}>{line}</p>)}
          </div>
          <div className="inv-h-header-right">
            <p className="inv-h-col-title">Contact</p>
            {phone && phone.split(/[,]+/).map((p, i) => <p key={i}>Ph: {p.trim()}</p>)}
            {email && <p>Email: {email}</p>}
            {isGst && gstin && <p>GSTIN: {gstin}</p>}
          </div>
        </div>
      </div>

      {/* Title */}
      <div className={`inv-h-title ${isGst ? "inv-h-title--gst" : ""}`}>
        <h2>{isGst ? "TAX INVOICE" : nonGstDocType.toUpperCase()}</h2>
      </div>

      {/* Details */}
      <div className="inv-h-details">
        <div className="inv-h-details-left">
          <p><span className="inv-h-label">{isGst ? "Invoice No: " : "Challan No: "}</span>{invoice.invoiceNumber}</p>
          <p><span className="inv-h-label">Date: </span>{formatDate(invoice.date)}</p>
          <p><span className="inv-h-label">Buyer: </span>{invoice.customer.companyName}</p>
          {isGst && invoice.customer.gstin && <p><span className="inv-h-label">GSTIN: </span>{invoice.customer.gstin}</p>}
          {invoice.customer.billingAddress && <p><span className="inv-h-label">Address: </span>{invoice.customer.billingAddress}</p>}
          {invoice.customer.state && <p><span className="inv-h-label">State: </span>{invoice.customer.state}</p>}
        </div>
        <div className="inv-h-details-right">
          {invoice.vehicle && <p><span className="inv-h-label">Vehicle: </span>{invoice.vehicle.regNumber}</p>}
          {invoice.dispatchDate && <p><span className="inv-h-label">Dispatch: </span>{formatDate(invoice.dispatchDate)}{invoice.dispatchTime ? ` ${invoice.dispatchTime}` : ""}</p>}
          {invoice.deliveryAddress && <p><span className="inv-h-label">Delivery: </span>{invoice.deliveryAddress}</p>}
          {invoice.customer.phone && <p><span className="inv-h-label">Buyer Ph: </span>{invoice.customer.phone}</p>}
        </div>
      </div>

      {/* Items Table */}
      <table className="inv-h-table">
        <thead>
          <tr>
            <th className="inv-h-tc" style={{ width: 26 }}>#</th>
            <th>Description of Goods</th>
            <th className="inv-h-tc" style={{ width: 38 }}>Qty</th>
            <th className="inv-h-tr" style={{ width: 52 }}>Rate (₹/pc)</th>
            <th className="inv-h-tr" style={{ width: 62 }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={item.id}>
              <td className="inv-h-tc">{i + 1}</td>
              <td>{item.product.name}{item.product.hsnCode && <span className="inv-h-hsn"> (HSN: {item.product.hsnCode})</span>}</td>
              <td className="inv-h-tc">{item.quantity}</td>
              <td className="inv-h-tr">{formatCurrency(item.rate)}</td>
              <td className="inv-h-tr">{formatCurrency(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals + Extra side by side */}
      <div className="inv-h-bottom">
        <div className="inv-h-extra">
          <p><span className="inv-h-label">Payment: </span>{invoice.paymentStatus} | {invoice.paymentMode}</p>
          <p className="inv-h-words"><span className="inv-h-label">Amount in Words: </span>{numberToWords(invoice.grandTotal)}</p>
          {invoice.remarks && <p><span className="inv-h-label">Remarks: </span>{invoice.remarks}</p>}
        </div>
        <div className="inv-h-totals">
          <div className="inv-h-trow"><span>Subtotal</span><span>{formatCurrency(invoice.subtotal)}</span></div>
          {invoice.loadingCharges > 0 && <div className="inv-h-trow"><span>Loading Charges</span><span>{formatCurrency(invoice.loadingCharges)}</span></div>}
          {invoice.transportCharges > 0 && <div className="inv-h-trow"><span>Transport Charges</span><span>{formatCurrency(invoice.transportCharges)}</span></div>}
          {invoice.discount > 0 && <div className="inv-h-trow"><span>Discount</span><span>-{formatCurrency(invoice.discount)}</span></div>}
          {isGst && invoice.cgst > 0 && <div className="inv-h-trow"><span>CGST @ {cgstRate}%</span><span>{formatCurrency(invoice.cgst)}</span></div>}
          {isGst && invoice.sgst > 0 && <div className="inv-h-trow"><span>SGST @ {sgstRate}%</span><span>{formatCurrency(invoice.sgst)}</span></div>}
          {isGst && invoice.igst > 0 && <div className="inv-h-trow"><span>IGST @ {igstRate}%</span><span>{formatCurrency(invoice.igst)}</span></div>}
          <div className="inv-h-trow inv-h-grand"><span>Grand Total</span><span>{formatCurrency(invoice.grandTotal)}</span></div>
        </div>
      </div>

      {/* Bank + UPI */}
      {(bankDetails || upiQr) && (
        <div className="inv-h-payinfo">
          {bankDetails && <div className="inv-h-bank"><span className="inv-h-label">Bank: </span>{bankDetails}</div>}
          {upiQr && <div className="inv-h-upi"><span className="inv-h-label">UPI QR</span><br /><img src={upiQr} alt="UPI QR" /></div>}
        </div>
      )}

      {/* Terms */}
      {terms && (
        <div className="inv-h-terms">
          <p className="inv-h-terms-title">Terms &amp; Conditions:</p>
          <p className="inv-h-terms-body">{terms}</p>
        </div>
      )}

      {/* Signature */}
      {copy === "driver" ? (
        <div className="inv-h-driver-sig">
          <p className="inv-h-driver-title">Receiver&apos;s Acknowledgement</p>
          <div className="inv-h-sigfield"><span>Signature:</span><div className="inv-h-sigline" /></div>
          <div className="inv-h-sigfield"><span>Name:</span><div className="inv-h-sigline" /></div>
          <div className="inv-h-sigfield"><span>Date:</span><div className="inv-h-sigline" /></div>
        </div>
      ) : (
        <div className="inv-h-customer-sig">
          {signatureImage && <img className="inv-h-sigimg" src={signatureImage} alt="Signature" />}
          <div className="inv-h-sigline-top">{signatory}</div>
          <p className="inv-h-siglabel">Authorised Signatory</p>
          {stampImage && <img className="inv-h-stampimg" src={stampImage} alt="Stamp" />}
        </div>
      )}
    </div>
  )
}
