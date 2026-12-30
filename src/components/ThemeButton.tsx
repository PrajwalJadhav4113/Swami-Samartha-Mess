"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ui/ThemeProvider";

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" className="round-action" onClick={toggleTheme}
      aria-label={theme === "light" ? "Use dark mode" : "Use light mode"}>
      {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  );
}
