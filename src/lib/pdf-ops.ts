import { PDFDocument, StandardFonts, rgb, degrees } from "pdf-lib"
import { pdfjs } from "@/lib/pdf-worker"

export type RGB = { r: number; g: number; b: number }
export type FontFamily = "helvetica" | "times" | "courier"

export interface BaseAnnotation {
  id: string
  pageId: string
  x: number
  y: number
}

export interface TextAnnotation extends BaseAnnotation {
  type: "text"
  text: string
  size: number
  color: RGB
  font: FontFamily
  bold: boolean
  italic: boolean
}

export interface RectAnnotation extends BaseAnnotation {
  type: "rect"
  width: number
  height: number
  color: RGB
}

export interface ImageAnnotation extends BaseAnnotation {
  type: "image"
  width: number
  height: number
  dataUrl: string
  mimeType: "image/png" | "image/jpeg"
}

export type Annotation = TextAnnotation | RectAnnotation | ImageAnnotation

export type PageEntry =
  | { id: string; kind: "source"; srcIdx: number; rotation: number }
  | { id: string; kind: "blank"; width: number; height: number; rotation: number }
  | { id: string; kind: "imported"; importKey: string; importIdx: number; rotation: number }

export interface EditorState {
  pages: PageEntry[]
  removed: Set<string>
  annotations: Annotation[]
}

function fontKey(family: FontFamily, bold: boolean, italic: boolean): StandardFonts {
  if (family === "helvetica") {
    if (bold && italic) return StandardFonts.HelveticaBoldOblique
    if (bold) return StandardFonts.HelveticaBold
    if (italic) return StandardFonts.HelveticaOblique
    return StandardFonts.Helvetica
  }
  if (family === "times") {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic
    if (bold) return StandardFonts.TimesRomanBold
    if (italic) return StandardFonts.TimesRomanItalic
    return StandardFonts.TimesRoman
  }
  if (bold && italic) return StandardFonts.CourierBoldOblique
  if (bold) return StandardFonts.CourierBold
  if (italic) return StandardFonts.CourierOblique
  return StandardFonts.Courier
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(",")
  const b64 = dataUrl.slice(comma + 1)
  const bin = atob(b64)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return u8
}

export async function applyEditsToPdf(
  originalBytes: ArrayBuffer,
  imports: Record<string, ArrayBuffer>,
  state: EditorState
): Promise<Uint8Array> {
  const orig = await PDFDocument.load(originalBytes)
  const importedDocs: Record<string, PDFDocument> = {}
  for (const k of Object.keys(imports)) {
    importedDocs[k] = await PDFDocument.load(imports[k])
  }

  const out = await PDFDocument.create()
  const fontCache = new Map<StandardFonts, Awaited<ReturnType<typeof out.embedFont>>>()
  async function getFont(name: StandardFonts) {
    if (!fontCache.has(name)) fontCache.set(name, await out.embedFont(name))
    return fontCache.get(name)!
  }

  const pageList = state.pages.filter((p) => !state.removed.has(p.id))

  for (const entry of pageList) {
    let page
    if (entry.kind === "source") {
      const [copied] = await out.copyPages(orig, [entry.srcIdx])
      page = copied
      out.addPage(page)
    } else if (entry.kind === "imported") {
      const doc = importedDocs[entry.importKey]
      if (!doc) continue
      const [copied] = await out.copyPages(doc, [entry.importIdx])
      page = copied
      out.addPage(page)
    } else {
      page = out.addPage([entry.width, entry.height])
    }
    if (entry.rotation) page.setRotation(degrees(entry.rotation))

    const pageAnns = state.annotations.filter((a) => a.pageId === entry.id)
    for (const a of pageAnns) {
      if (a.type === "text") {
        const font = await getFont(fontKey(a.font, a.bold, a.italic))
        page.drawText(a.text, {
          x: a.x,
          y: page.getHeight() - a.y - a.size,
          size: a.size,
          font,
          color: rgb(a.color.r, a.color.g, a.color.b),
        })
      } else if (a.type === "rect") {
        page.drawRectangle({
          x: a.x,
          y: page.getHeight() - a.y - a.height,
          width: a.width,
          height: a.height,
          color: rgb(a.color.r, a.color.g, a.color.b),
          opacity: 0.4,
        })
      } else {
        const bytes = dataUrlToBytes(a.dataUrl)
        const img =
          a.mimeType === "image/png"
            ? await out.embedPng(bytes)
            : await out.embedJpg(bytes)
        page.drawImage(img, {
          x: a.x,
          y: page.getHeight() - a.y - a.height,
          width: a.width,
          height: a.height,
        })
      }
    }
  }
  return await out.save()
}

export async function pdfPageCount(bytes: ArrayBuffer): Promise<number> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise
  const n = doc.numPages
  await doc.destroy()
  return n
}

export async function pdfToImages(
  bytes: ArrayBuffer,
  scale = 2
): Promise<Blob[]> {
  const data = new Uint8Array(bytes)
  const doc = await pdfjs.getDocument({ data }).promise
  const blobs: Blob[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement("canvas")
    canvas.width = viewport.width
    canvas.height = viewport.height
    const ctx = canvas.getContext("2d")!
    await page.render({ canvasContext: ctx, viewport, canvas }).promise
    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/png")
    )
    blobs.push(blob)
  }
  return blobs
}

export async function pdfToText(bytes: ArrayBuffer): Promise<string> {
  const data = new Uint8Array(bytes)
  const doc = await pdfjs.getDocument({ data }).promise
  let out = ""
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const strings = content.items
      .map((it) => ("str" in it ? (it as { str: string }).str : ""))
      .filter(Boolean)
    out += `\n\n--- Page ${i} ---\n` + strings.join(" ")
  }
  return out.trim()
}

export async function pdfToHtml(bytes: ArrayBuffer): Promise<string> {
  const text = await pdfToText(bytes)
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
  const pages = escaped.split(/--- Page \d+ ---/).filter(Boolean)
  const body = pages
    .map(
      (p, i) =>
        `<section><h2>Page ${i + 1}</h2><p>${p
          .trim()
          .replace(/\n+/g, "</p><p>")}</p></section>`
    )
    .join("\n")
  return `<!doctype html><html><head><meta charset="utf-8"><title>Converted PDF</title><style>body{font-family:system-ui;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6}section{margin-bottom:2rem;border-bottom:1px solid #eee;padding-bottom:1rem}</style></head><body>${body}</body></html>`
}

export async function pdfMetadata(bytes: ArrayBuffer) {
  const data = new Uint8Array(bytes)
  const doc = await pdfjs.getDocument({ data }).promise
  const meta = await doc.getMetadata()
  return {
    pages: doc.numPages,
    info: meta.info,
    metadata: meta.metadata
      ? (meta.metadata as unknown as { getAll: () => unknown }).getAll()
      : null,
  }
}
