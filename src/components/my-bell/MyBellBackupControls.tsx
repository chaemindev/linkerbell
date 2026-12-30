import { useState, type FormEvent } from "react"
import { ArrowDown, CloudDownload, Folder, Heart, Link2, ListChecks, RefreshCw, SearchCheck, Send, Sparkles } from "lucide-react"
import linkerbellImg from "@/assets/linkerbell.png"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog"
import { CodeDisplay, CodeInput, ErrorMessage, FairyHeader } from "@/components/my-bell/MyBellDialogParts"
import { MyBellShareDialog } from "@/components/my-bell/MyBellShareDialog"
import {
  INVALID_CODE_MESSAGE,
  dialogClass,
  footerClass,
  getMessage,
  outlineButtonClass,
  primaryButtonClass,
} from "@/components/my-bell/myBellConstants"
import { cn } from "@/lib/utils"
import { getCurrentMyBellData, restoreMyBellBackup, type MyBellBackup } from "@/lib/myBellBackup"
import {
  BackupCodeTakenError,
  generateBackupCode,
  getSavedBackupCode,
  isBackupCodeTaken,
  isValidBackupCode,
  loadServerBackup,
  normalizeBackupCode,
  rememberBackupCode,
  saveServerBackup,
} from "@/lib/myBellServerBackup"

const formatSavedAt = (savedAt: string) =>
  new Date(savedAt).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" })

