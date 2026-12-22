import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "../index.css"
import "./theme.css"
import { Download } from "./download"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Download />
  </StrictMode>,
)
