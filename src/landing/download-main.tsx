import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "../index.css"
import "./theme.css"
import { Download } from "./download"
import { MetricsNotice } from "@/components/metrics-notice"
import { startMetrics } from "@/lib/metrics"

void startMetrics(false)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Download />
    <MetricsNotice />
  </StrictMode>,
)
