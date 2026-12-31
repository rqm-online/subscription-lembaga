"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { THEME_UPDATED_EVENT, type ThemeMode } from "@/lib/theme";

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function readDocumentThemeMode(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme-mode") === "dark"
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(readDocumentThemeMode);

  useEffect(() => {
    const sync = () => setTheme(readDocumentThemeMode());
    sync();
    window.addEventListener(THEME_UPDATED_EVENT, sync);
    return () => window.removeEventListener(THEME_UPDATED_EVENT, sync);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      <div className="h-full">{children}</div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeProvider");
  return context;
}
