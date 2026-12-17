import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { ResumeProvider } from './context/ResumeContext.jsx'
import './styles.css'

// StrictMode is left off so the mic/camera are not opened twice in development
createRoot(document.getElementById('root')).render(
  <HashRouter>
    <ResumeProvider>
      <App />
    </ResumeProvider>
  </HashRouter>
)
