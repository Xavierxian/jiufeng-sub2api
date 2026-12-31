import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'postcss'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

function tokens(file: string, selector: string) {
  const values = new Map<string, string>()
  parse(read(`src/views/home-jiufeng/${file}`)).walkRules(selector, rule => {
    rule.walkDecls(decl => {
      values.set(decl.prop.replace('--jf-overlay-', '--jf-'), decl.value.replace('--jf-overlay-', '--jf-'))
    })
  })
  return values
}

describe('Jiufeng selected control colors', () => {
  it.each([
    ['.jf-studio', ':root', '#176b5b'],
    ['.dark .jf-studio', '.dark', '#82d3b9'],
  ])('matches %s accents and selected states to teleported controls', (shell, root, primary) => {
    const workspace = tokens('jf-studio.css', shell)
    const overlay = tokens('jiufeng-overlays.css', root)
    expect(workspace.get('--jf-primary')).toBe(primary)
    expect(workspace.get('--jf-control-active')).toBe('var(--jf-primary-soft)')
    expect(workspace.get('--jf-control-active-text')).toBe('var(--jf-primary-strong)')
    for (const key of ['primary', 'primary-soft', 'primary-strong', 'control-active', 'control-active-text', 'control-active-border']) {
      expect(overlay.get(`--jf-${key}`)).toBe(workspace.get(`--jf-${key}`))
    }
  })

  it('shares the accent between the balance, avatar, usage icons and chart controls', () => {
    const styles = read('src/views/home-jiufeng/jf-studio.css')
    const header = read('src/views/home-jiufeng/jf-saas.css')
    expect(header).toMatch(/\.jf-cloud-user-button__avatar\s*{[^}]*background: var\(--jf-primary\);[^}]*color: var\(--jf-panel\);/)
    expect(styles).toMatch(/\.jf-studio \.jf-cloud-balance\s*{[^}]*background: var\(--jf-primary-soft\);[^}]*color: var\(--jf-primary-strong\);/)
    expect(styles).toMatch(/\.jf-usage-stats > \.card > \.rounded-lg\s*{[^}]*background: var\(--jf-primary-soft\);[^}]*color: var\(--jf-primary\);/)
    expect(styles).toMatch(/button\.bg-white\s*{[^}]*color: var\(--jf-control-active-text\);/)
  })

  it('uses the selected control palette for tabs and pagination', () => {
    const styles = read('src/views/home-jiufeng/jf-studio.css')
    expect(styles).toMatch(/\.jf-studio \.tab-active\s*{[\s\S]*?background: var\(--jf-control-active\) !important;/)
    expect(styles).toMatch(/\.jf-studio \.settings-tab-active\s*{[\s\S]*?background: var\(--jf-control-active\) !important;/)
    expect(styles).toMatch(/button\[aria-current='page'\]\s*{[\s\S]*?background: var\(--jf-control-active\) !important;/)
  })

  it('uses matching selected tabs inside teleported dialogs', () => {
    const styles = read('src/views/home-jiufeng/jiufeng-overlays.css')
    expect(styles).toContain('border-color: var(--jf-overlay-control-active-border) !important;')
    expect(styles).toContain('.channel-tab-active')
    expect(styles).toContain('background: var(--jf-overlay-control-active) !important;')
  })
})
