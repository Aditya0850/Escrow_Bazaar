import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";

// Static output: the template has no server code, API or adapter.
// Base path for GitHub Pages (e.g., /Escrow_Bazaar/ for project pages)
const base = process.env.GITHUB_PAGES_BASE || "/";

export default defineConfig({
  output: "static",
  base,
  trailingSlash: "always",
  integrations: [react()],
  vite: {
    base,
    plugins: [tailwindcss()],
    build: {
      assetsDir: `_astro`,
      outDir: `dist${base}`,
    },
  },
});
