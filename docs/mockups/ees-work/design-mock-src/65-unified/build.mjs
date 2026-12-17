import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dataset } from './cases.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(join(here, '../../../../..'))
const web = join(repo, 'standalone/web')
const app = join(web, 'src')
const modules = join(web, 'node_modules')
const output = resolve(process.env.OUT_HTML || join(here, '../../design-mock-65-unified.html'))
const args = process.argv.slice(2)
if (args.length !== 2 || !['--fonts-dir', '--wheel'].includes(args[0])) {
  throw new Error('node build.mjs --fonts-dir DIR (or --wheel PATH)')
}
const { build } = createRequire(join(web, 'package.json'))('esbuild')
const text = (path) => readFileSync(path, 'utf8')
const bundle = await build({
  absWorkingDir: here,
  entryPoints: ['preview.jsx'],
  bundle: true,
  nodePaths: [modules],
  alias: { '@app': app },
  loader: { '.svg': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"', __CASES__: JSON.stringify(dataset()) },
  jsx: 'automatic',
  format: 'iife',
  target: 'es2020',
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  write: false,
  plugins: [
    {
      name: 'local-only',
      setup(context) {
        context.onResolve({ filter: /^\.\/(Admin|Auth)$/ }, () => ({ path: join(here, 'account.jsx') }))
        context.onResolve({ filter: /^\.\/routes\.js$/ }, (entry) =>
          entry.importer === join(app, 'navigation.jsx')
            ? { path: join(here, 'location.mjs') }
            : undefined,
        )
        context.onResolve({ filter: /^\.\/api(\.ts)?$/ }, () => {
          throw Error('No network client in the preview')
        })
      },
    },
  ],
})
const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react']
  .map(
    (name) =>
      name +
      '\n' +
      text(join(modules, name, 'LICENSE'))
        .replace(/\r\n?/g, '\n')
        .trim(),
  )
  .join('\n\n')
// Match both editions to the same live React tree. Archive the baseline from
// the merge, so a newer main cannot silently change the comparison.
const baseline = '63d8e5e0442d97579d6e0a559ebfe10ccf0c1147'
const styles = (read) =>
  ['theme', 'atlas', 'guide', 'catalog', 'actions', 'shell']
    .map((name) => read(name + '.css'))
    .join('\n')
    .replaceAll('Inter Variable', 'EES Inter')
    .replaceAll('Noto Sans KR Variable', 'EES Noto Sans KR')
const original = styles((name) =>
  execFileSync('git', ['show', baseline + ':standalone/web/src/' + name], {
    cwd: repo,
    encoding: 'utf8',
  }),
)
const current = styles((name) => text(join(app, name)))
const html = `<!doctype html>
<html lang="ko" data-edition="65">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>EES Workflow · 63번과 65번 비교</title>
<!--@mock:provenance-->
<!--@mock:fonts-->
<template id="legacy-styles"><!--@mock:product-css--></template>
<style id="edition63" media="not all">${original.replaceAll('.mapDetail > ', '.detailScroll > ')}
.detailScroll { display:contents; }
</style>
<style id="edition65">${current}</style>
<style>${text(join(here, 'comparison.css'))}</style>
</head>
<body>
<header id="comparison" aria-label="디자인 비교">
  <div role="group" aria-label="시안 선택">
    <button value="63" aria-pressed="false" aria-label="63번 기준" aria-keyshortcuts="Alt+1">63번<span> 기준</span></button>
    <button value="65" aria-pressed="true" aria-label="65번 개선안" aria-keyshortcuts="Alt+2">65번<span> 개선안</span></button>
  </div>
  <span>시안 · 저장·실행 안 됨</span>
  <small>같은 화면에서 비교 · Alt + 1 / 2</small>
</header>
<div id="root"></div>
<script>${script}</script>
<script type="text/plain" id="dependency-licenses">
${licenses}
</script>
<!--@mock:font-licenses-->
</body>
</html>
`
const temp = mkdtempSync(join(tmpdir(), 'ees-65-'))
try {
  const source = join(temp, '65-unified.html')
  writeFileSync(source, html, 'utf8')
  execFileSync(
    process.env.PYTHON || 'python',
    ['-B', join(repo, 'scripts/build_design_mock.py'), source, output, ...args],
    { stdio: 'inherit' },
  )
} finally {
  rmSync(temp, { recursive: true })
}
