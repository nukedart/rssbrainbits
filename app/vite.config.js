import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

// `--mode demo` swaps the data layer for sample data, so the app runs without an account.
// The normal build never includes the sample data.
export default defineConfig(({ mode }) => ({
  root: __dirname,
  envDir: resolve(__dirname, ".."),
  base: process.env.VITE_BASE_PATH || "/", // sign-in returns here, so it must be absolute
  plugins: [react()],
  resolve: { alias: { "@api": resolve(__dirname, mode === "demo" ? "src/api.demo.js" : "src/api.js") } },
  server: { port: 5174, fs: { allow: [resolve(__dirname, "..")] } },
  build: { outDir: resolve(__dirname, mode === "demo" ? "dist-demo" : "dist"), emptyOutDir: true },
}));
