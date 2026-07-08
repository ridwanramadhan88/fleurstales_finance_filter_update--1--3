import { createRoot } from 'react-dom/client'
import './shadcn.css'
import App from './App'
import { initOrderInventorySync } from './core/events/orderInventorySync'

initOrderInventorySync()

const root = createRoot(document.getElementById('app')!)
root.render(<App />)
