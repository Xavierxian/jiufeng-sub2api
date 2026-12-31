import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Chart } from 'chart.js'
import { parse } from 'postcss'
import { afterEach, describe, expect, it } from 'vitest'
import { jiufengChartPalette } from '../chartTheme'

function makeChart(type: 'doughnut' | 'pie' | 'line', usePalette = true) {
  const shell = document.createElement('div')
  shell.className = usePalette ? 'jf-studio jf-chart-palette' : 'jf-studio'
  const canvas = document.createElement('canvas')
  shell.append(canvas)
  return {
    canvas, config: { type }, scales: {}, options: { plugins: { tooltip: {} } },
    data: { datasets: [{ data: [3, 1], borderColor: 'red' }] },
  } as unknown as Chart
}

function update(chart: Chart) {
  const plugin = Chart.registry.getPlugin('jiufeng-studio')
  plugin?.beforeUpdate?.(chart, { mode: 'none', cancelable: true }, {})
}

describe('Jiufeng analytics colors', () => {
  afterEach(() => {
    document.documentElement.classList.remove('dark')
  })

  it('shares the chart table and date control dimensions across themes', () => {
    const styles = parse(readFileSync(resolve(process.cwd(), 'src/views/home-jiufeng/jf-studio.css'), 'utf8'))
    const sizes = new Map<string, string>()
    styles.walkRules(rule => {
      if (rule.selector.includes('.dark')) return
      if (rule.selector.includes('.max-h-48 > table')) {
        rule.walkDecls('height', decl => { sizes.set('row', decl.value) })
      }
      if (rule.selector.includes('.date-picker-trigger')) {
        rule.walkDecls('min-height', decl => { sizes.set('date', decl.value) })
      }
    })
    expect(sizes.get('row')).toBe('36px')
    expect(sizes.get('date')).toBe('40px')
  })

  it('uses the workspace accent for light doughnuts and trends on white cards', () => {
    const styles = parse(readFileSync(resolve(process.cwd(), 'src/views/home-jiufeng/jf-studio.css'), 'utf8'))
    const tokens = new Map<string, string>()
    styles.walkRules('.jf-studio', rule => {
      rule.walkDecls(decl => { tokens.set(decl.prop, decl.value) })
    })
    expect(tokens.get('--jf-bg')).toBe('#f5f7f6')
    expect(tokens.get('--jf-panel')).toBe('#ffffff')
    expect(tokens.get('--jf-primary')).toBe(jiufengChartPalette[0])
    expect(tokens.get('background')).toBe('var(--jf-bg)')
    const chart = makeChart('doughnut')
    chart.data.datasets[0].data = [67, 19, 8, 6]
    update(chart)
    expect(chart.data.datasets[0].backgroundColor).toEqual([tokens.get('--jf-primary'), '#559988', '#8ebfaf', '#bfdfd3'])
    expect(chart.options.plugins?.tooltip).toMatchObject({ backgroundColor: tokens.get('--jf-text') })
    expect(chart.options.color).toBe(tokens.get('--jf-text-muted'))
  })

  it('uses distinct series colors for pie charts', () => {
    const chart = makeChart('pie')
    update(chart)
    expect(chart.data.datasets[0].backgroundColor).toEqual(jiufengChartPalette.slice(0, 2))
  })

  it('matches dark doughnut separators to the card and restores the light palette', () => {
    const styles = parse(readFileSync(resolve(process.cwd(), 'src/views/home-jiufeng/jf-studio.css'), 'utf8'))
    const tokens = new Map<string, string>()
    styles.walkRules('.dark .jf-studio', rule => {
      rule.walkDecls(decl => { tokens.set(decl.prop, decl.value) })
    })
    expect(tokens.get('--jf-bg')).toBe('#000000')
    expect(tokens.get('--jf-panel')).toBe('#101010')
    expect(tokens.get('--jf-table-row')).toBe('var(--jf-panel)')
    expect(tokens.get('--jf-table-head')).toBe('#1c1c1c')

    const chart = makeChart('doughnut')
    const dataset = chart.data.datasets[0]
    dataset.data = [67, 19, 8, 6]
    document.documentElement.classList.add('dark')
    update(chart)
    expect(dataset.borderColor).toBe(tokens.get('--jf-panel'))
    expect(dataset.backgroundColor).toEqual([tokens.get('--jf-primary'), '#53a58d', '#397969', '#bcead9'])
    expect(chart.options.plugins?.tooltip).toMatchObject({ backgroundColor: '#242424', titleColor: '#fff' })

    document.documentElement.classList.remove('dark')
    update(chart)
    expect(dataset.backgroundColor).toEqual(['#176b5b', '#559988', '#8ebfaf', '#bfdfd3'])
    expect(dataset.borderColor).toBe('#fff')
  })

  it('applies the mint accent to dark analytics trends without recoloring status series', () => {
    document.documentElement.classList.add('dark')
    const trend = makeChart('line')
    const status = makeChart('line', false)
    update(trend)
    update(status)
    expect(trend.data.datasets[0].borderColor).toBe('#82d3b9')
    expect(status.data.datasets[0].borderColor).toBe('red')
  })
})
