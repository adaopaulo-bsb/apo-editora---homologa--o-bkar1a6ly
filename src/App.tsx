/* Main App Component - Handles routing (using react-router-dom), query client and other providers - use this file to add all routes */
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Home from './pages/Home'
import RaioX from './pages/RaioX'
import MinhaArea from './pages/MinhaArea'
import ObraAutor from './pages/ObraAutor'
import Editor from './pages/Editor'
import EditorObra from './pages/EditorObra'
import ConfirmarEmail from './pages/ConfirmarEmail'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'

// ONLY IMPORT AND RENDER WORKING PAGES, NEVER ADD PLACEHOLDER COMPONENTS OR PAGES IN THIS FILE
// AVOID REMOVING ANY CONTEXT PROVIDERS FROM THIS FILE (e.g. TooltipProvider, Toaster, Sonner)

const App = () => (
  <BrowserRouter>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/raio-x" element={<RaioX />} />
          <Route path="/minha-area" element={<MinhaArea />} />
          <Route path="/minha-area/obra/:id" element={<ObraAutor />} />
          <Route path="/editor" element={<Editor />} />
          <Route path="/editor/obra/:id" element={<EditorObra />} />
          <Route path="/_" element={<ConfirmarEmail />} />
          <Route path="/verify-email" element={<ConfirmarEmail />} />
          <Route path="/verificar/:token" element={<ConfirmarEmail />} />
          {/* ADD ALL CUSTOM ROUTES MUST BE ADDED HERE */}
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </TooltipProvider>
  </BrowserRouter>
)

export default App
