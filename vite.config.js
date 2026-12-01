import { defineConfig } from "vite";

export default defineConfig({
  base: '/invoices/',
  // pdf.worker is loaded from the pdfjs-dist package via ?url
  optimizeDeps: {
    include: ["pdf-lib", "@pdf-lib/fontkit"],
  },
  server: {
    port: 5173,
    host: "127.0.0.1",
  },
});
