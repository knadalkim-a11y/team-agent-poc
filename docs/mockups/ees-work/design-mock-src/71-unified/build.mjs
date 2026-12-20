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
const output = resolve(process.env.OUT_HTML || join(here, '../../design-mock-71-unified.html'))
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
        // The global scope picker supplies the Guide's data. Keep only one source of truth.
        context.onLoad({ filter: /[/\\]Guide\.jsx$/ }, ({ path }) => {
          const guide = text(path)
          const local = /<Select\s+label="시스템"[\s\S]*?\/>/
          if (!local.test(guide)) throw Error('Guide filter markup changed')
          return {
            loader: 'jsx',
            contents: guide
              .replace(local, '<small>{data.systems.join(" · ")}</small>')
              .replaceAll('게시 {proc.version}판', "{proc.local?'내 등록':'게시'} {proc.version}판")
              .replaceAll('게시 {p.version}판', "{p.local?'내 등록':'게시'} {p.version}판")
              .replace(
                '실행 기록 {runs.length}건',
                "{proc.local?'시험 기록':'실행 기록'} {proc.local?proc.trials:runs.length}건",
              )
              .replace('수행 준비', "{proc.local?'시험 실행':'수행 준비'}"),
          }
        })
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
const styles = (read) =>
  ['theme', 'atlas', 'guide', 'catalog', 'actions', 'shell']
    .map((name) => read(name + '.css'))
    .join('\n')
    .replaceAll('Inter Variable', 'EES Inter')
    .replaceAll('Noto Sans KR Variable', 'EES Noto Sans KR')
const current = styles((name) => text(join(app, name)))
const html = `<!doctype html>
<html lang="ko" data-edition="71">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>EES Workflow · 71번 통합 목업</title>
<!--@mock:provenance-->
<!--@mock:fonts-->
<template id="legacy-styles"><!--@mock:product-css--></template>
<style>${current}</style>
<style>${['./shell', './map', './workspace', './editor', './panels', 'universal', 'studio', 'guided'].map((name) => text(join(here, name + '.css'))).join('\n')}\n${text(join(app, 'connections/connections.css'))}</style>
<link rel="icon" href="data:image/svg+xml;base64,${readFileSync(join(app, 'logo.svg')).toString('base64')}">
</head>
<body>
<div id="root"></div>
<script>${script}</script>
<script type="text/plain" id="dependency-licenses">
${licenses}
</script>
<!--@mock:font-licenses-->
</body>
</html>
`
const temp = mkdtempSync(join(tmpdir(), 'ees-71-'))
try {
  const source = join(temp, '71-unified.html')
  writeFileSync(source, html, 'utf8')
  execFileSync(
    process.env.PYTHON || 'python',
    ['-B', join(repo, 'scripts/build_design_mock.py'), source, output, ...args],
    { stdio: 'inherit' },
  )
} finally {
  rmSync(temp, { recursive: true })
}
