import { useState, type FormEvent } from "react"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog"
import { CodeDisplay, CodeInput, ErrorMessage, FairyHeader } from "@/components/my-bell/MyBellDialogParts"
import {
  INVALID_CODE_MESSAGE,
  dialogClass,
  footerClass,
  getMessage,
  outlineButtonClass,
  primaryButtonClass,
} from "@/components/my-bell/myBellConstants"
import { isValidBackupCode, normalizeBackupCode } from "@/lib/myBellServerBackup"
import { createShare, isShareableLink, loadShare, pickShareData, type MyBellShare } from "@/lib/myBellShare"
import { cn } from "@/lib/utils"
import { useMyBellStore } from "@/store/useMyBellStore"

const listClass = "max-h-60 space-y-3 overflow-y-auto rounded-2xl border border-pink-200 bg-white p-3"
const checkboxClass = "size-4 shrink-0 accent-pink-600"

function CopyButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      alert("복사하지 못했어요. 코드를 직접 선택해 복사해 주세요.")
    }
  }

  return (
    <Button type="button" variant="outline" className={outlineButtonClass} onClick={handleCopy}>
      {copied ? <Check /> : <Copy />}
      {copied ? "복사했어요" : "코드 복사"}
    </Button>
  )
}

function SendForm({ onClose }: { onClose: () => void }) {
  const categories = useMyBellStore((s) => s.categories)
  const links = useMyBellStore((s) => s.links)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [code, setCode] = useState("")

  const selected = pickShareData({ categories, links }, (link) => selectedIds.has(link.id))
  const groups = categories
    .map((category) => ({
      ...category,
      links: links.filter((link) => link.categoryId === category.id && isShareableLink(link)),
    }))
    .filter((group) => group.links.length > 0)
  const hasBookmarklet = links.some((link) => !isShareableLink(link))

  const toggle = (ids: number[], checked: boolean) => {
    const next = new Set(selectedIds)
    for (const id of ids) {
      if (checked) next.add(id)
      else next.delete(id)
    }
    setSelectedIds(next)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || selected.links.length === 0) return
    setBusy(true)
    setError("")
    try {
      setCode(await createShare(selected))
    } catch (e) {
      setError(getMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (code) {
    return (
      <>
        <FairyHeader
          title="공유 코드가 나왔어요!"
          description="받는 사람이 '공유받기'에 이 코드를 넣으면 돼요. 코드를 아는 사람은 누구나 볼 수 있고, 30일 뒤에 사라져요."
        />
        <CodeDisplay code={code} />
        <DialogFooter className={footerClass}>
          <CopyButton code={code} />
          <Button className={primaryButtonClass} onClick={onClose}>확인</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="grid min-w-0 gap-4">
      <FairyHeader title="골라서 공유하기" description="고른 링크만 담겨요. 할 일과 클릭 수는 공유되지 않아요." />
      {groups.length === 0 ? (
        <p className="rounded-2xl bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
          아직 공유할 수 있는 링크가 없어요
        </p>
      ) : (
        <fieldset disabled={busy} className={listClass}>
          <legend className="sr-only">공유할 링크</legend>
          {groups.map((group) => {
            const ids = group.links.map((link) => link.id)
            const count = ids.filter((id) => selectedIds.has(id)).length
            return (
              <div key={group.id}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-bold text-slate-800 hover:bg-pink-50">
                  <input
                    type="checkbox"
                    className={checkboxClass}
                    checked={count === ids.length}
                    ref={(input) => {
                      if (input) input.indeterminate = count > 0 && count < ids.length
                    }}
                    onChange={(event) => toggle(ids, event.target.checked)}
                  />
                  <span className="min-w-0 flex-1 truncate">{group.name}</span>
                  <span className="text-xs font-medium text-slate-500">{count}/{ids.length}</span>
                </label>
                <ul className="ml-4">
                  {group.links.map((link) => (
                    <li key={link.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-pink-50">
                        <input
                          type="checkbox"
                          className={checkboxClass}
                          checked={selectedIds.has(link.id)}
                          onChange={(event) => toggle([link.id], event.target.checked)}
                        />
                        <span className="min-w-0 flex-1 truncate" title={link.url}>{link.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </fieldset>
      )}
      {hasBookmarklet && (
        <p className="text-center text-xs text-slate-500">북마클릿은 안전을 위해 공유할 수 없어요.</p>
      )}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <DialogFooter className={footerClass}>
        <Button type="button" variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
        <Button type="submit" className={primaryButtonClass} disabled={busy || selected.links.length === 0}>
          {busy ? "만드는 중..." : `링크 ${selected.links.length}개 공유`}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ReceiveForm({ onClose }: { onClose: () => void }) {
  const appendData = useMyBellStore((s) => s.appendData)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [share, setShare] = useState<MyBellShare | null>(null)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const normalized = normalizeBackupCode(code)
    if (!isValidBackupCode(normalized)) {
      setError(INVALID_CODE_MESSAGE)
      return
    }
    setBusy(true)
    setError("")
    try {
      setShare(await loadShare(normalized))
    } catch (e) {
      setError(getMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleAdd = () => {
    if (!share) return
    try {
      appendData(share.categories, share.links)
      onClose()
    } catch {
      setError("브라우저에 저장하지 못했어요. 기존 데이터는 그대로예요.")
    }
  }

  if (share) {
    return (
      <>
        <FairyHeader
          title="링크가 도착했어요!"
          description="내 마이벨은 그대로 두고 아래 카테고리와 링크를 추가해요."
        />
        <ul className={listClass}>
          {share.categories.map((category) => (
            <li key={category.id}>
              <p className="truncate text-sm font-bold text-slate-800">{category.name}</p>
              <ul className="mt-1 space-y-1">
                {share.links.filter((link) => link.categoryId === category.id).map((link) => (
                  <li key={link.id} className="pl-3">
                    <p className="truncate text-sm text-slate-600">{link.title}</p>
                    <p className="truncate text-xs text-slate-500" title={link.url}>{link.url}</p>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <DialogFooter className={footerClass}>
          <Button variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
          <Button className={primaryButtonClass} onClick={handleAdd}>링크 {share.links.length}개 추가</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <FairyHeader title="공유받기" description="전달받은 공유 코드를 입력해 주세요." />
      <CodeInput value={code} onChange={setCode} disabled={busy} />
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <DialogFooter className={footerClass}>
        <Button type="button" variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
        <Button type="submit" className={primaryButtonClass} disabled={busy}>
          {busy ? "확인하는 중..." : "확인"}
        </Button>
      </DialogFooter>
    </form>
  )
}

const MODES = [
  { key: "send", label: "공유하기" },
  { key: "receive", label: "공유받기" },
] as const

/** 닫히면 내용이 언마운트되어 다음에 열 때 상태가 초기화된다. */
function ShareContent({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<(typeof MODES)[number]["key"]>("send")
  return (
    <>
      <div role="group" aria-label="공유 방식" className="mr-8 flex justify-self-start rounded-full bg-pink-100/70 p-1">
        {MODES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-bold transition-colors",
              mode === key ? "bg-white text-pink-700 shadow-sm" : "text-slate-600 hover:text-pink-700",
            )}
            onClick={() => setMode(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "send" ? <SendForm onClose={onClose} /> : <ReceiveForm onClose={onClose} />}
    </>
  )
}

export function MyBellShareDialog({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={dialogClass}>
        <ShareContent onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}
