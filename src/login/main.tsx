import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "../index.css"
import "../landing/theme.css"
import "../landing/flight/flight.css"
import { Login } from "./login"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Login />
  </StrictMode>,
)
