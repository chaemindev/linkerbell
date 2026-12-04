const start = Date.parse("2026-12-01T00:00:00+09:00")
const end = Date.parse("2027-01-01T00:00:00+09:00")

export function isChristmasThemeActive() {
  const now = Date.now()
  return start <= now && now < end
}

export function subscribeChristmasTheme(onChange: () => void) {
  let timer: number
  function refresh() {
    window.clearTimeout(timer)
    onChange()
    const now = Date.now()
    const next = now < start ? start : end
    if (now < next) {
      // Browser timers accept delays up to a signed 32-bit integer.
      timer = window.setTimeout(refresh, Math.min(next - now, 2_147_483_647))
    }
  }
  refresh()
  document.addEventListener("visibilitychange", refresh)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener("visibilitychange", refresh)
  }
}
