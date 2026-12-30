import { CODE_MAX_LENGTH } from "@/lib/myBellServerBackup"

export const CATEGORY_PALETTE = [
  { dot: "bg-violet-400", thumbnailBg: "bg-violet-100" },
  { dot: "bg-emerald-400", thumbnailBg: "bg-emerald-100" },
  { dot: "bg-rose-400", thumbnailBg: "bg-rose-100" },
  { dot: "bg-amber-400", thumbnailBg: "bg-amber-100" },
  { dot: "bg-sky-400", thumbnailBg: "bg-sky-100" },
  { dot: "bg-fuchsia-400", thumbnailBg: "bg-fuchsia-100" },
]

export const CATEGORY_EMOJIS = [
  "🤖", "💻", "🎨", "📈", "⚡", "🔗", "📚", "🎯",
  "🌟", "🔥", "💡", "🎵", "📝", "🏆", "🌈", "🚀",
]

/** 마이벨 저장·공유 창 공통 스타일과 문구 */
export const primaryButtonClass = "h-10 flex-1 rounded-full bg-pink-600 font-bold text-white hover:bg-pink-700"
export const outlineButtonClass = "h-10 flex-1 rounded-full border-pink-200 text-slate-600 hover:bg-pink-50"
export const footerClass = "mx-0 mb-0 flex-row border-0 bg-transparent p-0"
export const dialogClass =
  "rounded-3xl bg-linear-to-b from-pink-50 via-white to-white p-6 ring-pink-200/70 sm:max-w-[400px]"

export const INVALID_CODE_MESSAGE = `코드는 영문과 숫자로 4~${CODE_MAX_LENGTH}자리여야 해요.`

export const getMessage = (error: unknown) =>
  error instanceof Error ? error.message : "문제가 생겼어요. 잠시 후 다시 시도해 주세요."
