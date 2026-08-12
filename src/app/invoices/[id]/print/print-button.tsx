"use client"

import { Button } from "@/components/ui/button"
import { PrinterIcon } from "lucide-react"

export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="gap-2">
      <PrinterIcon className="size-4" />
      Print
    </Button>
  )
}
