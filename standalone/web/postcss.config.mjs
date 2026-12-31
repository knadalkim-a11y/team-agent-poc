// Fixed semantic colours for ink, fill, edge, subtle surface and strong surface in each family.
const fam = {
  blue: ['#97bbff', '#315ed0', '#507cba', '#1a304d', '#243e62'],
  teal: ['#65d9be', '#156c5f', '#367c70', '#12312e', '#183f39'],
  green: ['#8ed9a5', '#1d6947', '#45845c', '#142f26', '#1c3d30'],
  indigo: ['#c1b3ff', '#634bc0', '#7567ac', '#28233f', '#372f59'],
  amber: ['#f7c57d', '#93530d', '#9a6f3f', '#35291d', '#4e3620'],
  red: ['#ffaca5', '#af3a44', '#a25657', '#392225', '#4c292e'],
}
function family(r, g, b) {
  if (r > g && r > b) return g > b + 9 ? 'amber' : b > g + 24 ? 'indigo' : 'red'
  if (g > b && g > r) return g - b > 24 ? 'green' : 'teal'
  if (b - r <= (b - g) * 1.1 && b - g > 12) return 'indigo'
  if (g - r > 2.85 * (b - g)) return 'teal'
  return 'blue'
}
export function themeInk(literal, role) {
  const raw =
    literal === 'white' ? 'ffffff' : literal === 'black' ? '000000' : literal.slice(1).toLowerCase()
  const rgb = raw.length <= 4 ? [...raw].map((n) => n + n).join('') : raw
  const [r, g, b] = rgb.match(/../g).map((v) => parseInt(v, 16))
  const alpha = rgb.slice(6),
    y = r * 0.26 + g * 0.62 + b * 0.12
  const diff = Math.max(r, g, b) - Math.min(r, g, b)
  const accent =
    diff > (y > 230 ? 16 : y > 204 ? 30 : y > 165 ? 48 : 62) ||
    (diff > 12 && (r > b + 7 || g > b + 7 || (g > r + 16 && b - g < 7)))
  const softBlue = y > 225 && b >= r + 11 && b >= g + 5
  const c = fam[family(r, g, b)]
  let dark
  if (role === 'shadow' && y < 135) dark = accent && diff > 92 ? c[1] : '#000000'
  else if (role === 'ink')
    dark =
      y >= 242
        ? '#ffffff'
        : accent
          ? c[0]
          : y < 55
            ? '#edf2fa'
            : y < 88
              ? '#d3deed'
              : y < 121
                ? '#b0c0d6'
                : '#a2b4cc'
  else if (role === 'edge')
    dark = accent
      ? y < 165
        ? c[0]
        : c[2]
      : y > 226
        ? '#2a3546'
        : y > 206
          ? '#37465b'
          : y > 184
            ? '#475b75'
            : '#8196b1'
  else if (role === 'wire') dark = accent ? c[0] : '#879dbd'
  else if (role === 'graphic')
    dark = accent
      ? y < 186
        ? c[0]
        : y < 228
          ? c[2]
          : c[3]
      : y < 185
        ? '#98acc9'
        : y < 231
          ? '#40526b'
          : '#1a2534'
  else if (role === 'surface' && softBlue && y > 239) dark = '#1c2d48'
  else if (y > 254) dark = '#171f2c'
  else if (role === 'other' && y < 160)
    dark = accent ? c[0] : y < 55 ? '#ecf2fb' : y < 90 ? '#ced9ea' : '#acbed5'
  else if (accent) dark = y >= 229 ? c[3] : y >= 195 ? c[4] : y > 166 ? c[2] : c[1]
  else if (role === 'surface')
    dark =
      y > 250
        ? '#131b27'
        : y >= 245
          ? '#101722'
          : y >= 236
            ? '#202b3b'
            : y >= 217
              ? '#263548'
              : y >= 195
                ? '#3c4c64'
                : y >= 140
                  ? '#657b9b'
                  : y >= 75
                    ? '#334862'
                    : '#0d141f'
  else if (y >= 245) dark = '#101722'
  else
    dark =
      y >= 235
        ? '#202c3d'
        : y >= 221
          ? '#2b394c'
          : y >= 200
            ? '#394b63'
            : y >= 160
              ? '#7185a2'
              : y >= 110
                ? '#a4b6d0'
                : y >= 76
                  ? '#c3d0e3'
                  : '#eef3fc'
  return dark + alpha
}
const solids = new Set([
  '--highlight',
  '--blue',
  '--accent',
  '--action',
  '--p-blue',
  '--api-blue',
  '--teal',
  '--violet',
  '--danger',
  '--warn',
])
function role(prop) {
  if (prop === 'color' || prop === 'caret-color' || prop === 'text-decoration-color') return 'ink'
  if (
    /^--(?:p-)?(ink|green|secondary|sub|error|label|violet|cyan|text|slate|purple|warn|orange|red|navy|slate|amber-ink|danger)(?:\d+)?$/.test(
      prop,
    )
  )
    return 'ink'
  if (/^--(p-edge|p-field|p-rule|skyline|stroke|border|edge|divider)/.test(prop)) return 'edge'
  if (prop === '--soft89') return 'ink'
  if (prop === 'fill' || prop === 'stroke') return 'graphic'
  if (prop.includes('shadow')) return 'shadow'
  if (prop.includes('wire') || prop.includes('trace') || prop === 'outline' || prop === 'accent-color')
    return 'wire'
  if (/border|outline|scrollbar-color|^--(line|hair|control|edge|rule|border)/.test(prop)) return 'edge'
  if (
    /background|^--(wash|hover|tint|paper|sky|frost|pale|canvas|mint|soft|.*bg|.*-soft|.*-tint)/.test(
      prop,
    )
  )
    return 'surface'
  if (
    /^--(ink|text|quiet|muted|label|type|title|copy|slate|accent|blue|warn|teal|violet|danger|orange|p-blue|api-blue)/.test(
      prop,
    )
  )
    return 'ink'
  return 'other'
}
// These styles include their own theme rules. A second conversion changes their colours.
const themed = [
  '/features/tools/direct108.css',
  '/features/tools/universal109.css',
  '/features/builder/exchange110.css',
  '/shared/exchange/exchange.css',
  '/shared/exchange/json.css',
  '/app/overrides.css',
  '/shared/dataflow/progress.css',
  '/shared/dataflow/theme114.css',
  '/features/procedures/layout.css',
  '/features/simulation/playback.css',
]
function convert(rules, { postcss }) {
  const file = rules.source?.input?.file?.replaceAll('\\', '/')
  if (
    !file ||
    !file.includes('/src/') ||
    file.includes('/node_modules/') ||
    file.includes('/src/features/canvas100/') ||
    themed.some((path) => file.endsWith(path))
  )
    return
  const shades = new Map()
  const literal =
    /#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})\b|(?<![\w-])(?:white|black)(?![\w-])/gi
  for (const decl of collect(rules)) {
    const { prop, value } = decl
    if (/^(font|content|grid|animation|transition|transform|filter|cursor|list)/.test(prop)) continue
    if (value.startsWith('url(') || value.includes('data:')) continue
    const familyRole = role(prop)
    const change = (str, r) =>
      str.replace(literal, (t) => {
        const mapped = themeInk(t.toLowerCase(), r)
        if (!shades.has(mapped)) shades.set(mapped, '--ink-' + mapped.slice(1))
        return 'var(' + shades.get(mapped) + ',' + t + ')'
      })
    if (solids.has(prop) && value.startsWith('#'))
      decl.cloneAfter({ prop: prop + '-fill92', value: change(value, 'surface') })
    decl.value = change(value, familyRole)
    if (familyRole === 'surface')
      decl.value = decl.value.replace(/var\((--[\w-]+)\)/g, (full, key) =>
        solids.has(key) ? 'var(' + key + '-fill92,' + full + ')' : full,
      )
  }
  if (shades.size) {
    const source = rules.source
    const rule = postcss.rule({ selector: 'html[data-theme=dark]', source })
    for (const [value, prop] of shades) rule.append(postcss.decl({ prop, value, source }))
    rules.append(rule)
  }
}
export default { plugins: [{ postcssPlugin: 'ees-color-roles', Once: convert }] }
function collect(rules) {
  const decls = []
  rules.walkDecls((d) => {
    decls.push(d)
  })
  return decls
}
