import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "./", // 使用相对路径，解决静态托管部署时的资源加载问题
  server: {
    host: "127.0.0.1",
    proxy: {
      "/__auth": {
        target: "https://oral-bobcat-d3g0je43i4e350ca8-1258166792.tcloudbaseapp.com/",
        changeOrigin: true,
      },
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
      },
    },
    allowedHosts: true,
  },
});
