import { useState } from "react"
import {
  FileImage,
  FileText,
  FileCode,
  FileJson,
  Download,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  pdfMetadata,
  pdfToHtml,
  pdfToImages,
  pdfToText,
} from "@/lib/pdf-ops"
import { downloadBlob } from "@/lib/utils"

interface Props {
  bytes: ArrayBuffer
  filename: string
}

type Format = "png" | "txt" | "html" | "json"

const FORMATS: Array<{
  id: Format
  label: string
  description: string
  icon: typeof FileImage
}> = [
  { id: "png", label: "Imagens PNG", description: "Renderiza cada página como imagem.", icon: FileImage },
  { id: "txt", label: "Texto puro", description: "Extrai todo o conteúdo textual.", icon: FileText },
  { id: "html", label: "HTML", description: "Documento HTML formatado.", icon: FileCode },
  { id: "json", label: "Metadata JSON", description: "Informações e metadados do PDF.", icon: FileJson },
]

export function ConverterPanel({ bytes, filename }: Props) {
  const [busy, setBusy] = useState<Format | null>(null)
  const baseName = filename.replace(/\.pdf$/i, "")

  async function convert(fmt: Format) {
    setBusy(fmt)
    try {
      // copy buffer because pdfjs detaches it
      const copy = bytes.slice(0)
      if (fmt === "png") {
        const blobs = await pdfToImages(copy)
        blobs.forEach((b, i) => downloadBlob(b, `${baseName}-page-${i + 1}.png`))
      } else if (fmt === "txt") {
        const text = await pdfToText(copy)
        downloadBlob(new Blob([text], { type: "text/plain" }), `${baseName}.txt`)
      } else if (fmt === "html") {
        const html = await pdfToHtml(copy)
        downloadBlob(new Blob([html], { type: "text/html" }), `${baseName}.html`)
      } else if (fmt === "json") {
        const meta = await pdfMetadata(copy)
        downloadBlob(
          new Blob([JSON.stringify(meta, null, 2)], { type: "application/json" }),
          `${baseName}.json`
        )
      }
    } catch (err) {
      console.error(err)
      alert("Falha na conversão: " + (err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4 p-6">
      <div>
        <h2 className="text-lg font-semibold">Converter PDF</h2>
        <p className="text-sm text-muted-foreground">
          Escolha o formato de saída. A conversão acontece localmente no navegador.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FORMATS.map(({ id, label, description, icon: Icon }) => (
          <Card key={id} className="transition-colors hover:border-primary/50">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </div>
                <div>
                  <CardTitle className="text-base">{label}</CardTitle>
                  <CardDescription className="text-xs">{description}</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() => convert(id)}
                disabled={busy !== null}
                className="w-full"
                size="sm"
              >
                {busy === id ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Convertendo...
                  </>
                ) : (
                  <>
                    <Download className="size-4" /> Converter e baixar
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
