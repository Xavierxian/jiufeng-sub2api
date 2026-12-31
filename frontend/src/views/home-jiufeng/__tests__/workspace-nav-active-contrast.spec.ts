import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readFileSync(resolve(process.cwd(), 'src/views/home-jiufeng/jf-studio.css'), 'utf8')

describe('Jiufeng workspace navigation active contrast', () => {
  it('keeps the current section underlined in both themes, including on touch devices', () => {
    expect(styles).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*{\s*\.jf-studio \.jf-workspace-chip:hover/,
    )
    expect(styles).toMatch(
      /\.jf-studio \.jf-workspace-chip\.jf-workspace-chip--active,\s*\.dark \.jf-studio \.jf-workspace-chip\.jf-workspace-chip--active\s*{[^}]*background: transparent;[^}]*color: var\(--jf-control-active-text\);[^}]*box-shadow: none;[^}]*transition: none;/,
    )
    expect(styles).toMatch(
      /^\.jf-studio \.jf-workspace-chip--active::after\s*{[^}]*height: 2px;[^}]*background: currentColor;[^}]*pointer-events: none;/m,
    )
    expect(styles.match(/--jf-control-active-text: var\(--jf-primary-strong\);/g)).toHaveLength(2)
    expect(styles).not.toContain('.dark .jf-studio .jf-workspace-chip--active {')
  })

  it('hides the shared page heading on mobile without changing its desktop layout', () => {
    expect(styles).toMatch(/\.jf-workspace-heading\s*{\s*display: flex;/)
    expect(styles).toMatch(
      /@media \(max-width: 1023px\)\s*{[\s\S]*?\.jf-workspace-heading\s*{\s*display: none;/,
    )
  })
})
