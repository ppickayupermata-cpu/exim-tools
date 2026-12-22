import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import Watermark from './components/Watermark.jsx'
import './styles.css'
import { initSmoothScroll } from './lib/smoothScroll.js'

initSmoothScroll()

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <Watermark />
  </React.StrictMode>,
)
