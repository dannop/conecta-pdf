import { useRef } from "react"
import type { RGB } from "@/lib/pdf-ops"
import { cn } from "@/lib/utils"

const PRESETS: RGB[] = [
  { r: 0, g: 0, b: 0 },
  { r: 1, g: 1, b: 1 },
  { r: 0.85, g: 0.2, b: 0.2 },
  { r: 0.95, g: 0.4, b: 0.6 },
  { r: 1, g: 0.55, b: 0.1 },
  { r: 1, g: 0.85, b: 0.1 },
  { r: 0.25, g: 0.7, b: 0.3 },
  { r: 0.1, g: 0.6, b: 0.55 },
  { r: 0.2, g: 0.4, b: 0.9 },
  { r: 0.55, g: 0.3, b: 0.85 },
  { r: 0.6, g: 0.4, b: 0.25 },
  { r: 0.45, g: 0.45, b: 0.5 },
]

function rgbToHex(c: RGB) {
  const to = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0")
  return `#${to(c.r)}${to(c.g)}${to(c.b)}`
}

function hexToRgb(hex: string): RGB {
  const m = hex.replace("#", "")
  return {
    r: parseInt(m.slice(0, 2), 16) / 255,
    g: parseInt(m.slice(2, 4), 16) / 255,
    b: parseInt(m.slice(4, 6), 16) / 255,
  }
}

function eq(a: RGB, b: RGB) {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.01
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: RGB
  onChange: (c: RGB) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isPreset = PRESETS.some((p) => eq(p, value))

  return (
    <div className="flex items-center gap-1">
      {PRESETS.map((c, i) => (
        <button
          key={i}
          aria-label={`Cor ${i + 1}`}
          onClick={() => onChange(c)}
          className={cn(
            "size-5 rounded-full border-2 transition-transform hover:scale-110",
            eq(c, value) ? "border-primary" : "border-border"
          )}
          style={{
            backgroundColor: `rgb(${c.r * 255},${c.g * 255},${c.b * 255})`,
          }}
        />
      ))}
      <button
        onClick={() => inputRef.current?.click()}
        title="Cor personalizada"
        className={cn(
          "relative size-5 overflow-hidden rounded-full border-2",
          !isPreset ? "border-primary" : "border-border"
        )}
        style={{
          background: !isPreset
            ? `rgb(${value.r * 255},${value.g * 255},${value.b * 255})`
            : "conic-gradient(from 0deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)",
        }}
      />
      <input
        ref={inputRef}
        type="color"
        value={rgbToHex(value)}
        onChange={(e) => onChange(hexToRgb(e.target.value))}
        className="sr-only"
      />
    </div>
  )
}
