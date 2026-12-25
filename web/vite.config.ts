import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  const isLocal = command === "serve"; // never in a build
  if (isLocal) {
    process.env.AUTH_SECRET = "only-for-your-own-computer-not-a-real-secret";
  }
  return {
    define: { __LOCAL__: JSON.stringify(isLocal) },
    plugins: [
      cloudflare({
        viteEnvironment: { name: "ssr" },
        // To try Google on your own computer, see docs/keys.md. Never in a build.
        config: ({ vars = {} }) => {
          if (!isLocal) return;
          for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
            if (process.env[name]) vars[name] = process.env[name];
          }
        },
      }),
      tanstackStart(),
      react(),
    ],
  };
});
