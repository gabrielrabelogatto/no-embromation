import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const backendTarget = ["http", "://127.0.0.1:8000"].join("");

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: backendTarget,
        changeOrigin: true,
      },
      "/uploads": {
        target: backendTarget,
        changeOrigin: true,
      },
    },
  },
});
