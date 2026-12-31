import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watch } from 'vue'
import {
  isJiufengDark,
  syncJiufengTheme,
  toggleJiufengTheme,
} from '../theme'

function mockTransitions() {
  const frames: Array<{
    update: () => Promise<void> | void
    finish: () => void
    skipTransition: () => void
  }> = []
  const start = vi.fn((update: () => Promise<void> | void) => {
    let finish!: () => void
    const finished = new Promise<void>(resolve => { finish = resolve })
    const skipTransition = vi.fn()
    frames.push({ update, finish, skipTransition })
    return { ready: Promise.resolve(), finished, skipTransition }
  })
  Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start })
  return { start, frames }
}

describe('Jiufeng theme state', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    document.documentElement.classList.remove('dark', 'jf-theme-transitioning')
    localStorage.removeItem('theme')
    syncJiufengTheme()
  })

  afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
    Reflect.deleteProperty(document, 'startViewTransition')
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('updates the shared state, document class, and persisted preference together', () => {
    const observedStates: boolean[] = []
    const stop = watch(isJiufengDark, (value) => observedStates.push(value), { flush: 'sync' })

    expect(toggleJiufengTheme()).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')

    expect(toggleJiufengTheme()).toBe(false)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
    expect(observedStates).toEqual([true, false])
    vi.runAllTimers()
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(false)

    stop()
  })

  it('captures the new theme after post-flush chart watchers and cleans up on finish', async () => {
    const { frames } = mockTransitions()
    const redraw = vi.fn()
    const stop = watch(isJiufengDark, redraw, { flush: 'post' })
    expect(toggleJiufengTheme()).toBe(true)
    expect(isJiufengDark.value).toBe(false)
    const updated = frames[0].update()
    expect(updated).toBeInstanceOf(Promise)
    await updated
    expect(redraw).toHaveBeenCalledOnce()
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(true)
    frames[0].finish()
    await Promise.resolve()
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(false)
    stop()
  })

  it('honors rapid clicks even if the skipped callback arrives last', async () => {
    const { frames } = mockTransitions()
    expect(toggleJiufengTheme()).toBe(true)
    expect(toggleJiufengTheme()).toBe(false)
    expect(frames[0].skipTransition).toHaveBeenCalledOnce()
    await frames[1].update()
    await frames[0].update()
    frames[0].finish()
    await Promise.resolve()
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(isJiufengDark.value).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
    frames[1].finish()
    await Promise.resolve()
    expect(document.documentElement.classList.contains('jf-theme-transitioning')).toBe(false)
  })

  it('switches immediately when reduced motion is requested', () => {
    const { start } = mockTransitions()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    toggleJiufengTheme()
    expect(start).not.toHaveBeenCalled()
    expect(isJiufengDark.value).toBe(true)
  })

  it('still switches when page capture and persistent storage are unavailable', () => {
    const { start } = mockTransitions()
    start.mockImplementation(() => { throw new Error('Capture disabled') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage disabled') })
    toggleJiufengTheme()
    expect(start).toHaveBeenCalledOnce()
    expect(isJiufengDark.value).toBe(true)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('can resynchronize consumers after the root class changes externally', () => {
    document.documentElement.classList.add('dark')

    expect(syncJiufengTheme()).toBe(true)
    expect(isJiufengDark.value).toBe(true)
  })
})
