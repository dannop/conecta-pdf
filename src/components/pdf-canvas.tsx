import { useEffect, useRef, useState } from "react"
import { Document, Page } from "react-pdf"
import type { Annotation, FontFamily, RGB } from "@/lib/pdf-ops"
import { cn } from "@/lib/utils"
import { Trash2 } from "lucide-react"
import "@/lib/pdf-worker"

export type Tool = "select" | "text" | "rect"

interface BlankSpec {
  kind: "blank"
  width: number
  height: number
}

interface DocSpec {
  kind: "doc"
  url: string
  pageIndex: number
}

type PageSpec = BlankSpec | DocSpec

interface Props {
  spec: PageSpec
  pageId: string
  rotation: number
  zoom: number
  tool: Tool
  textSize: number
  color: RGB
  fontFamily: FontFamily
  bold: boolean
  italic: boolean
  annotations: Annotation[]
  onAdd: (a: Annotation) => void
  onUpdate: (id: string, patch: Partial<Annotation>) => void
  onRemove: (id: string) => void
}

const FONT_CSS: Record<FontFamily, string> = {
  helvetica: "Helvetica, Arial, sans-serif",
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
}

export function PdfCanvas({
  spec,
  pageId,
  rotation,
  zoom,
  tool,
  textSize,
  color,
  fontFamily,
  bold,
  italic,
  annotations,
  onAdd,
  onUpdate,
  onRemove,
}: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const initial =
    spec && spec.kind === "blank"
      ? { width: spec.width, height: spec.height }
      : { width: 0, height: 0 }
  const [pageSize, setPageSize] = useState(initial)
  const [drawDrag, setDrawDrag] = useState<null | {
    x: number
    y: number
    w: number
    h: number
  }>(null)
  const [moving, setMoving] = useState<null | {
    id: string
    startX: number
    startY: number
    annStartX: number
    annStartY: number
  }>(null)
  const [resizing, setResizing] = useState<null | {
    id: string
    startX: number
    startY: number
    startW: number
    startH: number
  }>(null)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    if (spec && spec.kind === "blank") {
      setPageSize({ width: spec.width, height: spec.height })
    }
  }, [spec])

  if (!spec) return null

  const pageAnns = annotations.filter((a) => a.pageId === pageId)

  function relCoords(e: { clientX: number; clientY: number }) {
    const rect = wrapperRef.current!.getBoundingClientRect()
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom,
    }
  }

  function handlePageClick(e: React.MouseEvent) {
    if (tool !== "text") return
    if ((e.target as HTMLElement).closest("[data-ann]")) return
    const { x, y } = relCoords(e)
    const text = window.prompt("Texto a inserir:")
    if (!text) return
    onAdd({
      id: crypto.randomUUID(),
      type: "text",
      pageId,
      x,
      y,
      text,
      size: textSize,
      color,
      font: fontFamily,
      bold,
      italic,
    })
  }

  function handlePagePointerDown(e: React.PointerEvent) {
    if (tool !== "rect") return
    if ((e.target as HTMLElement).closest("[data-ann]")) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const { x, y } = relCoords(e)
    setDrawDrag({ x, y, w: 0, h: 0 })
  }

  function handlePagePointerMove(e: React.PointerEvent) {
    if (drawDrag && tool === "rect") {
      const { x, y } = relCoords(e)
      setDrawDrag({ x: drawDrag.x, y: drawDrag.y, w: x - drawDrag.x, h: y - drawDrag.y })
      return
    }
    if (moving) {
      const { x, y } = relCoords(e)
      const dx = x - moving.startX
      const dy = y - moving.startY
      onUpdate(moving.id, {
        x: Math.max(0, moving.annStartX + dx),
        y: Math.max(0, moving.annStartY + dy),
      } as Partial<Annotation>)
      return
    }
    if (resizing) {
      const { x, y } = relCoords(e)
      onUpdate(resizing.id, {
        width: Math.max(8, resizing.startW + (x - resizing.startX)),
        height: Math.max(8, resizing.startH + (y - resizing.startY)),
      } as Partial<Annotation>)
      return
    }
  }

  function handlePagePointerUp() {
    if (drawDrag && tool === "rect") {
      if (Math.abs(drawDrag.w) > 4 && Math.abs(drawDrag.h) > 4) {
        onAdd({
          id: crypto.randomUUID(),
          type: "rect",
          pageId,
          x: drawDrag.w < 0 ? drawDrag.x + drawDrag.w : drawDrag.x,
          y: drawDrag.h < 0 ? drawDrag.y + drawDrag.h : drawDrag.y,
          width: Math.abs(drawDrag.w),
          height: Math.abs(drawDrag.h),
          color,
        })
      }
      setDrawDrag(null)
    }
    setMoving(null)
    setResizing(null)
  }

  function startMove(e: React.PointerEvent, a: Annotation) {
    if (tool !== "select") return
    e.stopPropagation()
    e.preventDefault()
    setSelected(a.id)
    const { x, y } = relCoords(e)
    setMoving({ id: a.id, startX: x, startY: y, annStartX: a.x, annStartY: a.y })
    wrapperRef.current?.setPointerCapture(e.pointerId)
  }

  function startResize(e: React.PointerEvent, a: Annotation) {
    e.stopPropagation()
    e.preventDefault()
    setSelected(a.id)
    const { x, y } = relCoords(e)
    if (a.type === "text") {
      const w = a.size * (a.text.length * 0.6)
      const h = a.size
      setResizing({ id: a.id, startX: x, startY: y, startW: w, startH: h })
    } else {
      setResizing({
        id: a.id,
        startX: x,
        startY: y,
        startW: a.width,
        startH: a.height,
      })
    }
    wrapperRef.current?.setPointerCapture(e.pointerId)
  }

  function annStyle(a: Annotation): React.CSSProperties {
    if (a.type === "text") {
      return {
        left: a.x,
        top: a.y,
        color: `rgb(${a.color.r * 255},${a.color.g * 255},${a.color.b * 255})`,
        fontSize: a.size,
        lineHeight: 1,
        fontFamily: FONT_CSS[a.font],
        fontWeight: a.bold ? 700 : 400,
        fontStyle: a.italic ? "italic" : "normal",
        whiteSpace: "pre",
      }
    }
    if (a.type === "rect") {
      return {
        left: a.x,
        top: a.y,
        width: a.width,
        height: a.height,
        backgroundColor: `rgba(${a.color.r * 255},${a.color.g * 255},${a.color.b * 255},0.4)`,
      }
    }
    return {
      left: a.x,
      top: a.y,
      width: a.width,
      height: a.height,
    }
  }

  const cursorClass =
    tool === "text"
      ? "cursor-text"
      : tool === "rect"
        ? "cursor-crosshair"
        : "cursor-default"

  function pageContent() {
    if (spec.kind === "blank") {
      return (
        <div
          className="bg-white"
          style={{
            width: pageSize.width,
            height: pageSize.height,
            transform:
              rotation === 0
                ? undefined
                : `rotate(${rotation}deg)`,
          }}
        />
      )
    }
    return (
      <Document file={spec.url} loading={null}>
        <Page
          pageIndex={spec.pageIndex}
          rotate={rotation}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          onLoadSuccess={(p) => setPageSize({ width: p.width, height: p.height })}
        />
      </Document>
    )
  }

  const rotated = rotation === 90 || rotation === 270
  const baseW = pageSize.width || 0
  const baseH = pageSize.height || 0
  const layoutW = rotated ? baseH : baseW
  const layoutH = rotated ? baseW : baseH
  const scaledW = layoutW ? layoutW * zoom : undefined
  const scaledH = layoutH ? layoutH * zoom : undefined

  return (
    <div
      className="h-full min-h-0 overflow-auto bg-muted/40 p-3 sm:p-6 md:p-8"
      onClick={() => setSelected(null)}
    >
      <div
        className="mx-auto"
        style={{ width: scaledW, height: scaledH }}
      >
        <div
          className="origin-top-left bg-white shadow-lg"
          style={{
            transform: `scale(${zoom})`,
            width: layoutW || undefined,
            height: layoutH || undefined,
          }}
        >
          <div
            ref={wrapperRef}
            className={cn("relative bg-white", cursorClass)}
            style={{
              touchAction: tool === "select" ? "auto" : "none",
              width: layoutW || undefined,
              height: layoutH || undefined,
            }}
            onClick={handlePageClick}
            onPointerDown={handlePagePointerDown}
            onPointerMove={handlePagePointerMove}
            onPointerUp={handlePagePointerUp}
            onPointerCancel={handlePagePointerUp}
          >
            {pageContent()}

            <div
              className="absolute inset-0"
              style={{ width: layoutW, height: layoutH }}
            >
            {pageAnns.map((a) => {
              const isSelected = selected === a.id
              return (
                <div
                  key={a.id}
                  data-ann
                  onPointerDown={(e) => startMove(e, a)}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelected(a.id)
                  }}
                  onDoubleClick={(e) => {
                    if (a.type !== "text") return
                    e.stopPropagation()
                    const next = window.prompt("Editar texto:", a.text)
                    if (next != null) onUpdate(a.id, { text: next } as Partial<Annotation>)
                  }}
                  className={cn(
                    "group absolute select-none touch-none",
                    tool === "select" && "cursor-move",
                    isSelected && "outline-2 outline-dashed outline-primary outline-offset-2"
                  )}
                  style={annStyle(a)}
                >
                  {a.type === "text" && a.text}
                  {a.type === "image" && (
                    <img
                      src={a.dataUrl}
                      alt=""
                      draggable={false}
                      style={{ width: "100%", height: "100%", display: "block" }}
                    />
                  )}
                  {isSelected && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onRemove(a.id)
                        setSelected(null)
                      }}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute -right-3 -top-3 flex size-6 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow"
                      title="Remover"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  )}
                  {isSelected && (a.type === "image" || a.type === "rect") && (
                    <div
                      onPointerDown={(e) => startResize(e, a)}
                      className="absolute -bottom-2 -right-2 size-5 cursor-nwse-resize touch-none rounded-sm border-2 border-primary bg-background"
                    />
                  )}
                </div>
              )
            })}
            {drawDrag && (
              <div
                className="pointer-events-none absolute border-2 border-dashed border-primary bg-primary/10"
                style={{
                  left: drawDrag.w < 0 ? drawDrag.x + drawDrag.w : drawDrag.x,
                  top: drawDrag.h < 0 ? drawDrag.y + drawDrag.h : drawDrag.y,
                  width: Math.abs(drawDrag.w),
                  height: Math.abs(drawDrag.h),
                }}
              />
            )}
          </div>
        </div>
      </div>
      </div>
    </div>
  )
}
