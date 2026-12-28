import React, { lazy, Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// 새로 배포되면 열려 있던 탭이 찾는 예전 화면 파일이 사라진다 → 한 번만 새로고침해 새 파일을 받는다
const CHUNK_RELOAD_KEY = 'chunkReloadedAt'
const CHUNK_RELOAD_INTERVAL_MS = 60_000
window.addEventListener('vite:preloadError', (event) => {
  const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0)
  if (Date.now() - lastReload < CHUNK_RELOAD_INTERVAL_MS) return
  event.preventDefault()
  sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
  window.location.reload()
})

const searchParams = new URLSearchParams(window.location.search)
const isPetMode = searchParams.get('tauriMode') === 'pet'

const PetApp = isPetMode ? lazy(() => import('./PetApp.jsx')) : null

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isPetMode && PetApp
      ? <Suspense fallback={null}><PetApp /></Suspense>
      : <App />}
  </React.StrictMode>,
)

