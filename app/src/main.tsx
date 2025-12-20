import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { MotiaProvider } from './MotiaProvider'
import "./index.css"

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotiaProvider>
      <App />
    </MotiaProvider>
  </StrictMode>,
)
