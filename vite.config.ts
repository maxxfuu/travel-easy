import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import { faresProxy } from "./server/fares.ts"
import { sitePhotoProxy } from "./server/site-photo.ts"
import { yelpProxy } from "./server/yelp.ts"

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    sitePhotoProxy(),
    faresProxy(loadEnv(mode, import.meta.dirname, "NAVITIME_").NAVITIME_API_KEY),
    yelpProxy(loadEnv(mode, import.meta.dirname, "YELP_").YELP_API_KEY),
  ],
  worker: { format: "es" },
  build: {
    rollupOptions: {
      // The planner, and the landing page that introduces it.
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        landing: path.resolve(import.meta.dirname, "landing.html"),
      },
    },
  },
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
}))
