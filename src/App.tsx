import { useState } from "react"
import { PdfUploader } from "@/components/pdf-uploader"
import { PdfEditor } from "@/components/pdf-editor"
import { ThemeToggle } from "@/components/theme-toggle"
import { FileSignature } from "lucide-react"

interface LoadedFile {
  file: File
  bytes: ArrayBuffer
  url: string
}

export default function App() {
  const [loaded, setLoaded] = useState<LoadedFile | null>(null)

  async function handleFile(file: File) {
    const bytes = await file.arrayBuffer()
    const url = URL.createObjectURL(file)
    if (loaded) URL.revokeObjectURL(loaded.url)
    setLoaded({ file, bytes, url })
  }

  function close() {
    if (loaded) URL.revokeObjectURL(loaded.url)
    setLoaded(null)
  }

  if (loaded) {
    return (
      <PdfEditor
        file={loaded.file}
        bytes={loaded.bytes}
        url={loaded.url}
        onClose={close}
      />
    )
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b bg-card px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileSignature className="size-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Conecta PDF</h1>
            <p className="text-xs text-muted-foreground">
              Edição e conversão de PDF — 100% no seu navegador
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>
      <main className="flex-1">
        <PdfUploader onFile={handleFile} />
      </main>
    </div>
  )
}
