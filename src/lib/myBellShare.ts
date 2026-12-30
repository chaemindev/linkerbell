import { supabase } from "@/lib/supabase"
import { parseMyBellBackup, serializeMyBellBackup } from "@/lib/myBellBackup"
import {
  LIMITED_MESSAGE,
  decrypt,
  deriveSecrets,
  encrypt,
  generateBackupCode,
} from "@/lib/myBellServerBackup"
import type { MyBellCategory, MyBellLink } from "@/store/useMyBellStore"

// 저장 코드와 우연히 같아도 서로 다른 id·키가 나오도록 salt를 나눈다.
const SHARE_SALT = "linkerbell-mybell-share-v1"
const MAX_CODE_ATTEMPTS = 3

export interface MyBellShare {
  categories: MyBellCategory[]
  links: MyBellLink[]
}

/** 북마클릿(javascript:)은 받은 사람 브라우저에서 코드를 실행하므로 공유하지 않는다. */
export const isShareableLink = (link: Pick<MyBellLink, "url">) => /^https?:\/\//.test(link.url)

/** 공유할 수 있는 링크와 그 링크가 속한 카테고리만 남긴다. */
export function pickShareData(
  { categories, links }: MyBellShare,
  isSelected: (link: MyBellLink) => boolean = () => true,
): MyBellShare {
  const picked = links.filter((link) => isShareableLink(link) && isSelected(link))
  const categoryIds = new Set(picked.map((link) => link.categoryId))
  return { categories: categories.filter((category) => categoryIds.has(category.id)), links: picked }
}

/** 공유 코드를 만들어 반환한다. 실패하면 사용자에게 보여 줄 메시지로 throw한다. */
export async function createShare({ categories, links }: MyBellShare): Promise<string> {
  // 클릭 수는 개인 사용 기록이라 담지 않는다.
  const text = serializeMyBellBackup({
    categories,
    links: links.map((link) => ({ ...link, clickCount: 0 })),
    todos: [],
  })
  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    const code = generateBackupCode()
    const { id, key } = await deriveSecrets(code, SHARE_SALT)
    const { data: status, error } = await supabase.rpc("create_mybell_share", {
      p_id: id,
      p_data: await encrypt(key, text),
    })
    if (status === "ok") return code
    if (status === "limited") throw new Error(LIMITED_MESSAGE)
    if (status !== "taken") {
      console.error("[myBellShare] 공유 실패:", error)
      break
    }
  }
  throw new Error("공유 코드를 만들지 못했어요. 잠시 후 다시 시도해 주세요.")
}

export async function loadShare(code: string): Promise<MyBellShare> {
  const { id, key } = await deriveSecrets(code, SHARE_SALT)
  const { data: result, error } = await supabase.rpc("load_mybell_share", { p_id: id })
  if (result?.status === "not_found") {
    throw new Error("공유된 링크가 없어요. 코드가 맞는지, 30일이 지나지 않았는지 확인해 주세요.")
  }
  if (result?.status === "limited") throw new Error(LIMITED_MESSAGE)
  if (error || result?.status !== "ok") {
    console.error("[myBellShare] 불러오기 실패:", error)
    throw new Error("공유 링크를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
  }
  let text: string
  try {
    text = await decrypt(key, result.data)
  } catch {
    throw new Error("공유 데이터가 손상되어 불러올 수 없어요.")
  }
  // 화면을 거치지 않고 만든 공유일 수도 있으므로 받을 때도 걸러 낸다.
  return pickShareData(parseMyBellBackup(text))
}
