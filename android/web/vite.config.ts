import path from "node:path"
import react from "@vitejs/plugin-react"
import autoprefixer from "autoprefixer"
import tailwindcss from "tailwindcss"
import { defineConfig, type Plugin } from "vite"

// What the pages carry that a phone never loads stays out of the APK, which a sideload keeps under 20 MB.
// Univer's document layout (the spreadsheet's cells are laid out by it) loads a hyphenation pattern for each of 77
// languages beside the English it holds, about 1 MB compressed, when a document with automatic hyphenation on holds
// text it reads as that language: each of those imports gets an empty module, so asking for one logs "Invalid
// hyphenation pattern" and breaks lines without hyphens.
const withoutHyphenationPatterns: Plugin = {
  name: "ren:without-hyphenation-patterns",
  enforce: "pre",
  resolveId: (source, importer) =>
    importer?.includes("/@univerjs/engine-render/lib/es/doc-skeleton-") && source.startsWith("./") ? "\0no-hyphenation-pattern" : null,
  load: (id) => (id === "\0no-hyphenation-pattern" ? "export default []" : null),
}
// KaTeX's stylesheet lists each font as WOFF2, WOFF and TrueType; a WebView takes the first, so only that one is kept.
const katexWoff2: Plugin = {
  name: "ren:katex-woff2",
  enforce: "pre",
  transform: (code, id) =>
    /\/katex\/dist\/katex\.min\.css(\?|$)/.test(id) ? code.replace(/,url\(fonts\/[\w-]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, "") : null,
}

// Oubli's pages for the app's WebViews. Each is its own page under assets/ren/, loaded through WebViewAssetLoader, with
// its chunks beside it. The search page, Oubli desktop's destinations and the agent panel's chat
// are Oubli desktop's own pages and components (src/ren, which its files import as "@"), styled by its Tailwind config.
// Vibe's studio (src/vibe) draws with ElevenLabs UI's components; the voice screen (src/voice.html) is Oubli desktop's own. A spreadsheet's engine (src/ren/components/grid/engine.ts,
// Univer) is a chunk of its own, loaded when a spreadsheet first calculates or opens.
// https://vite.dev/config/
export default defineConfig({
  root: path.resolve(__dirname, "src"),
  envDir: __dirname,
  base: "./",
  plugins: [withoutHyphenationPatterns, katexWoff2, react()],
  // The Rive player Oubli desktop serves from its public folder, which its voice screen loads beside the page.
  publicDir: path.resolve(__dirname, "src/ren-public"),
  // ElevenLabs UI's components (src/elevenlabs) import each other at the paths shadcn installs them to.
  resolve: {
    alias: [
      { find: /^@\/components\/ui\/(orb|audio-player|waveform|voice-picker)$/, replacement: path.resolve(__dirname, "src/elevenlabs/components/ui/$1") },
      { find: "@", replacement: path.resolve(__dirname, "src/ren") },
    ],
  },
  css: { postcss: { plugins: [tailwindcss({ config: path.resolve(__dirname, "tailwind.config.ts") }), autoprefixer()] } },
  build: {
    outDir: path.resolve(__dirname, "../app/src/main/assets/ren/web"),
    emptyOutDir: true,
    target: "es2022",
    // Slower to build than Vite's own minifier, and smaller (https://vite.dev/config/build-options#build-minify).
    minify: "terser",
    sourcemap: false,
    rollupOptions: {
      // The pages colour code in GitHub's light and dark (the code block's and Streamdown's); Shiki's other 63 themes stay
      // out of the APK (https://rollupjs.org/configuration-options/#external).
      external: /^@shikijs\/themes\/(?!github-(?:light|dark)$)/,
      input: {
        search: path.resolve(__dirname, "src/search/index.html"),
        destinations: path.resolve(__dirname, "src/destinations/index.html"),
        panel: path.resolve(__dirname, "src/panel/index.html"),
        context: path.resolve(__dirname, "src/context/index.html"),
        voice: path.resolve(__dirname, "src/voice.html"),
      },
    },
  },
})
