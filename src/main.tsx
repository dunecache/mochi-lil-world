import { createRoot } from 'react-dom/client'
import '@fontsource/fredoka/latin-500.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource-variable/figtree/wght.css'
import './index.css'
import App from './App'

// No StrictMode: double-invoking the Canvas effects creates and disposes a second
// WebGL context on mount, which can kill the GPU process on low-end Android phones.
createRoot(document.getElementById('root')!).render(<App />)
