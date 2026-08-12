"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { useCan, useCurrentUser } from "@/hooks/use-current-role"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  LayoutDashboard,
  Users,
  Truck,
  Package,
  Wallet,
  FileText,
  BarChart3,
  Settings,
  LogOut,
  X,
  Menu,
  Download,
  Factory,
  Landmark,
  Receipt,
  Banknote,
  CircleDollarSign,
  FileSearch,
  CheckSquare,
  ListChecks,
  BadgeCheck,
  UserCheck,
  BookOpenCheck,
  HandCoins,
} from "lucide-react"

import { signOut } from "next-auth/react"
import { useState } from "react"
import { ThemeToggle } from "@/components/ui/theme-toggle"

const menuItems = [
  {
    label: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    perm: "dashboard.view",
  },
  {
    label: "Invoices",
    href: "/invoices",
    icon: FileText,
    perm: "invoice.view",
  },
  {
    label: "Customers",
    href: "/customers",
    icon: Users,
    perm: "customer.view",
  },
  {
    label: "Vehicles",
    href: "/vehicles",
    icon: Truck,
    perm: "vehicle.view",
  },
  {
    label: "Products",
    href: "/products",
    icon: Package,
    perm: "product.view",
  },
  {
    label: "Production",
    href: "/production",
    icon: Factory,
    perm: "production.view",
  },
  {
    label: "Labour & Attendance",
    href: "/labour",
    icon: UserCheck,
    perm: "labour.view",
  },
  {
    label: "Expenses",
    href: "/expenses",
    icon: Wallet,
    perm: "expense.view",
  },
  {
    label: "Owner Cash",
    href: "/owner-cash",
    icon: HandCoins,
    perm: "costsheet.view",
  },
  {
    label: "Expense Dashboard",
    href: "/expenses/dashboard",
    icon: BarChart3,
    perm: "expense.view",
  },
  {
    label: "Expense Reports",
    href: "/expenses/reports",
    icon: FileSearch,
    perm: "expense.view",
  },
  {
    label: "Income Tax Expenses",
    href: "/expenses/income-tax",
    icon: FileSearch,
    perm: "expense.view",
  },
  {
    label: "Approve Expenses",
    href: "/expenses/approve",
    icon: CheckSquare,
    perm: "expense.approve",
  },
  {
    label: "Bank",
    href: "/bank",
    icon: Landmark,
    perm: "bank.view",
  },
  {
    label: "GST Ledger",
    href: "/gst-ledger",
    icon: BookOpenCheck,
    perm: "gst.view",
  },
  {
    label: "Credit/Debit Notes",
    href: "/adjustments",
    icon: Receipt,
    perm: "adjustment.view",
  },
  {
    label: "GST Payments",
    href: "/gst-payments",
    icon: Banknote,
    perm: "gst.view",
  },
  {
    label: "Loans",
    href: "/loans",
    icon: CircleDollarSign,
    perm: "loan.view",
  },
  {
    label: "Reports",
    href: "/reports",
    icon: BarChart3,
    perm: "report.view",
  },
  {
    label: "Export",
    href: "/export",
    icon: Download,
    perm: "report.export",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    perm: "settings.view",
  },
]

export function Sidebar() {
  const pathname = usePathname()
  const user = useCurrentUser()
  const [open, setOpen] = useState(false)

  const filteredItems = menuItems.filter((item) => useCan(item.perm))

  return (
    <>
      {!open && (
        <div className="fixed top-0 inset-x-0 z-40 h-14 border-b bg-background/95 backdrop-blur flex items-center gap-3 px-3 lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <span className="text-sm font-semibold truncate">Vishnu Enterprise</span>
        </div>
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar border-r border-sidebar-border flex flex-col transition-transform duration-200 lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="p-4 border-b border-sidebar-border bg-gradient-to-r from-primary/5 to-transparent">
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-primary to-primary/80 flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-105">
                <span className="text-primary-foreground text-xs font-bold">VE</span>
              </div>
              <div className="text-base font-bold leading-tight text-sidebar-foreground">
                Vishnu
                <br />
                Enterprise
              </div>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1 p-3 min-h-0">
          <nav className="space-y-1">
            {filteredItems.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href || pathname.startsWith(item.href + "/")
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                      : "text-sidebar-foreground/80 hover:bg-sidebar-accent/40 hover:text-sidebar-foreground"
                  )}
                >
                  <div className={cn(
                    "flex items-center justify-center w-5 h-5 transition-transform duration-200",
                    isActive ? "scale-110" : "group-hover:scale-110"
                  )}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span>{item.label}</span>
                  {isActive && (
                    <div className="ml-auto w-1.5 h-1.5 rounded-full bg-primary animate-pulse-glow" />
                  )}
                </Link>
              )
            })}
          </nav>
        </ScrollArea>

        <div className="p-3 border-t border-sidebar-border space-y-2">
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-xs text-sidebar-foreground/50">Theme</span>
            <ThemeToggle />
          </div>
          <Button
            variant="ghost"
            className="w-full justify-start text-sidebar-foreground/80 hover:text-sidebar-foreground"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
    </>
  )
}
