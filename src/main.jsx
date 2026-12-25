import { render } from 'preact'
import { App } from './App.jsx'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/newsreader/latin-500.css'
import './styles.css'

render(<App />, document.getElementById('app'))
