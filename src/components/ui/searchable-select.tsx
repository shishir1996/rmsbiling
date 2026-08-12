"use client"

import * as React from "react"
import { Combobox } from "@base-ui/react/combobox"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronsUpDownIcon, SearchIcon } from "lucide-react"

interface SearchableSelectItem {
  label: string
  value: string
}

interface SearchableSelectProps {
  items: SearchableSelectItem[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  emptyMessage?: string
  className?: string
}

function SearchableSelect({
  items,
  value,
  onValueChange,
  placeholder = "Select...",
  emptyMessage = "No results found.",
  className,
}: SearchableSelectProps) {
  const selectedItem = items.find((item) => item.value === value) ?? null

  return (
    <Combobox.Root
      items={items}
      value={selectedItem}
      onValueChange={(item) => onValueChange(item?.value ?? "")}
      itemToStringLabel={(item) => item?.label ?? ""}
    >
      <Combobox.Trigger
        className={cn(
          "flex h-8 w-full cursor-default items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-placeholder:text-muted-foreground dark:bg-input/30",
          className
        )}
      >
        <Combobox.Value placeholder={placeholder} />
        <Combobox.Icon className="shrink-0">
          <ChevronsUpDownIcon className="size-4 text-muted-foreground" />
        </Combobox.Icon>
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner
          sideOffset={4}
          align="start"
          className="isolate z-50"
        >
          <Combobox.Popup
            aria-label={placeholder}
            className={cn(
              "[--search-height:2.75rem]",
              "w-(--anchor-width) max-h-[min(20rem,var(--available-height))]",
              "origin-(--transform-origin) rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10",
              "transition-[scale,opacity] duration-100",
              "data-starting-style:scale-95 data-starting-style:opacity-0",
              "data-ending-style:scale-95 data-ending-style:opacity-0"
            )}
          >
            <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-popover px-3 py-2">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
              <Combobox.Input
                placeholder="Search..."
                className="h-7 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
            <Combobox.Empty>
              <div className="py-8 text-center text-sm text-muted-foreground">
                {emptyMessage}
              </div>
            </Combobox.Empty>
            <Combobox.List className="max-h-[min(calc(20rem-var(--search-height)),calc(var(--available-height)-var(--search-height)))] overflow-y-auto overscroll-contain py-1 empty:p-0">
              {(item: SearchableSelectItem) => (
                <Combobox.Item
                  key={item.value}
                  value={item}
                  className={cn(
                    "relative flex cursor-default items-center gap-2 px-3 py-1.5 pr-8 text-sm outline-none select-none",
                    "data-highlighted:bg-accent data-highlighted:text-accent-foreground",
                    "data-selected:font-medium"
                  )}
                >
                  <Combobox.ItemIndicator className="flex size-4 items-center justify-center">
                    <CheckIcon className="size-4" />
                  </Combobox.ItemIndicator>
                  <span className="flex-1 truncate">{item.label}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

export { SearchableSelect }
export type { SearchableSelectItem }
