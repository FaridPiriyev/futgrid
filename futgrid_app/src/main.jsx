import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { loadLanguage } from './i18n'
import favicon from './assets/icons/favicon-32.png'
import appleIcon from './assets/icons/apple-touch-icon.png'

// Same key as components/ThemeToggle.jsx (not imported here: the app's modules load after the language).
try {
  document.documentElement.dataset.theme = localStorage.getItem('fg-theme-v3') === 'light' ? 'light' : 'dark'
} catch {
  document.documentElement.dataset.theme = 'dark'
}

for (const old of document.head.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')) old.remove()
for (const [rel, href, sizes] of [
  ['icon', favicon, '32x32'],
  ['apple-touch-icon', appleIcon, '180x180'],
]) {
  const link = document.createElement('link')
  link.rel = rel
  link.href = href
  link.setAttribute('sizes', sizes)
  if (rel === 'icon') link.type = 'image/png'
  document.head.appendChild(link)
}
if (!document.head.querySelector('meta[name="theme-color"]')) {
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.content = '#0b1430'
  document.head.appendChild(meta)
}

// The language first, then the app: modules that call tr() while loading see the right words.
loadLanguage()
  .then(() => import('./App.jsx'))
  .then(({ default: App }) => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
