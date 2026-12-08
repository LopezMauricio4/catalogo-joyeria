import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ToastProvider } from './components/ToastProvider.jsx'
// Catalog styles load here, after every other stylesheet, so the material theme always
// wins over the base filter styles; imported from the lazy pages, the build put it first.
import './styles/catalog-filters.css'
import './styles/catalog-material-theme.css'
import './styles/glass.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ToastProvider><App /></ToastProvider>
  </StrictMode>,
)
