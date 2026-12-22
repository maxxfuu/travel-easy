import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { apiServer } from "./server/dev.ts"
import { staysProxy } from "./server/stays.ts"

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    staysProxy(),
    // Last, because it answers everything else under /api.
    apiServer(),
  ],
  worker: { format: "es" },
  build: {
    rollupOptions: {
      // The landing page at /, downloads at /download, logging in at /login, the planner at /app, and the legal pages.
      input: {
        landing: path.resolve(import.meta.dirname, "index.html"),
        download: path.resolve(import.meta.dirname, "download.html"),
        login: path.resolve(import.meta.dirname, "login.html"),
        app: path.resolve(import.meta.dirname, "app.html"),
        privacy: path.resolve(import.meta.dirname, "privacy.html"),
        terms: path.resolve(import.meta.dirname, "terms.html"),
        // Vercel shows this one for an address that doesn't exist.
        missing: path.resolve(import.meta.dirname, "404.html"),
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src"), "@shared": path.resolve(import.meta.dirname, "./shared") },
  },
})
