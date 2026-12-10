import { initializePreferences } from './preferences'
import React, { useEffect } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './branding.css'
import './preferences.css'

function Site() {
  useEffect(initializePreferences, [])
  return <App />
}

const root = document.getElementById('root')
const app = (
  <React.StrictMode>
    <Site />
  </React.StrictMode>
)

if (root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
