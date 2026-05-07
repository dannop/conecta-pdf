import { ArrowDown, ArrowUp, FilePlus2, FileText, Plus, RotateCw, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { BlankThumb, PdfThumb } from "@/components/pdf-thumb"
import type { PageEntry } from "@/lib/pdf-ops"

interface Props {
  pages: PageEntry[]
  removed: Set<string>
  current: number
  resolveUrl: (entry: PageEntry) => string | null
  onSelect: (idx: number) => void
  onRotate: (id: string) => void
  onDelete: (id: string) => void
  onMove: (from: number, dir: -1 | 1) => void
  onAddBlank: () => void
  onImportPdf: () => void
  onClose?: () => void
}

export function PageSidebar({
  pages,
  removed,
  current,
  resolveUrl,
  onSelect,
  onRotate,
  onDelete,
  onMove,
  onAddBlank,
  onImportPdf,
  onClose,
}: Props) {
  return (
    <div className="flex h-full w-64 max-w-[80vw] flex-col border-r bg-muted/30">
      <div className="border-b px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Páginas</h3>
            <p className="text-xs text-muted-foreground">
              {pages.filter((p) => !removed.has(p.id)).length} ativas
            </p>
          </div>
          {onClose && (
            <Button
              size="icon"
              variant="ghost"
              className="size-7 md:hidden"
              onClick={onClose}
              aria-label="Fechar"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
        <div className="mt-2 flex gap-1">
          <Button
            size="sm"
            variant="outline"
            className="h-7 flex-1 px-2 text-xs"
            onClick={onAddBlank}
          >
            <Plus className="size-3" /> Em branco
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 flex-1 px-2 text-xs"
            onClick={onImportPdf}
          >
            <FilePlus2 className="size-3" /> Anexar PDF
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        <div className="flex flex-col gap-3">
          {pages.map((entry, position) => {
            const isRemoved = removed.has(entry.id)
            const isActive = current === position
            const url = resolveUrl(entry)
            const idx = entry.kind === "source" ? entry.srcIdx : entry.kind === "imported" ? entry.importIdx : 0
            return (
              <div
                key={entry.id}
                className={cn(
                  "group relative rounded-md border bg-background p-2 transition-all",
                  isRemoved && "opacity-40",
                  isActive && "ring-2 ring-primary"
                )}
              >
                <button
                  onClick={() => onSelect(position)}
                  className="block w-full overflow-hidden rounded"
                >
                  {entry.kind === "blank" ? (
                    <BlankThumb width={entry.width} height={entry.height} displayWidth={200} />
                  ) : url ? (
                    <PdfThumb url={url} pageIndex={idx} width={200} rotation={entry.rotation} />
                  ) : (
                    <BlankThumb width={595} height={842} displayWidth={200} />
                  )}
                </button>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    #{position + 1}
                    {entry.kind === "blank" && (
                      <span className="rounded bg-muted px-1 text-[10px]">novo</span>
                    )}
                    {entry.kind === "imported" && (
                      <span className="rounded bg-muted px-1 text-[10px]" title="Importado">
                        <FileText className="size-3" />
                      </span>
                    )}
                  </span>
                  <div className="flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6"
                      onClick={() => onMove(position, -1)}
                      disabled={position === 0}
                    >
                      <ArrowUp className="size-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6"
                      onClick={() => onMove(position, 1)}
                      disabled={position === pages.length - 1}
                    >
                      <ArrowDown className="size-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6"
                      onClick={() => onRotate(entry.id)}
                    >
                      <RotateCw className="size-3" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-6 text-destructive hover:text-destructive"
                      onClick={() => onDelete(entry.id)}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
