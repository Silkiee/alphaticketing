import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Scene } from './three/Scene'
import { Panel } from './ui/Panel'
import { Overlay } from './ui/Overlay'
import { useStore } from './store'
import './styles.css'

function App() {
  const sheet = useStore((s) => s.sheetHeight)
  return (
    <div className="app" style={{ ['--sheet' as string]: `${sheet}px` }}>
      <Scene />
      <Overlay />
      <Panel />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
