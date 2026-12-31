import { nextTick, readonly, ref } from 'vue'

interface ThemeChange {
  dark: boolean
  transition?: ViewTransition
}

let activeChange: ThemeChange | undefined

const jiufengDark = ref(
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
)
export const isJiufengDark = readonly(jiufengDark)

export function syncJiufengTheme(): boolean {
  if (typeof document === 'undefined') return jiufengDark.value

  jiufengDark.value = document.documentElement.classList.contains('dark')
  return jiufengDark.value
}

export function toggleJiufengTheme(): boolean {
  const root = document.documentElement
  // A second click can arrive before the first snapshot's update callback.
  const previous = activeChange
  const change: ThemeChange = { dark: !(previous?.dark ?? root.classList.contains('dark')) }
  activeChange = change
  previous?.transition?.skipTransition()

  const applyTheme = () => {
    if (activeChange !== change) return
    root.classList.add('jf-theme-transitioning')
    root.classList.toggle('dark', change.dark)
    jiufengDark.value = change.dark
    try {
      localStorage.setItem('theme', change.dark ? 'dark' : 'light')
    } catch {
      // Storage can be unavailable in embedded or private browsing contexts.
    }
    // Include Vue's post-flush chart updates in the new snapshot.
    return nextTick()
  }

  const finish = () => {
    if (activeChange !== change) return
    activeChange = undefined
    root.classList.remove('jf-theme-transitioning')
  }

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!reduceMotion && typeof document.startViewTransition === 'function') {
    try {
      const transition = document.startViewTransition(applyTheme)
      change.transition = transition
      // Skipping a superseded transition rejects ready, but still runs its callback.
      void transition.ready.catch(() => {})
      void transition.finished.then(finish, finish)
      return change.dark
    } catch {
      // A browser may expose the API but decline to capture the page.
    }
  }

  // Apply immediately and keep local transitions off through the first paint.
  applyTheme()
  requestAnimationFrame(() => requestAnimationFrame(finish))
  return change.dark
}
