import { createRequire } from 'node:module'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'

const here = dirname(fileURLToPath(import.meta.url))
const root = process.env.EES_PRODUCT_ROOT || resolve(here, '../../../../..')
const web = join(root, 'standalone/web')
const modules = process.env.EES_WEB_MODULES || join(web, 'node_modules')
const app = process.env.EES_DESIGN_APP || join(web, 'src')
const { build } = createRequire(join(modules, '../package.json'))('esbuild')
const read = (p) => readFileSync(p, 'utf8')
const options = {
  absWorkingDir: here,
  bundle: true,
  alias: { '@app': app },
  nodePaths: [modules],
  charset: 'utf8',
  loader: { '.svg': 'dataurl', '.md': 'text', '.css': 'empty' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
}
const dir = mkdtempSync(join(tmpdir(), 'ees81-'))
try {
  {
    const out = resolve(process.env.OUT_HTML || join(here, '../../design-mock-81-unified.html'))
    const res = await build({
      ...options,
      entryPoints: ['index.jsx'],
      minify: true,
      legalComments: 'none',
      format: 'iife',
      target: 'es2021',
      write: false,
      metafile: true,
    })
    if (Object.keys(res.metafile.inputs).some((f) => f.endsWith('/api.ts')))
      throw Error('The mock must not contain a network client.')
    const script = res.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
    const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react']
      .map((n) => n + '\n' + read(join(modules, n, 'LICENSE')))
      .join('\n')
    const theme = ''
    const styles = [
      ...[
        'theme',
        'actions',
        'shell',
        'connections/connections',
        'connections/author',
        'builder/work',
        'builder/graph',
        'builder/small',
        'builder/canvas',
        'builder/editor',
        'builder/adaptive',
        'builder/builder',
        'workbench/theme',
        'workbench/live',
        'workbench/paths',
      ].map((n) => read(join(app, n + '.css'))),
      '.shelf81{padding:8vh 6vw;color:#162642}.shelf81 button{display:block;border:1px solid #ccd9ef;color:#1851c3;border-radius:9px;background:white;padding:15px;margin-top:10px;cursor:pointer}',
    ]
      .join('\n')
      .replaceAll('Inter Variable', 'EES Inter')
      .replaceAll('Noto Sans KR Variable', 'EES Noto Sans KR')
    const html = `<!doctype html>
<html lang="ko" data-edition="81" data-source="main-66358f95">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'">
<title>EES Workflow · 81 업무 빌더 · 분기와 합류</title>
<!--@mock:provenance-->
<!--@mock:fonts-->
<template id="legacy"><!--@mock:product-css--></template>
<style id="design81" data-new-screen="81-unified">${theme}\n${styles}</style>
<link rel="icon" href="data:image/svg+xml;base64,${readFileSync(join(app, 'logo.svg')).toString('base64')}">
</head><body><div id="root"></div>
<script id="editor81">${script}</script>
<script type="text/plain" id="dependency-licenses">${licenses}</script>
<!--@mock:font-licenses-->
</body></html>`
    const src = join(dir, '81-unified.html')
    writeFileSync(src, html, 'utf8')
    execFileSync(
      process.env.PYTHON || 'python',
      ['-B', join(root, 'scripts/build_design_mock.py'), src, out, ...process.argv.slice(2)],
      { stdio: 'inherit' },
    )
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
