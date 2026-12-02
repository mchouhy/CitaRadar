import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { AppProvider } from './lib/store'
import './index.css'

const container = document.getElementById('root')
if (!container) {
  throw new Error('No se ha encontrado el contenedor principal.')
}

createRoot(container).render(
  <StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </StrictMode>
)
