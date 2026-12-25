import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // Tests stand in for the free map services. With someone's own keys the app would ask others.
    env: { VITE_GOOGLE_MAPS_API_KEY: "", VITE_GEOAPIFY_API_KEY: "" },
  },
})
