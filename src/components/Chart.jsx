import { ArcElement, BarController, BarElement, CategoryScale, Chart as ChartJs, Legend, LinearScale, PieController, Tooltip } from 'chart.js'
import { useEffect, useRef, useState } from 'preact/hooks'

// Only the bar and pie parts of Chart.js are bundled, so the app stays small and works offline (D14).
ChartJs.register(ArcElement, BarController, BarElement, CategoryScale, LinearScale, PieController, Tooltip, Legend)

// Series colours. The first five are the stylesheet's system colours; indigo and purple are suggestions of ours (D67).
export const COLORS = ['#007aff', '#ff9500', '#34c759', '#ff3b30', '#5856d6', '#af52de', '#8e8e93']

// Chart.js draws on a canvas and cannot read CSS, so text and grid colours come from the tokens each time a chart is built.
function theme() {
  const css = getComputedStyle(document.documentElement)
  return { text: css.getPropertyValue('--label-2').trim(), grid: css.getPropertyValue('--separator').trim(), font: getComputedStyle(document.body).fontFamily }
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

// type is 'bar' or 'pie'. data and options are Chart.js's own. onPick(index) runs when a bar or slice is tapped.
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
