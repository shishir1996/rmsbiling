"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"

type ThemeContextValue = {
  theme: string
  setTheme: (theme: string) => void
  resolvedTheme?: string
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  setTheme: () => {},
})

const STORAGE_KEY = "theme"
const THEMES = ["light", "dark"]

function systemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

function applyThemeClass(theme: string) {
  const root = document.documentElement
  const resolved = theme === "system" ? systemTheme() : theme
  for (const t of THEMES) root.classList.remove(t)
  root.classList.add(resolved)
  root.style.colorScheme = resolved
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<string>(() => {
    if (typeof window === "undefined") return "system"
    try {
      return localStorage.getItem(STORAGE_KEY) || "system"
    } catch {
      return "system"
    }
  })

  useEffect(() => {
    applyThemeClass(theme)
  }, [theme])

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const listener = () => {
      setThemeState((t) => {
        if (t === "system") applyThemeClass("system")
        return t
      })
    }
    mq.addEventListener("change", listener)
    return () => mq.removeEventListener("change", listener)
  }, [])

  const setTheme = useCallback((next: string) => {
    setThemeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {}
    applyThemeClass(next)
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, resolvedTheme: theme === "system" ? systemTheme() : theme }),
    [theme, setTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}