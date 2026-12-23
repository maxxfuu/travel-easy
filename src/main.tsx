import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./App.tsx"
import { startLook } from "./lib/look.ts"
import { MetricsNotice } from "./components/metrics-notice.tsx"
import { startMetrics } from "./lib/metrics.ts"

startLook()

void startMetrics(true)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <MetricsNotice />
  </StrictMode>,
)
