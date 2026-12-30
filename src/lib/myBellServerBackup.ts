import { supabase } from "@/lib/supabase"
import { parseMyBellBackup, serializeMyBellBackup, type MyBellBackup } from "@/lib/myBellBackup"

const CODE_STORAGE_KEY = "mybell-backup-code"
const BACKUP_SALT = "linkerbell-mybell-backup-v1"
// 헷갈리기 쉬운 0·O·1·I를 뺀 32자. 256의 약수라 나머지 연산에도 치우침이 없다.
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
const CODE_LENGTH = 4
export const CODE_MAX_LENGTH = 20

export const normalizeBackupCode = (value: string) => value.trim().toUpperCase()

export const isValidBackupCode = (code: string) =>
  new RegExp(`^[0-9A-Z]{${CODE_LENGTH},${CODE_MAX_LENGTH}}$`).test(code)

export function generateBackupCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("")
}

/** 이 브라우저에서 마지막으로 저장하거나 불러온 코드 */
export function getSavedBackupCode(): string | null {
  try {
    return localStorage.getItem(CODE_STORAGE_KEY)
  } catch {
    return null
  }
}

export function rememberBackupCode(code: string) {
  try {
    localStorage.setItem(CODE_STORAGE_KEY, code)
  } catch (error) {
    console.warn("[myBellServerBackup] 백업 코드 저장 실패:", error)
  }
}

/** 코드에서 서버 조회용 id와 암호화 키를 만든다. 코드 원문은 서버로 보내지 않는다. */
export async function deriveSecrets(code: string, salt: string) {
  const encoder = new TextEncoder()
  const material = await crypto.subtle.importKey("raw", encoder.encode(code), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-512", salt: encoder.encode(salt), iterations: 210_000 },
    material,
    512,
  )
  const id = Array.from(new Uint8Array(bits, 0, 32), (byte) => byte.toString(16).padStart(2, "0")).join("")
  const key = await crypto.subtle.importKey("raw", bits.slice(32), "AES-GCM", false, ["encrypt", "decrypt"])
  return { id, key }
}

const IV_LENGTH = 12

export async function encrypt(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text))
  let binary = ""
  for (const byte of iv) binary += String.fromCharCode(byte)
  for (const byte of new Uint8Array(encrypted)) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export async function decrypt(key: CryptoKey, data: string): Promise<string> {
  const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, IV_LENGTH) },
    key,
    bytes.slice(IV_LENGTH),
  )
  return new TextDecoder().decode(decrypted)
}

export const LIMITED_MESSAGE = "시도 횟수가 너무 많아요. 10분 뒤에 다시 시도해 주세요."

export class BackupCodeTakenError extends Error {
  constructor() {
    super("이미 사용 중인 코드예요. 새 코드를 뽑거나, 내 코드라면 먼저 불러오기를 해 주세요.")
  }
}

/** 코드가 이미 쓰이고 있으면 true. 확인 뒤에 선점될 수 있으므로 저장할 때 서버가 다시 검사한다. */
export async function isBackupCodeTaken(code: string): Promise<boolean> {
  const { id } = await deriveSecrets(code, BACKUP_SALT)
  const { data: result, error } = await supabase.rpc("load_mybell_backup", { p_id: id })
  if (result?.status === "ok") return true
  if (result?.status === "not_found") return false
  if (result?.status === "limited") throw new Error(LIMITED_MESSAGE)
  console.error("[myBellServerBackup] 중복 확인 실패:", error)
  throw new Error("코드를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.")
}

/** 실패하면 사용자에게 보여 줄 메시지로 throw한다. */
export async function saveServerBackup(code: string, data: MyBellBackup) {
  const text = serializeMyBellBackup(data)
  // 나중에 불러올 수 없는 백업을 저장했다고 알리지 않도록 미리 확인한다.
  parseMyBellBackup(text)

  const previousCode = getSavedBackupCode()
  const { id, key } = await deriveSecrets(code, BACKUP_SALT)
  const previousId =
    previousCode === null ? null : previousCode === code ? id : (await deriveSecrets(previousCode, BACKUP_SALT)).id

  const { data: status, error } = await supabase.rpc("save_mybell_backup", {
    p_id: id,
    p_data: await encrypt(key, text),
    p_previous_id: previousId,
  })
  if (status === "taken") {
    throw new BackupCodeTakenError()
  }
  if (status === "limited") throw new Error(LIMITED_MESSAGE)
  if (error || status !== "ok") {
    console.error("[myBellServerBackup] 저장 실패:", error)
    throw new Error("마이벨을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.")
  }
  rememberBackupCode(code)
}

export async function loadServerBackup(code: string): Promise<{ backup: MyBellBackup; savedAt: string }> {
  const { id, key } = await deriveSecrets(code, BACKUP_SALT)
  const { data: result, error } = await supabase.rpc("load_mybell_backup", { p_id: id })
  if (result?.status === "not_found") {
    throw new Error("이 코드로 저장된 마이벨이 없어요. 코드를 다시 확인해 주세요.")
  }
  if (result?.status === "limited") throw new Error(LIMITED_MESSAGE)
  if (error || result?.status !== "ok") {
    console.error("[myBellServerBackup] 불러오기 실패:", error)
    throw new Error("마이벨을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.")
  }
  let text: string
  try {
    text = await decrypt(key, result.data)
  } catch {
    throw new Error("저장된 마이벨이 손상되어 불러올 수 없어요.")
  }
  return { backup: parseMyBellBackup(text), savedAt: result.updated_at }
}
