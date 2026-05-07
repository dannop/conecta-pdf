import { useEffect, useRef, useState } from "react"
import { Document } from "react-pdf"
import {
  Bold,
  Download,
  FileSignature,
  Image as ImageIcon,
  Italic,
  Menu,
  MousePointer2,
  RotateCw,
  Square,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { PageSidebar } from "@/components/page-sidebar"
import { PdfCanvas, type Tool } from "@/components/pdf-canvas"
import { ConverterPanel } from "@/components/converter-panel"
import { ColorPicker } from "@/components/color-picker"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  applyEditsToPdf,
  pdfPageCount,
  type Annotation,
  type FontFamily,
  type ImageAnnotation,
  type PageEntry,
  type RGB,
} from "@/lib/pdf-ops"
import { getDocPageSize } from "@/components/pdf-thumb"
import { cn, downloadBlob } from "@/lib/utils"
import "@/lib/pdf-worker"

interface Props {
  file: File
  bytes: ArrayBuffer
  url: string
  onClose: () => void
}

interface ImportedDoc {
  key: string
  name: string
  url: string
  bytes: ArrayBuffer
  numPages: number
}

const DEFAULT_BLANK = { width: 595, height: 842 }

export function PdfEditor({ file, bytes, url, onClose }: Props) {
  const [numPages, setNumPages] = useState(0)
  const [pages, setPages] = useState<PageEntry[]>([])
  const [removed, setRemoved] = useState<Set<string>>(new Set())
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [imports, setImports] = useState<Record<string, ImportedDoc>>({})
  const [current, setCurrent] = useState(0)

  const [tool, setTool] = useState<Tool>("select")
  const [zoom, setZoom] = useState(1)
  const [textSize, setTextSize] = useState(16)
  const [color, setColor] = useState<RGB>({ r: 0, g: 0, b: 0 })
  const [fontFamily, setFontFamily] = useState<FontFamily>("helvetica")
  const [bold, setBold] = useState(false)
  const [italic, setItalic] = useState(false)
  const [saving, setSaving] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const importInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setPages([])
    setRemoved(new Set())
    setAnnotations([])
    setCurrent(0)
    Object.values(imports).forEach((i) => URL.revokeObjectURL(i.url))
    setImports({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url])

  useEffect(() => {
    return () => {
      Object.values(imports).forEach((i) => URL.revokeObjectURL(i.url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onLoad({ numPages: n }: { numPages: number }) {
    setNumPages(n)
    setPages(
      Array.from(
        { length: n },
        (_, i): PageEntry => ({
          id: crypto.randomUUID(),
          kind: "source",
          srcIdx: i,
          rotation: 0,
        })
      )
    )
  }

  function resolveUrl(entry: PageEntry): string | null {
    if (entry.kind === "source") return url
    if (entry.kind === "imported") return imports[entry.importKey]?.url ?? null
    return null
  }

  const visiblePages = pages.filter((p) => !removed.has(p.id))
  const currentEntry = visiblePages[current] ?? visiblePages[0] ?? null

  function rotate(id: string) {
    setPages((arr) =>
      arr.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    )
  }
  function deletePage(id: string) {
    setRemoved((s) => {
      const n = new Set(s)
      n.add(id)
      return n
    })
  }
  function move(from: number, dir: -1 | 1) {
    const fromEntry = visiblePages[from]
    const toEntry = visiblePages[from + dir]
    if (!fromEntry || !toEntry) return
    setPages((arr) => {
      const ai = arr.findIndex((p) => p.id === fromEntry.id)
      const bi = arr.findIndex((p) => p.id === toEntry.id)
      const next = [...arr]
      ;[next[ai], next[bi]] = [next[bi], next[ai]]
      return next
    })
    if (current === from) setCurrent(from + dir)
    else if (current === from + dir) setCurrent(from)
  }

  async function addBlankPage() {
    let size = DEFAULT_BLANK
    if (currentEntry && currentEntry.kind !== "blank") {
      const u = resolveUrl(currentEntry)
      const idx =
        currentEntry.kind === "source"
          ? currentEntry.srcIdx
          : currentEntry.importIdx
      if (u) {
        try {
          const s = await getDocPageSize(u, idx)
          size = { width: s.width, height: s.height }
        } catch {
          /* fall back to A4 */
        }
      }
    } else if (currentEntry && currentEntry.kind === "blank") {
      size = { width: currentEntry.width, height: currentEntry.height }
    }
    const newEntry: PageEntry = {
      id: crypto.randomUUID(),
      kind: "blank",
      width: size.width,
      height: size.height,
      rotation: 0,
    }
    setPages((arr) => {
      if (!currentEntry) return [...arr, newEntry]
      const i = arr.findIndex((p) => p.id === currentEntry.id)
      const next = [...arr]
      next.splice(i + 1, 0, newEntry)
      return next
    })
  }

  async function importPdf(f: File) {
    const buf = await f.arrayBuffer()
    const objUrl = URL.createObjectURL(f)
    const count = await pdfPageCount(buf.slice(0))
    const key = crypto.randomUUID()
    const doc: ImportedDoc = {
      key,
      name: f.name,
      url: objUrl,
      bytes: buf,
      numPages: count,
    }
    setImports((m) => ({ ...m, [key]: doc }))
    const newEntries: PageEntry[] = Array.from({ length: count }, (_, i) => ({
      id: crypto.randomUUID(),
      kind: "imported",
      importKey: key,
      importIdx: i,
      rotation: 0,
    }))
    setPages((arr) => [...arr, ...newEntries])
  }

  function fileToDataUrl(f: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result as string)
      r.onerror = reject
      r.readAsDataURL(f)
    })
  }

  async function insertImage(f: File) {
    if (!currentEntry) return
    const dataUrl = await fileToDataUrl(f)
    const mime: ImageAnnotation["mimeType"] =
      f.type === "image/jpeg" || f.type === "image/jpg" ? "image/jpeg" : "image/png"
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const im = new Image()
      im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight })
      im.src = dataUrl
    })
    const target = 240
    const ratio = dims.w / dims.h
    const w = ratio >= 1 ? target : target * ratio
    const h = ratio >= 1 ? target / ratio : target
    setAnnotations((arr) => [
      ...arr,
      {
        id: crypto.randomUUID(),
        type: "image",
        pageId: currentEntry.id,
        x: 60,
        y: 60,
        width: w,
        height: h,
        dataUrl,
        mimeType: mime,
      },
    ])
    setTool("select")
  }

  function updateAnn(id: string, patch: Partial<Annotation>) {
    setAnnotations((arr) =>
      arr.map((a) => (a.id === id ? ({ ...a, ...patch } as Annotation) : a))
    )
  }

  async function save() {
    setSaving(true)
    try {
      const importsBytes: Record<string, ArrayBuffer> = {}
      for (const k of Object.keys(imports)) {
        importsBytes[k] = imports[k].bytes.slice(0)
      }
      const out = await applyEditsToPdf(bytes.slice(0), importsBytes, {
        pages,
        removed,
        annotations,
      })
      downloadBlob(
        new Blob([out as BlobPart], { type: "application/pdf" }),
        file.name.replace(/\.pdf$/i, "") + "-editado.pdf"
      )
    } catch (err) {
      console.error(err)
      alert("Falha ao salvar: " + (err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b bg-card px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir páginas"
            >
              <Menu className="size-5" />
            </Button>
            <div className="hidden size-9 items-center justify-center rounded-md bg-primary text-primary-foreground sm:flex">
              <FileSignature className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold">{file.name}</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                {numPages} páginas no original · {(file.size / 1024).toFixed(0)} KB
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Button onClick={save} disabled={saving} size="sm" className="sm:h-9">
              <Download className="size-4" />
              <span className="hidden sm:inline">
                {saving ? "Salvando..." : "Baixar PDF editado"}
              </span>
              <span className="sm:hidden">{saving ? "..." : "Salvar"}</span>
            </Button>
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
              <X className="size-4" />
            </Button>
          </div>
        </header>

        <Document
          file={url}
          onLoadSuccess={onLoad}
          loading={null}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {numPages > 0 && (
            <Tabs defaultValue="edit" className="flex flex-1 flex-col overflow-hidden">
              <div className="border-b bg-card px-4">
                <TabsList className="h-9">
                  <TabsTrigger value="edit">Editor</TabsTrigger>
                  <TabsTrigger value="convert">Converter</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="edit" className="relative m-0 flex flex-1 overflow-hidden">
                {sidebarOpen && (
                  <button
                    aria-label="Fechar páginas"
                    onClick={() => setSidebarOpen(false)}
                    className="absolute inset-0 z-30 bg-black/50 md:hidden"
                  />
                )}
                <aside
                  className={cn(
                    "absolute inset-y-0 left-0 z-40 transform transition-transform md:relative md:translate-x-0",
                    sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
                  )}
                >
                  <PageSidebar
                    pages={pages}
                    removed={removed}
                    current={current}
                    resolveUrl={resolveUrl}
                    onSelect={(i) => {
                      setCurrent(i)
                      setSidebarOpen(false)
                    }}
                    onRotate={rotate}
                    onDelete={deletePage}
                    onMove={move}
                    onAddBlank={addBlankPage}
                    onImportPdf={() => importInputRef.current?.click()}
                    onClose={() => setSidebarOpen(false)}
                  />
                </aside>

                <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                  <div className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b bg-card px-2 py-1.5 sm:px-3 [&>*]:shrink-0">
                    <ToolButton
                      label="Selecionar / mover"
                      active={tool === "select"}
                      onClick={() => setTool("select")}
                    >
                      <MousePointer2 className="size-4" />
                    </ToolButton>
                    <ToolButton
                      label="Texto"
                      active={tool === "text"}
                      onClick={() => setTool("text")}
                    >
                      <Type className="size-4" />
                    </ToolButton>
                    <ToolButton
                      label="Destacar"
                      active={tool === "rect"}
                      onClick={() => setTool("rect")}
                    >
                      <Square className="size-4" />
                    </ToolButton>
                    <ToolButton
                      label="Inserir imagem"
                      active={false}
                      onClick={() => imageInputRef.current?.click()}
                    >
                      <ImageIcon className="size-4" />
                    </ToolButton>

                    <Separator orientation="vertical" className="mx-2 h-6" />

                    <Select
                      value={fontFamily}
                      onValueChange={(v) => setFontFamily(v as FontFamily)}
                    >
                      <SelectTrigger className="h-8 w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="helvetica">Helvetica</SelectItem>
                        <SelectItem value="times">Times Roman</SelectItem>
                        <SelectItem value="courier">Courier</SelectItem>
                      </SelectContent>
                    </Select>

                    <ToolButton
                      label="Negrito"
                      active={bold}
                      onClick={() => setBold((v) => !v)}
                    >
                      <Bold className="size-4" />
                    </ToolButton>
                    <ToolButton
                      label="Itálico"
                      active={italic}
                      onClick={() => setItalic((v) => !v)}
                    >
                      <Italic className="size-4" />
                    </ToolButton>

                    <Select
                      value={String(textSize)}
                      onValueChange={(v) => setTextSize(Number(v))}
                    >
                      <SelectTrigger className="h-8 w-20">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {[8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((s) => (
                          <SelectItem key={s} value={String(s)}>
                            {s}px
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Separator orientation="vertical" className="mx-2 h-6" />

                    <ColorPicker value={color} onChange={setColor} />

                    <Separator orientation="vertical" className="mx-2 h-6" />

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => currentEntry && rotate(currentEntry.id)}
                      disabled={!currentEntry}
                    >
                      <RotateCw className="size-4" /> Girar
                    </Button>

                    <div className="ml-auto flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}
                      >
                        <ZoomOut className="size-4" />
                      </Button>
                      <span className="w-12 text-center text-xs tabular-nums">
                        {Math.round(zoom * 100)}%
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => setZoom((z) => Math.min(3, z + 0.1))}
                      >
                        <ZoomIn className="size-4" />
                      </Button>
                    </div>
                  </div>

                  {currentEntry ? (
                    <PdfCanvas
                      spec={
                        currentEntry.kind === "blank"
                          ? {
                              kind: "blank",
                              width: currentEntry.width,
                              height: currentEntry.height,
                            }
                          : {
                              kind: "doc",
                              url: resolveUrl(currentEntry)!,
                              pageIndex:
                                currentEntry.kind === "source"
                                  ? currentEntry.srcIdx
                                  : currentEntry.importIdx,
                            }
                      }
                      pageId={currentEntry.id}
                      rotation={currentEntry.rotation}
                      zoom={zoom}
                      tool={tool}
                      textSize={textSize}
                      color={color}
                      fontFamily={fontFamily}
                      bold={bold}
                      italic={italic}
                      annotations={annotations}
                      onAdd={(a) => setAnnotations((arr) => [...arr, a])}
                      onUpdate={updateAnn}
                      onRemove={(id) =>
                        setAnnotations((arr) => arr.filter((x) => x.id !== id))
                      }
                    />
                  ) : (
                    <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                      Todas as páginas foram removidas.
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="convert" className="m-0 overflow-y-auto">
                <ConverterPanel bytes={bytes} filename={file.name} />
              </TabsContent>
            </Tabs>
          )}
        </Document>

        <input
          ref={importInputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) importPdf(f)
            e.target.value = ""
          }}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) insertImage(f)
            e.target.value = ""
          }}
        />
      </div>
    </TooltipProvider>
  )
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon"
          variant={active ? "default" : "ghost"}
          className="size-8"
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
