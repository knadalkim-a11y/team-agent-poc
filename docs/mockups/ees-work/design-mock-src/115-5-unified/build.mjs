import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
const here = dirname(fileURLToPath(import.meta.url))
const web = resolve(here, '../../../../../standalone/web')
const modules = join(web, 'node_modules')
const { build } = createRequire(join(web, 'package.json'))('esbuild')
const fixtures = execFileSync(
  process.env.PYTHON || 'python3',
  [join(here, '../115-unified/fixtures.py')],
  {
    encoding: 'utf8',
  },
)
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
  write: false,
  loader: { '.svg': 'dataurl', '.woff2': 'dataurl', '.png': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"', BOOKS: fixtures },
})
const part = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext)).text
const js = part('.js')
  .replace('목업 115-4 · 외부 전송 없음', '목업 115-5 · 외부 전송 없음')
  .replace(/<\/script/gi, '<\\/script')
// Include intact WOFF2 slices for the mock's text. Other input uses system fallback.
const points = [...new Set([...js].map((c) => c.codePointAt(0)))]
const css = part('.css').replace(/@font-face\{[^}]*\}/g, (face) => {
  const ranges = face.match(/unicode-range:([^;}]+)/)?.[1]
  if (!ranges) return face
  return ranges.split(',').some((range) => {
    const [start, end = start] = range
      .trim()
      .slice(2)
      .split('-')
      .map((v) => parseInt(v, 16))
    return points.some((c) => c >= start && c <= end)
  })
    ? face
    : ''
})
const license = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'yaml',
  '@fontsource-variable/inter',
  '@fontsource-variable/noto-sans-kr',
]
  .map((p) => p + '\n' + readFileSync(join(modules, p, 'LICENSE'), 'utf8'))
  .join('\n')
const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>EES Workflow · 도구 등록 · 시안 115-5</title><style>${css}</style></head><body><div id="root"></div>
<noscript>이 HTML을 Chrome이나 Edge로 열어 주세요.</noscript>
<script>${js}</script><!--\n${license.replaceAll('--', '—')}\n--></body></html>`
const dest = resolve(here, '../../design-mock-115-5-unified.html')
writeFileSync(dest, html)
console.log(dest, html.length)
