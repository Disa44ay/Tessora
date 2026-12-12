import { ArcElement, BarController, BarElement, CategoryScale, Chart as ChartJs, Legend, LinearScale, PieController, Tooltip } from 'chart.js'
import { useEffect, useRef } from 'preact/hooks'

// Only the bar and pie parts of Chart.js are bundled, so the app stays small and works offline (D14).
ChartJs.register(ArcElement, BarController, BarElement, CategoryScale, LinearScale, PieController, Tooltip, Legend)

// Plain colours for the charts only; the rest of the app stays unstyled until Task 10 (user, 2026-12-13).
export const COLORS = ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac']

// type is 'bar' or 'pie'. data and options are Chart.js's own. onPick(index) runs when a bar or slice is tapped.
// The chart is rebuilt when the data changes; the data is small, so this is the simplest correct choice.
export function Chart({ type, data, options, label, onPick }) {
  const canvas = useRef(null)
  const key = JSON.stringify([type, data, options && options.scales && Object.keys(options.scales)])
  useEffect(() => {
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
    <div style={{ position: 'relative', height: '16rem', maxWidth: '40rem' }}>
      <canvas ref={canvas} role="img" aria-label={label} />
    </div>
  )
}
