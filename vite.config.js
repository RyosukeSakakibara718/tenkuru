import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    outDir: "docs",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          cloud: ["@supabase/supabase-js"],
        },
      },
    },
  },
  server: { port: 5173, strictPort: true },
});
