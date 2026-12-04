import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ command, isPreview }) => ({
  plugins: [react(), tailwindcss()],

  // Preview usa la misma ruta que GitHub Pages para comprobar el artefacto real.
  base: command === "build" || isPreview ? "/Continuidadv2/" : "/",

  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },

  server: { host: "127.0.0.1", port: 5173, strictPort: false },
  preview: { host: "127.0.0.1", port: 4173, strictPort: false },

  test: {
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
}));
