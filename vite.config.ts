import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { apiServer } from "./server/dev.ts"
import vercel from "./vercel.json" with { type: "json" }

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    apiServer(),
  ],
  worker: { format: "es" },
  // The same as on the live site, so that what they would block shows here first.
  preview: { headers: Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value])) },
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
