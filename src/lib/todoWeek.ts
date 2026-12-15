/** "YYYY-MM-DD" 날짜 키를 days만큼 이동한다. */
export function offsetDate(dateKey: string, days: number) {
  const date = new Date(dateKey)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** 날짜 키가 속한 주의 월요일 날짜 키. 주간 할 일은 이 키로 저장한다. */
export function getWeekStart(dateKey: string) {
  const weekdayIndex = (new Date(dateKey).getUTCDay() + 6) % 7
  return offsetDate(dateKey, -weekdayIndex)
}
