import fs from 'node:fs'
import path from 'node:path'

if (process.env.VERCEL === '1') {
  const distDir = path.join(process.cwd(), 'dist')
  const indexHtml = path.join(distDir, 'index.html')
  const appHtml = path.join(distDir, '_app.html')
  if (fs.existsSync(indexHtml)) {
    fs.copyFileSync(indexHtml, appHtml)
    fs.unlinkSync(indexHtml)
    console.log('[vercel-postbuild] Moved dist/index.html -> dist/_app.html for SSR metadata routing')
  }
}
