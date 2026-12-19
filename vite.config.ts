import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Keep the repository flat; copy the PWA shell assets into the production output.
const staticAssets = [
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'favicon-32.png'
]

const walk = (dir: string, base = dir): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = `${dir}/${name}`
    return statSync(full).isDirectory() ? walk(full, base) : [full.slice(base.length + 1)]
  })

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'copy-taten-pwa-assets',
      apply: 'build',
      closeBundle() {
        mkdirSync('dist', { recursive: true })
        for (const file of staticAssets) copyFileSync(file, `dist/${file}`)
        // Precache every built JS/CSS file so the app also opens offline on the very first visit,
        // and give each build its own cache name so old assets are purged on update.
        const built = walk('dist/assets').filter((f) => /\.(js|css)$/.test(f)).sort()
        const buildId = createHash('sha256').update(built.join('|')).digest('hex').slice(0, 10)
        const sw = readFileSync('sw.js', 'utf8')
          .replace('__BUILD_ID__', buildId)
          .replace('/*__BUILD_ASSETS__*/ []', JSON.stringify(built.map((f) => `./assets/${f}`)))
        writeFileSync('dist/sw.js', sw)
      }
    }
  ]
})
