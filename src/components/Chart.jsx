import { BarController, BarElement, CategoryScale, Chart as ChartJs, Legend, LinearScale, Tooltip } from 'chart.js'
import { useEffect, useRef, useState } from 'preact/hooks'

// Only the bar part of Chart.js is bundled, so the app stays small and works offline (D14).
ChartJs.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend)

// Series colours: the first two slots of the validated default palette of the dataviz skill (blue, then orange), in a light
// and a dark step. Identity never rests on colour alone: the legend names each series and a tap names the value (D42).
const SERIES = { light: ['#257de0', '#f47230'], dark: ['#338ced', '#e76624'] }
export const useSeries = () => SERIES[useDarkMode() ? 'dark' : 'light']

// Chart.js draws on a canvas and cannot read CSS, so text and grid colours come from the tokens each time a chart is built.
function theme() {
  const css = getComputedStyle(document.documentElement)
  return { text: css.getPropertyValue('--ink-2').trim(), grid: css.getPropertyValue('--hairline').trim(), font: getComputedStyle(document.body).fontFamily }
}
function useDarkMode() {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const [dark, setDark] = useState(query.matches)
  useEffect(() => {
    const onChange = (e) => setDark(e.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return dark
}

// type is 'bar'. data and options are Chart.js's own. onPick(index) runs when a bar is tapped.
// The chart is rebuilt when the data changes; the data is small, so this is the simplest correct choice.
export function Chart({ type, data, options, label, onPick }) {
  const canvas = useRef(null)
  const dark = useDarkMode()
  const key = JSON.stringify([type, data, options && options.scales && Object.keys(options.scales), dark])
  useEffect(() => {
    const { text, grid, font } = theme()
    ChartJs.defaults.color = text
    ChartJs.defaults.borderColor = grid
    ChartJs.defaults.font.family = font
    const chart = new ChartJs(canvas.current, {
      type,
      data,
      options: {
        maintainAspectRatio: false,
        ...options,
        onClick: (_event, elements) => {
          if (elements.length > 0 && onPick) onPick(elements[0].index)
        },
      },
    })
    return () => chart.destroy()
    // The key covers every input that changes what is drawn.
  }, [key])
  return (
    <div className="chart" style={{ position: 'relative', height: '16rem', maxWidth: '40rem' }}>
      <canvas ref={canvas} role="img" aria-label={label} />
    </div>
  )
}
