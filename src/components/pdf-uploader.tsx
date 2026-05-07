import { useDropzone } from "react-dropzone"
import { FileUp, FileText } from "lucide-react"
import { Card } from "@/components/ui/card"
import { cn, formatBytes } from "@/lib/utils"

interface Props {
  onFile: (file: File) => void
}

export function PdfUploader({ onFile }: Props) {
  const { getRootProps, getInputProps, isDragActive, acceptedFiles } = useDropzone({
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    onDrop: (files) => files[0] && onFile(files[0]),
  })

  return (
    <div className="flex h-full items-center justify-center p-8">
      <Card className="w-full max-w-2xl">
        <div
          {...getRootProps()}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed p-16 text-center transition-colors",
            isDragActive
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50 hover:bg-accent/40"
          )}
        >
          <input {...getInputProps()} />
          <div className="flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary">
            <FileUp className="size-8" />
          </div>
          <div>
            <p className="text-lg font-semibold">
              {isDragActive ? "Solte o PDF aqui" : "Arraste seu PDF para começar"}
            </p>
            <p className="text-sm text-muted-foreground">
              Ou clique para selecionar um arquivo do seu computador
            </p>
          </div>
          {acceptedFiles[0] && (
            <div className="mt-2 flex items-center gap-2 rounded-md border bg-muted px-3 py-2 text-sm">
              <FileText className="size-4" />
              <span className="font-medium">{acceptedFiles[0].name}</span>
              <span className="text-muted-foreground">
                · {formatBytes(acceptedFiles[0].size)}
              </span>
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}
