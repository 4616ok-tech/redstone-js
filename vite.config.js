import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { nodePolyfills } from 'vite-plugin-node-polyfills'
import { viteSingleFile } from 'vite-plugin-singlefile'
import embedResources from './scripts/embed-resources.js'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // yarn build:single → 리소스까지 모두 들어간 HTML 파일 하나 (dist-single/index.html)
  const single = mode === 'single'

  return {
    // 상대 경로로 빌드해서 GitHub Pages 의 하위 경로(/<저장소 이름>/)에서도 동작하게 함
    base: './',
    publicDir: single ? false : 'public',
    build: single ? { outDir: 'dist-single' } : {},
    plugins: [
      react(),
      nodePolyfills({
        globals: {
          Buffer: true,
          global: true,
          process: true,
        },
        protocolImports: true,
      }),
      embedResources({
        enabled: single,
        resourcesDir: fileURLToPath(new URL('./public/resources', import.meta.url)),
        faviconPath: fileURLToPath(new URL('./public/favicon.png', import.meta.url)),
      }),
      single && viteSingleFile(),
    ].filter(Boolean),
  }
})
