import type { ReactNode } from "react"
import { Heart, Sparkles } from "lucide-react"
import linkerbellImg from "@/assets/linkerbell.png"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { CODE_MAX_LENGTH } from "@/lib/myBellServerBackup"

export function FairyHeader({ title, description }: { title: string; description: string }) {
  return (
    <DialogHeader className="items-center gap-2 text-center">
      <div aria-hidden="true" className="relative mb-1">
        <div className="size-18 overflow-hidden rounded-full border-4 border-pink-100 bg-white shadow-md shadow-pink-200/60">
          <img src={linkerbellImg} alt="" className="size-full object-contain p-1" />
        </div>
        <Sparkles className="absolute -right-3 top-0 size-5 text-amber-400" />
        <Heart className="absolute -left-3 bottom-1 size-4 -rotate-12 fill-pink-300 text-pink-300" />
      </div>
      <DialogTitle className="text-xl font-bold text-slate-800">{title}</DialogTitle>
      <DialogDescription className="break-keep leading-relaxed">{description}</DialogDescription>
    </DialogHeader>
  )
}

export function ErrorMessage({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="break-keep rounded-2xl bg-red-50 px-3 py-2 text-center text-sm text-red-700">
      {children}
    </p>
  )
}

interface CodeInputProps {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}

export function CodeInput({ value, onChange, disabled }: CodeInputProps) {
  return (
    <Input
      autoFocus
      aria-label="마이벨 코드"
      autoComplete="off"
      spellCheck={false}
      maxLength={CODE_MAX_LENGTH}
      className="h-14 rounded-2xl border-2 border-dashed border-pink-300 bg-white text-center font-mono text-2xl font-bold uppercase tracking-[0.25em] text-slate-800 focus-visible:border-pink-400 focus-visible:ring-pink-200 md:text-2xl"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export function CodeDisplay({ code }: { code: string }) {
  return (
    <p className="break-all rounded-2xl border-2 border-dashed border-pink-300 bg-white px-3 py-4 text-center font-mono text-3xl font-bold tracking-[0.25em] text-pink-700 select-all">
      {code}
    </p>
  )
}
