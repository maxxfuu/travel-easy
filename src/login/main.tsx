import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "../index.css"
import "../landing/theme.css"
import "../landing/flight/flight.css"
import { Login } from "./login"
import { MetricsNotice } from "@/components/metrics-notice"
import { startMetrics } from "@/lib/metrics"

void startMetrics(true)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Login />
    <MetricsNotice />
  </StrictMode>,
)
