import { storedToLinkColorValue } from "@/lib/linkColorPalette"
import { normalizeLinkHref } from "@/lib/url"
import { useMyBellStore, type MyBellCategory, type MyBellLink } from "@/store/useMyBellStore"
import { useMyBellTodoStore, type Todo } from "@/store/useMyBellTodoStore"

const BACKUP_APP = "linkerbell-mybell"
const BACKUP_VERSION = 1

export interface MyBellBackup {
  categories: MyBellCategory[]
  links: MyBellLink[]
  todos: Todo[]
}

export function getCurrentMyBellData(): MyBellBackup {
  const { categories, links } = useMyBellStore.getState()
  const { todos } = useMyBellTodoStore.getState()
  return { categories, links, todos }
}

export function serializeMyBellBackup(data: MyBellBackup): string {
  return JSON.stringify(
    { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), ...data },
    null,
    2,
  )
}

type JsonObject = Record<string, unknown>

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== ""

function isDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

// 예전 id(Date.now() * 10000)는 안전한 정수 범위를 넘지만 JSON을 거쳐도 값이 그대로라 허용한다.
const isId = (value: unknown): value is number => Number.isFinite(value)

function parseCategory(value: unknown): MyBellCategory | null {
  if (!isObject(value) || !isId(value.id) || typeof value.name !== "string") return null
  return { id: value.id, name: value.name }
}

function parseLink(value: unknown): MyBellLink | null {
  if (
    !isObject(value) ||
    !isId(value.id) ||
    !isId(value.categoryId) ||
    typeof value.title !== "string" ||
    typeof value.url !== "string"
  ) return null
  return {
    id: value.id,
    categoryId: value.categoryId,
    title: value.title,
    url: normalizeLinkHref(value.url) ?? "",
    clickCount: Number.isFinite(value.clickCount) ? (value.clickCount as number) : 0,
    savedAt: Number.isFinite(value.savedAt) ? (value.savedAt as number) : 0,
    colorKey: storedToLinkColorValue(value.colorKey),
  }
}

function parseTodo(value: unknown): Todo | null {
  if (
    !isObject(value) ||
    !isText(value.id) ||
    !isText(value.title) ||
    !isDateKey(value.date) ||
    typeof value.completed !== "boolean" ||
    (value.scope !== undefined && value.scope !== "week")
  ) return null
  return {
    id: value.id,
    title: value.title,
    date: value.date,
    completed: value.completed,
    ...(value.scope === "week" && { scope: "week" as const }),
  }
}

/** 하나라도 잘못됐거나 id가 겹치면 null — 일부만 복원되는 일을 막는다. */
function parseList<T extends { id: number | string }>(
  value: unknown,
  parseItem: (item: unknown) => T | null,
): T[] | null {
  if (!Array.isArray(value)) return null
  const items: T[] = []
  const ids = new Set<number | string>()
  for (const raw of value) {
    const item = parseItem(raw)
    if (!item || ids.has(item.id)) return null
    ids.add(item.id)
    items.push(item)
  }
  return items
}

/** 백업 내용을 검증한다. 문제가 있으면 사용자에게 보여 줄 메시지로 throw한다. */
export function parseMyBellBackup(text: string): MyBellBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("백업 데이터가 손상되어 읽을 수 없어요.")
  }
  if (!isObject(raw) || raw.app !== BACKUP_APP) {
    throw new Error("마이벨 백업 데이터가 아니에요.")
  }
  if (raw.version !== BACKUP_VERSION) {
    throw new Error("지원하지 않는 버전의 백업이에요. 새로고침한 뒤 다시 시도해 주세요.")
  }
  const categories = parseList(raw.categories, parseCategory)
  const links = parseList(raw.links, parseLink)
  const todos = parseList(raw.todos, parseTodo)
  if (!categories || !links || !todos) {
    throw new Error("백업에 잘못된 데이터가 있어 불러올 수 없어요.")
  }
  // 카테고리가 없는 링크는 화면에서 관리할 수 없으므로 제외한다.
  const categoryIds = new Set(categories.map((category) => category.id))
  return { categories, links: links.filter((link) => categoryIds.has(link.categoryId)), todos }
}

/** 현재 데이터를 백업으로 교체한다. 저장에 실패하면 이전 데이터로 되돌리고 throw한다. */
export function restoreMyBellBackup({ categories, links, todos }: MyBellBackup) {
  const previous = getCurrentMyBellData()
  const { replaceData } = useMyBellStore.getState()
  replaceData(categories, links)
  try {
    useMyBellTodoStore.setState({ todos })
  } catch (error) {
    replaceData(previous.categories, previous.links)
    useMyBellTodoStore.setState({ todos: previous.todos })
    throw error
  }
}
