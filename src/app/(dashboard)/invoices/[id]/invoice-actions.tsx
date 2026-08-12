"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Printer, Download, XCircle, CheckCircle, DollarSign, Pencil } from "lucide-react"
import Link from "next/link"
import { cancelInvoice, updatePaymentStatus, recordInvoicePayment } from "@/actions/invoices"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { useState } from "react"
import { FUNDED_BY_OPTIONS } from "@/config/constants"

import { hasPerm } from "@/hooks/use-current-role"
export function InvoiceActions({
  invoiceId,
  invoiceNumber,
  permissions,
  status,
  paymentStatus,
  grandTotal,
}: {
  invoiceId: string
  invoiceNumber: string
  permissions: string[]
  status: string
  paymentStatus: string
  grandTotal: number
}) {
  const router = useRouter()
  const [markingPaid, setMarkingPaid] = useState(false)

  // Record payment state
  const [payOwner, setPayOwner] = useState("")
  const [payAmount, setPayAmount] = useState("")
  const [payMode, setPayMode] = useState("CASH")
  const [recording, setRecording] = useState(false)

  async function handleCancel() {
    try {
      await cancelInvoice(invoiceId)
      toast.success("Invoice cancelled")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to cancel")
    }
  }

  async function handleMarkPaid() {
    setMarkingPaid(true)
    try {
      await updatePaymentStatus(invoiceId, "PAID")
      toast.success("Payment marked as paid")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to update")
    } finally {
      setMarkingPaid(false)
    }
  }

  async function handleRecordPayment() {
    if (!payOwner || !payAmount) return
    setRecording(true)
    try {
      await recordInvoicePayment(invoiceId, parseFloat(payAmount), payOwner, payMode)
      toast.success(`₹${payAmount} payment recorded — ${payOwner}`)
      setPayAmount("")
      setPayOwner("")
      router.refresh()
    } catch (error: any) {
      toast.error(error.message || "Failed to record payment")
    } finally {
      setRecording(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      {paymentStatus !== "PAID" && status !== "CANCELLED" && (
        <Button variant="default" size="sm" onClick={handleMarkPaid} disabled={markingPaid}>
          <DollarSign className="h-4 w-4 mr-2" />
          {markingPaid ? "Updating..." : "Mark Paid"}
        </Button>
      )}
      {paymentStatus !== "PAID" && status !== "CANCELLED" && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" size="sm"><DollarSign className="h-4 w-4 mr-2" />Record Payment</Button>} />
          <AlertDialogContent className="p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-emerald-500 to-green-500 px-6 pt-6 pb-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                <DollarSign className="h-6 w-6 text-white" />
              </div>
              <AlertDialogTitle className="text-lg font-semibold text-white">Record Payment</AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-emerald-100 mt-1">
                Invoice {invoiceNumber} — Due: ₹{grandTotal.toLocaleString("en-IN")}
              </AlertDialogDescription>
            </div>
            <div className="px-6 py-4 space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Received by (Owner)</label>
                <Select value={payOwner} onValueChange={(v) => setPayOwner(v ?? "")}>
                  <SelectTrigger><SelectValue placeholder="Select owner" /></SelectTrigger>
                  <SelectContent>
                    {FUNDED_BY_OPTIONS.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Amount (₹)</label>
                <Input type="number" min="0" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder={String(grandTotal)} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Mode</label>
                <Select value={payMode} onValueChange={(v) => setPayMode(v ?? "CASH")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CASH">Cash</SelectItem>
                    <SelectItem value="UPI">UPI</SelectItem>
                    <SelectItem value="BANK">Bank</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleRecordPayment} disabled={!payOwner || !payAmount || recording} className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 text-white shadow-sm border-0">
                {recording ? "Recording..." : "Record Payment"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {status !== "CANCELLED" && (
        <Link href={`/invoices/${invoiceId}/edit`}>
          <Button variant="outline" size="sm">
            <Pencil className="h-4 w-4 mr-2" />
            Edit
          </Button>
        </Link>
      )}
      <Link href={`/invoices/${invoiceId}/print`} target="_blank">
        <Button variant="outline" size="sm">
          <Printer className="h-4 w-4 mr-2" />
          Print
        </Button>
      </Link>
      <a href={`/api/invoices/${invoiceId}/pdf`} target="_blank">
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4 mr-2" />
          PDF
        </Button>
      </a>
      {hasPerm(permissions, "invoice.cancel") && status !== "CANCELLED" && (
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="destructive" size="sm"><XCircle className="h-4 w-4 mr-2" />Cancel</Button>} />
          <AlertDialogContent className="p-0 gap-0 overflow-hidden">
            <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 pt-6 pb-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm mb-3">
                <XCircle className="h-6 w-6 text-white" />
              </div>
              <AlertDialogTitle className="text-lg font-semibold text-white">Cancel Invoice?</AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-amber-100 mt-1">This will cancel invoice {invoiceNumber}. This action cannot be undone.</AlertDialogDescription>
            </div>
            <AlertDialogFooter className="px-6 py-4 border-t bg-muted/30 -mx-0 -mb-0 rounded-b-xl">
              <AlertDialogCancel>Keep Invoice</AlertDialogCancel>
              <AlertDialogAction onClick={handleCancel} className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white shadow-sm border-0">Cancel Invoice</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
