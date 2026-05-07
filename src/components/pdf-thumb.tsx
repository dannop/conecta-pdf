import { useEffect, useRef, useState } from "react"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { pdfjs } from "@/lib/pdf-worker"

const docCache = new Map<string, Promise<PDFDocumentProxy>>()

function loadDoc(url: string): Promise<PDFDocumentProxy> {
  let p = docCache.get(url)
  if (!p) {
    p = pdfjs.getDocument(url).promise
    docCache.set(url, p)
  }
  return p
}

export function PdfThumb({
  url,
  pageIndex,
  width,
  rotation = 0,
}: {
  url: string
  pageIndex: number
  width: number
  rotation?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ w: width, h: Math.round(width * 1.41) })

  useEffect(() => {
    let canceled = false
    let renderTask: { cancel?: () => void; promise?: Promise<unknown> } | null = null
    ;(async () => {
      try {
        const doc = await loadDoc(url)
        const page = await doc.getPage(pageIndex + 1)
        const baseViewport = page.getViewport({ scale: 1, rotation })
        const scale = width / baseViewport.width
        const viewport = page.getViewport({ scale, rotation })
        if (canceled) return
        const canvas = canvasRef.current
        if (!canvas) return
        canvas.width = viewport.width
        canvas.height = viewport.height
        setSize({ w: viewport.width, h: viewport.height })
        const ctx = canvas.getContext("2d")!
        renderTask = page.render({ canvasContext: ctx, viewport, canvas })
        await renderTask.promise
      } catch {
        /* cancelled or invalid page */
      }
    })()
    return () => {
      canceled = true
      try {
        renderTask?.cancel?.()
      } catch {
        /* ignore */
      }
    }
  }, [url, pageIndex, width, rotation])

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size.w, height: size.h, display: "block" }}
    />
  )
}

export function BlankThumb({
  width,
  height,
  displayWidth,
}: {
  width: number
  height: number
  displayWidth: number
}) {
  const ratio = displayWidth / width
  return (
    <div
      className="bg-white border border-border"
      style={{ width: displayWidth, height: Math.round(height * ratio) }}
    />
  )
}

export async function getDocPageSize(
  url: string,
  pageIndex: number
): Promise<{ width: number; height: number }> {
  const doc = await loadDoc(url)
  const page = await doc.getPage(pageIndex + 1)
  const v = page.getViewport({ scale: 1 })
  return { width: v.width, height: v.height }
}
