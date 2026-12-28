import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Startup from './Startup'
import { registerModulePreloadRecovery } from './deployment/modulePreloadRecovery.ts'
import { installIosDynamicType } from './services/iosDynamicType.ts'

registerModulePreloadRecovery()
installIosDynamicType()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Startup />
  </StrictMode>,
)
