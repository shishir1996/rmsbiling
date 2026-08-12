import type { ReactNode } from "react"

type PageShellProps = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}

export function PageShell({ title, description, actions, children }: PageShellProps) {
  return (
    <div className="flex flex-col h-full gap-6">
      <div className="lg:sticky lg:top-0 lg:z-10 bg-background pb-4 border-b -mx-4 md:-mx-6 lg:-mx-8 px-4 md:px-6 lg:px-8 pt-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
            {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
      </div>
      <div className="flex-1 min-h-0">
        {children}
      </div>
    </div>
  )
}
