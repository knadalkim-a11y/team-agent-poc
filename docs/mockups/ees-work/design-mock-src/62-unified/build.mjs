import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(process.env.EES_REPO_ROOT || join(here, '../../../../..'))
const output = resolve(process.env.OUT_HTML || join(here, '../../design-mock-62-unified.html'))
const args = process.argv.slice(2)
if (args.length !== 2 || !['--fonts-dir', '--wheel'].includes(args[0])) {
  throw new Error('npm run build -- --fonts-dir DIR (or --wheel PATH)')
}

const { outputFiles } = await build({
  absWorkingDir: here,
  entryPoints: ['main.jsx', 'theme.css'],
  bundle: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  jsx: 'automatic',
  format: 'iife',
  target: 'es2020',
  // Keep Hangul literal so the font subsetter sees the glyphs used in JSX.
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  write: false,
  outdir: 'dist',
})
const script = outputFiles
  .find((file) => file.path.endsWith('main.js'))
  .text
const style = outputFiles.find((file) => file.path.endsWith('theme.css')).text
const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react']
  .map((name) => {
    const license = readFileSync(join(here, 'node_modules', name, 'LICENSE'), 'utf8')
    return name + '\n' + license.replace(/\r\n?/g, '\n').trim()
  })
  .join('\n\n')

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>업무 지도 · EES Workflow 62</title>
<!-- Generated from docs/mockups/ees-work/design-mock-src/62-unified/ by build.mjs -->
<!--@mock:provenance-->
<!--@mock:fonts-->
<!--@mock:product-css-->
<style id="journey-theme">${style}</style>
</head>
<body>
<div id="root"></div>
<script id="journey-code">${script}</script>
<script type="text/plain" id="dependency-licenses">
${licenses}
</script>
<!--@mock:font-licenses-->
</body>
</html>
`

const temp = mkdtempSync(join(tmpdir(), 'ees-62-'))
try {
  const source = join(temp, '62-unified.html')
  writeFileSync(source, html, 'utf8')
  execFileSync(
    process.env.PYTHON || 'python',
    ['-B', join(repo, 'scripts/build_design_mock.py'), source, output, ...args],
    { stdio: 'inherit' },
  )
} finally {
  rmSync(temp, { recursive: true })
}
