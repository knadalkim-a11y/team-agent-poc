import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'
import { createRequire } from 'node:module'
const here = dirname(fileURLToPath(import.meta.url))
const web = resolve(here, '../../../../../standalone/web')
const modules = process.env.EES_MODULES || join(web, 'node_modules')
const { build } = createRequire(join(modules, 'package.json'))(join(modules, 'esbuild'))
const fixture = execFileSync(process.env.PYTHON || 'python3', [join(here, 'fixtures.py')], {
  encoding: 'utf8',
  maxBuffer: 4 * 1024 * 1024,
})
const result = await build({
  absWorkingDir: here,
  nodePaths: [modules],
  alias: { '@app': join(web, 'src') },
  entryPoints: ['index.jsx'],
  bundle: true,
  jsx: 'automatic',
  format: 'iife',
  outdir: here,
  entryNames: 'main',
  minify: true,
  target: 'es2021',
  charset: 'utf8',
  platform: 'browser',
  define: { SAMPLE_FILES: fixture, 'process.env.NODE_ENV': '"production"' },
  loader: { '.yaml': 'text', '.svg': 'dataurl', '.woff2': 'dataurl' },
  write: false,
})
const part = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text
const license = ['react', 'react-dom', 'scheduler', 'lucide-react']
  .map((p) => p + '\n' + readFileSync(join(modules, p, 'LICENSE'), 'utf8'))
  .join('\n')
const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>EES Workflow · 113 · API 파일 송수신과 업무 절차 연결</title>
<style>${part('.css')}</style></head><body><div id="root"></div><noscript>이 파일을 Chrome 또는 Edge에서 열어 주세요.</noscript>
<script>${part('.js').replace(/<\/script/gi, '<\\/script')}</script>
<!--\n${license.replaceAll('--', '—')}\n-->
</body></html>`
const dest = process.env.OUT_HTML || resolve(here, '../../design-mock-113-unified.html')
const page = execFileSync(process.env.PYTHON || 'python3', [join(here, '../fonts109.py')], {
  input: html,
  maxBuffer: 8 * 1024 * 1024,
})
writeFileSync(dest, page)
console.log(dest, page.length)