function DataSummary({ label, data, highlight = false }: {
  label: string
  data: MyBellBackup
  highlight?: boolean
}) {
  const items = [
    { icon: Folder, name: "카테고리", count: data.categories.length },
    { icon: Link2, name: "링크", count: data.links.length },
    { icon: ListChecks, name: "할 일", count: data.todos.length },
  ]
  return (
    <div className={cn("rounded-2xl border p-3", highlight ? "border-pink-200 bg-pink-50" : "border-slate-200 bg-white")}>
      <p className={cn("mb-2 text-xs font-bold", highlight ? "text-pink-700" : "text-slate-500")}>{label}</p>
      <ul className="grid grid-cols-3 gap-2 text-xs text-slate-600">
        {items.map(({ icon: Icon, name, count }) => (
          <li key={name} className="flex items-center justify-center gap-1">
            <Icon aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            {name} <strong className="text-slate-800">{count}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

const codeActionClass = "rounded-full text-pink-700 hover:bg-pink-50 hover:text-pink-800"

function SaveForm({ onClose }: { onClose: () => void }) {
  const [savedCode, setSavedCode] = useState(getSavedBackupCode)
  const [code, setCode] = useState(() => savedCode ?? generateBackupCode())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)
  const [checked, setChecked] = useState<{ code: string; taken: boolean } | null>(null)

  const normalized = normalizeBackupCode(code)
  // 코드를 고치면 이전 확인 결과는 무효가 된다.
  const checkResult = checked?.code === normalized ? checked : null

  const changeCode = (value: string) => {
    setCode(value)
    setError("")
  }

  const handleCheck = async () => {
    if (!isValidBackupCode(normalized)) {
      setError(INVALID_CODE_MESSAGE)
      return
    }
    setBusy(true)
    setError("")
    try {
      setChecked({ code: normalized, taken: await isBackupCodeTaken(normalized) })
    } catch (e) {
      setError(getMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || checkResult?.taken) return
    if (!isValidBackupCode(normalized)) {
      setError(INVALID_CODE_MESSAGE)
      return
    }
    setBusy(true)
    setError("")
    try {
      await saveServerBackup(normalized, getCurrentMyBellData())
      setSavedCode(normalized)
      setDone(true)
    } catch (e) {
      if (e instanceof BackupCodeTakenError) setChecked({ code: normalized, taken: true })
      else setError(getMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <>
        <FairyHeader
          title="마이벨을 저장했어요!"
          description="불러올 때 이 코드가 필요해요. 쿠키를 지우면 코드도 사라지고 다시 찾을 수 없으니 따로 적어 두세요."
        />
        <CodeDisplay code={normalized} />
        <DialogFooter className={footerClass}>
          <Button className={primaryButtonClass} onClick={onClose}>확인</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <FairyHeader
        title="마이벨 저장하기"
        description="아래 코드만 있으면 어디서든 내 마이벨을 다시 만날 수 있어요."
      />
      <div className="grid gap-3">
        <div className="grid justify-items-center gap-1">
          <CodeInput value={code} onChange={changeCode} disabled={busy} />
          <div className="flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={codeActionClass}
              disabled={busy}
              onClick={() => changeCode(generateBackupCode())}
            >
              <RefreshCw />
              새 코드 뽑기
            </Button>
            {normalized !== savedCode && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={codeActionClass}
                disabled={busy}
                onClick={handleCheck}
              >
                <SearchCheck />
                중복 확인
              </Button>
            )}
          </div>
          {checkResult && !checkResult.taken && (
            <p role="status" className="text-sm font-medium text-emerald-700">사용할 수 있는 코드예요!</p>
          )}
        </div>
        {checkResult?.taken && <ErrorMessage>{new BackupCodeTakenError().message}</ErrorMessage>}
        <p className="break-keep rounded-2xl bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          <strong>보안을 위해 자동 발급된 코드를 사용하는 것을 권장해요.</strong> 직접 바꿀 수도 있지만
          1234, 생일, 사번처럼 짐작하기 쉬운 코드를 쓰면 다른 사람이 내 데이터를 보거나 바꿀 수 있어요.
        </p>
        {savedCode && normalized !== savedCode && (
          <p className="break-keep text-center text-xs text-slate-500">
            저장하면 이전 코드 {savedCode}의 마이벨은 삭제되고 새 코드로만 불러올 수 있어요.
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </div>
      <DialogFooter className={footerClass}>
        <Button type="button" variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
        <Button type="submit" className={primaryButtonClass} disabled={busy || checkResult?.taken}>저장</Button>
      </DialogFooter>
    </form>
  )
}

function LoadForm({ onClose }: { onClose: () => void }) {
  const [code, setCode] = useState(() => getSavedBackupCode() ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState<{
    code: string
    current: MyBellBackup
    next: MyBellBackup
    savedAt: string
  } | null>(null)
  const [confirming, setConfirming] = useState(false)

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
      const { backup, savedAt } = await loadServerBackup(normalized)
      setLoaded({ code: normalized, current: getCurrentMyBellData(), next: backup, savedAt })
    } catch (e) {
      setError(getMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = () => {
    if (!loaded) return
    try {
      restoreMyBellBackup(loaded.next)
    } catch {
      setError("브라우저에 저장하지 못해 불러오기를 취소했어요. 기존 데이터는 그대로예요.")
      return
    }
    rememberBackupCode(loaded.code)
    onClose()
  }

  if (loaded && confirming) {
    return (
      <>
        <FairyHeader
          title="정말 불러올까요?"
          description="불러오면 지금 마이벨에 있는 아래 데이터는 모두 사라지고, 다시 되돌릴 수 없어요."
        />
        <DataSummary label="사라지는 데이터" data={loaded.current} highlight />
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <DialogFooter className={footerClass}>
          <Button
            variant="outline"
            className={outlineButtonClass}
            onClick={() => {
              setConfirming(false)
              setError("")
            }}
          >
            돌아가기
          </Button>
          <Button className={cn(primaryButtonClass, "bg-red-600 hover:bg-red-700")} onClick={handleRestore}>
            지우고 불러오기
          </Button>
        </DialogFooter>
      </>
    )
  }

  if (loaded) {
    return (
      <>
        <FairyHeader
          title="저장된 마이벨을 찾았어요!"
          description="지금 마이벨이 저장된 내용으로 모두 바뀌어요."
        />
        <div className="grid justify-items-stretch gap-2">
          <DataSummary label="지금 마이벨" data={loaded.current} />
          <ArrowDown aria-hidden="true" className="size-4 justify-self-center text-pink-400" />
          <DataSummary label={`저장된 마이벨 · ${formatSavedAt(loaded.savedAt)}`} data={loaded.next} highlight />
        </div>
        <DialogFooter className={footerClass}>
          <Button variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
          <Button className={primaryButtonClass} onClick={() => setConfirming(true)}>불러오기</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <FairyHeader title="마이벨 불러오기" description="저장할 때 받은 코드를 입력해 주세요." />
      <div className="grid gap-3">
        <CodeInput value={code} onChange={setCode} disabled={busy} />
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </div>
      <DialogFooter className={footerClass}>
        <Button type="button" variant="outline" className={outlineButtonClass} onClick={onClose}>취소</Button>
        <Button type="submit" className={primaryButtonClass} disabled={busy}>{busy ? "불러오는 중..." : "불러오기"}</Button>
      </DialogFooter>
    </form>
  )
}

const cardButtonClass =
  "flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 text-xs font-bold text-[#222] transition-colors"

export function MyBellBackupControls() {
  const [saveOpen, setSaveOpen] = useState(false)
  const [loadOpen, setLoadOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  return (
    <div className="mt-auto px-4 pb-5 pt-6">
      <section
        aria-labelledby="mybell-save-heading"
        className="relative z-1 rounded-2xl border border-pink-200/70 bg-linear-to-br from-pink-50 to-violet-50 p-3 shadow-sm"
      >
        <div className="mb-3 flex items-center gap-2.5">
          <div aria-hidden="true" className="size-9 shrink-0 -rotate-6 overflow-hidden rounded-full border-2 border-white bg-white shadow-sm">
            <img src={linkerbellImg} alt="" className="size-full object-contain p-0.5" />
          </div>
          <div className="min-w-0">
            <h2 id="mybell-save-heading" className="flex items-center gap-1 text-[13px] font-bold text-slate-800">
              마이벨 저장하기
              <Sparkles aria-hidden="true" className="size-3.5 text-amber-400" />
            </h2>
            <p className="text-[11px] text-slate-500">코드 하나로 쏙 담아 둬요</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={cn(cardButtonClass, "bg-pink-200 hover:bg-pink-300")}
            onClick={() => setSaveOpen(true)}
          >
            <Heart aria-hidden="true" className="size-3.5 fill-pink-500 text-pink-500" />
            저장
          </button>
          <button
            type="button"
            className={cn(cardButtonClass, "border border-pink-200 bg-white hover:bg-pink-50")}
            onClick={() => setLoadOpen(true)}
          >
            <CloudDownload aria-hidden="true" className="size-3.5 text-pink-500" />
            불러오기
          </button>
        </div>
        <button
          type="button"
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium text-[#222] transition-colors hover:bg-white/80"
          onClick={() => setShareOpen(true)}
        >
          <Send aria-hidden="true" className="size-3.5" />
          골라서 공유하기
        </button>
      </section>

      {/* 닫히면 폼이 언마운트되어 다음에 열 때 상태가 초기화된다. */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className={dialogClass}>
          <SaveForm onClose={() => setSaveOpen(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={loadOpen} onOpenChange={setLoadOpen}>
        <DialogContent className={dialogClass}>
          <LoadForm onClose={() => setLoadOpen(false)} />
        </DialogContent>
      </Dialog>
      <MyBellShareDialog open={shareOpen} onOpenChange={setShareOpen} />
    </div>
  )
}
