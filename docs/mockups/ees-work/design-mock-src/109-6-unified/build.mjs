import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'
import { createRequire } from 'node:module'
const here = dirname(fileURLToPath(import.meta.url))
const web = resolve(here, '../../../../../standalone/web')
const { build } = createRequire(join(web, 'package.json'))('esbuild')
const result = await build({
  absWorkingDir: here,
  nodePaths: [join(web, 'node_modules')],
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
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.yaml': 'text', '.svg': 'dataurl', '.woff2': 'dataurl' },
  write: false,
})
const part = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text
const license =
  [
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
  ]
    .map((p) => p + '\n' + readFileSync(join(web, 'node_modules', p, 'LICENSE'), 'utf8'))
    .join('\n') +
  '\nyaml\n' +
  readFileSync(join(here, '../109-4-unified', 'node_modules', 'yaml', 'LICENSE'), 'utf8')
const html = `<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>EES Workflow · 109-6 HTTP 도구 등록 · 서비스 토큰과 개인 포털 토큰</title>
<style>${part('.css')}</style></head><body><div id="root"></div><noscript>이 파일을 Chrome 또는 Edge에서 열어 주세요.</noscript>
<script>${part('.js').replace(/<\/script/gi, '<\\/script')}</script>
<!--\n${license.replaceAll('--', '—')}\n-->
</body></html>`
const dest = process.env.OUT_HTML || resolve(here, '../../design-mock-109-6-unified.html')
const page = execFileSync(process.env.PYTHON || 'python', [join(here, '../fonts109.py')], {
  input: html,
  maxBuffer: 8 * 1024 * 1024,
})
writeFileSync(dest, page)
console.log(dest, page.length)
