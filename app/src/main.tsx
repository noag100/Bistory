import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import CollectionScreen from './CollectionScreen'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CollectionScreen />
  </StrictMode>,
)
