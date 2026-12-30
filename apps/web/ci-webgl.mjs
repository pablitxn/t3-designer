import { build } from 'vite'

// Use real modules in the same graph as the full app. The WebGL scenarios
// discover the active Fiber store through the resource timing API.
await build({
  mode: 'full',
  build: {
    outDir: 'artifacts/ci-webgl',
    rolldownOptions: {
      input: { index: 'index.html', '@react-three_fiber': '@react-three/fiber', 'src/private/api': 'src/private/api.ts' },
      preserveEntrySignatures: 'strict',
      output: { entryFileNames: ({ name }) => name === 'index' ? 'assets/[name]-[hash].js' : '[name].js' },
    },
  },
  plugins: [{
    name: 'preload-qa-fiber',
    transformIndexHtml() {
      return [
        { tag: 'link', attrs: { rel: 'modulepreload', href: '/@react-three_fiber.js' } },
      ]
    },
  }],
})
