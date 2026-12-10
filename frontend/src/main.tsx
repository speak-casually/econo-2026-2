import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { createBrowserRouter } from 'react-router'
import { routes } from './app/App'
import { AuthProvider } from './auth/AuthProvider'
import { CarolProvider } from './features/carol/CarolProvider'
import './index.css'

const router = createBrowserRouter(routes)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <CarolProvider>
        <RouterProvider router={router} />
      </CarolProvider>
    </AuthProvider>
  </StrictMode>,
)
