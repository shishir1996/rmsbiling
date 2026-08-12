import { Sidebar } from "@/components/layout/sidebar"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen flex">
      <Sidebar />
      <main className="flex-1 lg:pl-64 h-screen overflow-hidden">
        <div className="h-full overflow-y-auto">
          <div className="p-4 md:p-6 lg:p-8 pt-16 lg:pt-8 min-h-full">
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
