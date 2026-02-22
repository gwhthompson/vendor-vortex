import { type ChildProcess, spawn } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { skybridge } from "skybridge/web";
import { defineConfig, type PluginOption } from "vite";

function exposePlugin(): PluginOption {
  let expose: ChildProcess | null = null;

  return {
    name: "expose-share",
    apply: "serve",
    configureServer() {
      if (!process.env.SHARE || expose) return;
      const port = process.env.__PORT || "3000";
      const subdomain = "vortex";
      expose = spawn(
        "expose",
        [
          "share",
          `localhost:${port}`,
          `--subdomain=${subdomain}`,
          "--server=main",
        ],
        { stdio: ["ignore", "inherit", "inherit"] },
      );
      return () => {
        expose?.kill();
        expose = null;
      };
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [skybridge() as PluginOption, react(), exposePlugin()],
  root: __dirname,
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
