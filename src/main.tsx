import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { installWebPlatform } from './platform/web'

// In a browser (the phone version) there is no desktop bridge, so use the web one.
if (!window.stagehand) installWebPlatform()
const web = window.stagehand?.platform === 'web'
document.documentElement.classList.toggle('web', web)
if (web && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
