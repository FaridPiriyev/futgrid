import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import futgridData from "./scripts/data-plugin.mjs";

// Changes on every build. Busts the browser cache of the game pictures and is shown in the footer
// so it is easy to check which version is live (the data files are hashed by scripts/data-plugin.mjs).
const BUILD_ID = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");

/**
 * The app itself loads after the language (src/main.jsx), and the logo is the largest thing on
 * the first screen. Both are announced in the HTML so the browser fetches them alongside the
 * entry script instead of one after another.
 */
function preloadFirstScreen() {
  return {
    name: "futgrid-preload",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const files = Object.values(ctx.bundle ?? {});
        const tags = [];
        const app = files.find((f) => f.type === "chunk" && f.facadeModuleId?.endsWith("/src/App.jsx"));
        if (app) {
          const entry = new Set(files.filter((f) => f.type === "chunk" && f.isEntry).map((f) => f.fileName));
          for (const file of new Set([app.fileName, ...app.imports])) {
            if (!entry.has(file) && !html.includes(`/${file}"`)) tags.push({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `/${file}` }, injectTo: "head" });
          }
        }
        const asset = (name) =>
          files.find((f) => f.type === "asset" && [...(f.originalFileNames ?? []), ...(f.names ?? [])].some((n) => n.endsWith(name)));
        const [small, big] = [asset("futgrid-logo-480.webp"), asset("futgrid-logo-960.webp")];
        if (small && big) {
          tags.push({
            tag: "link",
            attrs: {
              rel: "preload",
              as: "image",
              href: `/${small.fileName}`,
              // Same as the <img> in components/Navbar.jsx, so the browser picks the same file.
              imagesrcset: `/${small.fileName} 480w, /${big.fileName} 960w`,
              imagesizes: "240px",
              fetchpriority: "high",
            },
            injectTo: "head",
          });
        }
        return tags;
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), futgridData(), preloadFirstScreen()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: {
    // The small Azerbaijani font subsets (~4 KB) stay separate files: inlined as base64 they made
    // the render-blocking CSS twice as big, and a page that needs no "ə" never loads them.
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined),
  },
  server: {
    watch: {
      ignored: [
        "**/public/images/players/**",
        "**/public/images/coaches/**",
        "**/public/data/**",
        "**/data-raw/**",
        "**/scripts/**",
      ],
    },
  },
});
