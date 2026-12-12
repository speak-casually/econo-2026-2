import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { router } from './app/App'
import { AuthProvider } from './auth/AuthProvider'
import { preloadHandFonts } from './design/fonts'
import { CarolProvider } from './features/carol/CarolProvider'
import './index.css'

preloadHandFonts()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <CarolProvider>
        <RouterProvider router={router} />
      </CarolProvider>
    </AuthProvider>
  </StrictMode>,
)
