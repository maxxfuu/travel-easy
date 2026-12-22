import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { apiServer } from "./server/dev.ts"
import { faresProxy } from "./server/fares.ts"
import { sitePhotoProxy } from "./server/site-photo.ts"
import { staysProxy } from "./server/stays.ts"
import { yelpProxy } from "./server/yelp.ts"

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    sitePhotoProxy(),
    staysProxy(),
    faresProxy(loadEnv(mode, import.meta.dirname, "NAVITIME_").NAVITIME_API_KEY),
    yelpProxy(loadEnv(mode, import.meta.dirname, "YELP_").YELP_API_KEY),
    // Last, because it answers everything else under /api.
    apiServer(),
  ],
  worker: { format: "es" },
  build: {
    rollupOptions: {
      // The landing page at /, logging in at /login, the planner at /app, and the legal pages.
      input: {
        landing: path.resolve(import.meta.dirname, "index.html"),
        login: path.resolve(import.meta.dirname, "login.html"),
        app: path.resolve(import.meta.dirname, "app.html"),
        privacy: path.resolve(import.meta.dirname, "privacy.html"),
        terms: path.resolve(import.meta.dirname, "terms.html"),
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src"), "@shared": path.resolve(import.meta.dirname, "./shared") },
  },
}))
