// Stable places keep the three purposes recognizable while the selected evidence
// changes. All coordinates are local to the unzoomed canvas. Only decorative
// examples may be omitted to make room. Counts refer to the complete scope.
import { knowledge as k } from '../knowledge.js'
import { neighbourhood, stageChoice, linkedTo } from './perspective.js'
import { valueArcs } from './arcs.js'
const labelAliases = {
  'transfer-shift': '승인 후 첫 교대',
  'incident-shift': '복구 후 재점검',
  'anomaly-incident': '긴급 경보 판정',
  'work101-production': '공정 기준 적용',
}
function drawing(w, h) {
  const nodes = [],
    edges = [],
    labels = []
  const compact = w < 650
  const tight = compact || h < 536 || w < 775
  const px = (n) => Math.round(n * w)
  const py = (n) => Math.round(n * h)
  function node(key, kind, x, y, size, attrs = {}) {
    const point = { key, kind, x: px(x), y: py(y), size, ...attrs }
    nodes.push(point)
    return point
  }
  function edge(source, target, kind, proof, attrs = {}) {
    const item = {
      key: kind + '-' + source.key + '-' + target.key,
      source: source.key,
      target: target.key,
      kind,
      proof,
      ...attrs,
    }
    edges.push(item)
    return item
  }
  function tag(edge, name, x, y, attrs = {}) {
    const item = {
      key: edge.key,
      source: edge.source,
      target: edge.target,
      name,
      x: px(x),
      y: py(y),
      ...attrs,
    }
    labels.push(item)
    return item
  }
  return { nodes, edges, labels, node, edge, tag, compact, tight, px, py, w, h }
}
export function overview(w, h, pid, option, topic = '') {
  const frame = drawing(w, h)
  const { node, edge, tag, compact, tight } = frame
  const room = w >= 780 && h >= 565
  const extra = compact ? 0 : room ? 4 : 3
  const data = neighbourhood(pid, option, topic, extra)
  const twoIncidents = !topic && data.scene.id === 'signal'
  const solo = !topic && data.scene.id === 'maintenance'
  const groupCoordinates = compact
    ? [[0.176, 0.086], [0.824, 0.086], topic ? [0.761, 0.828] : [0.5, 0.831]]
    : [
        [0.193, 0.246],
        [0.807, 0.246],
        [0.5, 0.844],
      ]
  const anchors = topic
    ? compact
      ? [
          [0.176, 0.29],
          [0.824, 0.29],
          [0.239, 0.828],
        ]
      : [
          [0.276, 0.361],
          [0.724, 0.361],
          [0.5, 0.616],
        ]
    : compact
      ? [
          [0.176, 0.302],
          [0.824, 0.302],
          [0.5, 0.602],
        ]
      : [
          [0.337, 0.354],
          [0.663, 0.354],
          [0.5, 0.631],
        ]
  const small = compact && h < 473
  const arms = compact
    ? [[], [], []]
    : [
        [
          [0.322, 0.08],
          [0.106, 0.073],
          [0.092, 0.439],
          [0.156, 0.577],
        ],
        [
          [0.678, 0.08],
          [0.894, 0.073],
          [0.908, 0.439],
          [0.844, 0.577],
        ],
        [
          [0.284, 0.738],
          [0.716, 0.738],
          [0.128, 0.869],
          [0.872, 0.869],
        ],
      ]
  if (!compact && !room) {
    arms[0][0] = [0.347, 0.065]
    arms[1][0] = [0.653, 0.065]
    arms[0][1] = [0.1, 0.059]
    arms[1][1] = [0.9, 0.059]
    arms[0][2] = [0.121, 0.5]
    arms[1][2] = [0.879, 0.5]
    arms[2][0] = [0.283, 0.724]
    arms[2][1] = [0.717, 0.724]
    arms[2][2] = [0.112, 0.864]
  }
  if ((twoIncidents || solo) && !compact) {
    arms[0][2] = [0.11, 0.452]
    if (!compact) arms[0].push([0.32, 0.371])
  }
  const procNodes = new Map()
  const groups = []
  for (const [i, { group, count, examples }] of data.groups.entries()) {
    const [x, y] = groupCoordinates[i]
    const hub = node('group.' + group.id, 'purpose', x, y, compact ? (small ? 41 : 48) : tight ? 54 : 64, {
      name: group.name,
      category: group.id,
      count,
    })
    groups.push(hub)
    let a = 0,
      b = 0
    const substitute = compact && examples.some((x) => x.proc.id === pid && !x.featured)
    for (const { proc, featured, edge: proof, role } of examples) {
      if (substitute && proc.id !== pid) continue
      let point
      if (featured || substitute) {
        point = anchors[i]
        if (b > 0) point = compact ? [0.173, 0.531] : [0.306, 0.48]
        b++
      } else {
        point = arms[i][a++]
        if (!point && proc.id === pid)
          point = compact ? (i === 2 ? [0.178, 0.824] : i ? [0.8, 0.527] : [0.182, 0.531]) : [0.235, 0.55]
      }
      if (!point) continue
      const n = node(
        proc.id,
        'procedure',
        point[0],
        point[1],
        featured || substitute
          ? compact
            ? small
              ? 35
              : 40
            : tight
              ? 44
              : 50
          : compact
            ? 33
            : tight
              ? 35
              : 39,
        { proc, name: proc.name, category: proc.category, featured, role },
      )
      procNodes.set(proc.id, n)
      edge(hub, n, 'membership', [proof], {
        category: group.id,
        featured,
        bend: (a % 2 === 0 ? 0.048 : -0.046) * (i === 0 ? -1 : 1),
      })
    }
  }
  if (topic) {
    const focus = node('topic.' + topic, 'subject', 0.5, compact ? 0.476 : 0.361, compact ? 40 : 52, {
      topic,
    })
    for (const member of data.primary) {
      const p = procNodes.get(member.proc.id),
        idx = groups.findIndex((g) => g.key === 'group.' + p.category)
      const e = edge(p, focus, 'role', [member.role.id], { role: member.role, category: p.category })
      const x =
        idx === 2 ? (compact ? 0.318 : 0.5) : idx === 0 ? (compact ? 0.2 : 0.388) : compact ? 0.8 : 0.612
      const y = idx === 2 ? (compact ? 0.67 : 0.516) : compact ? 0.514 : 0.361
      tag(e, member.role.role, x, y, {
        role: member.role,
        category: p.category,
        kind: 'role',
        proc: member.proc,
      })
    }
  } else
    for (const gate of data.gates) {
      const a = procNodes.get(gate.from),
        b = procNodes.get(gate.to)
      if (!a || !b) continue
      const across = a.category === 'setup'
      const back = a.category === 'incident' && b.category === 'ops'
      const within = a.category === b.category
      const e = edge(a, b, 'handoff', gate.proof, {
        gate,
        direction: across ? 'across' : back ? 'back' : within ? 'within' : 'down',
      })
      const point = across
        ? [0.5, compact ? 0.285 : 0.31]
        : back
          ? [compact ? 0.81 : 0.712, compact ? 0.578 : 0.561]
          : within
            ? [compact ? 0.176 : 0.342, compact ? 0.733 : 0.619]
            : [compact ? 0.475 : 0.503, compact ? 0.473 : 0.486]
      const alias = labelAliases[gate.id] || gate.condition
      tag(e, tight ? alias : gate.condition, ...point, { gate, kind: 'gate' })
    }
  return { ...frame, data }
}

const five = [
  [
    [0.274, 0.253],
    [
      [0.092, 0.155],
      [0.235, 0.09],
      [0.418, 0.122],
    ],
  ],
  [
    [0.726, 0.253],
    [
      [0.582, 0.122],
      [0.765, 0.09],
      [0.908, 0.155],
    ],
  ],
  [
    [0.758, 0.564],
    [
      [0.898, 0.421],
      [0.9, 0.686],
    ],
  ],
  [
    [0.5, 0.752],
    [
      [0.362, 0.882],
      [0.638, 0.882],
    ],
  ],
  [
    [0.242, 0.564],
    [
      [0.1, 0.686],
      [0.1, 0.402],
    ],
  ],
]
const three = [
  [
    [0.235, 0.298],
    [
      [0.102, 0.111],
      [0.298, 0.072],
      [0.104, 0.486],
      [0.388, 0.226],
    ],
  ],
  [
    [0.765, 0.298],
    [
      [0.702, 0.072],
      [0.898, 0.111],
      [0.896, 0.486],
      [0.612, 0.226],
    ],
  ],
  [
    [0.5, 0.686],
    [
      [0.191, 0.735],
      [0.371, 0.877],
      [0.629, 0.877],
      [0.809, 0.735],
    ],
  ],
]
const two = [
  [
    [0.225, 0.43],
    [
      [0.107, 0.186],
      [0.326, 0.152],
      [0.129, 0.73],
      [0.314, 0.843],
    ],
  ],
  [
    [0.775, 0.43],
    [
      [0.674, 0.152],
      [0.893, 0.186],
      [0.871, 0.73],
      [0.686, 0.843],
    ],
  ],
]

function distribute(points, amount, center) {
  if (amount === 1) return [points[0]]
  if (points.length === 4 && amount === 2 && center) return [points[1], points[2]]
  if (points.length === 4 && amount === 3 && center) return [points[0], [0.5, 0.89], points[3]]
  return points.slice(0, amount)
}
export function structure(w, h, proc, item, showData = true) {
  const frame = drawing(w, h)
  const { node, edge, compact, tight } = frame
  const { place, stage, stages } = stageChoice(proc, item)
  const size = compact ? 5 : stages.length === 5 || stages.length > 5 ? 5 : 3
  const page = Math.floor((stage.order - 1) / size)
  const slice = stages.slice(page * size, (page + 1) * size)
  const amount = slice.length
  const positions = amount > 3 ? five : amount === 3 ? three : two
  const root = node(
    'scope.' + proc.id,
    'root',
    0.5,
    compact ? 0.086 : 0.443,
    compact ? 44 : tight ? 55 : 64,
    { proc, name: proc.name, category: proc.category },
  )
  const jobs = new Map()
  for (const [i, s] of slice.entries()) {
    const selected = s.id === stage.id
    const [[x, y], list] = positions[i]
    const at = (i + 1) / (amount + 1)
    const step = node(
      'step.' + s.order,
      'stage',
      compact ? 0.126 + 0.748 * (amount === 1 ? 0.5 : i / (amount - 1)) : x,
      compact ? 0.331 : y,
      compact ? 35 : tight ? 43 : 50,
      { name: s.name, stage: s, category: proc.category, current: selected },
    )
    edge(root, step, 'stage', [s.edge], {
      category: proc.category,
      featured: selected,
      bend: compact ? (at - 0.5) * 0.45 : 0.047,
    })
    if (compact && !selected) continue
    const count = s.contents.length
    const pts = distribute(list, count, amount === 3 && i === 2)
    for (const [j, position] of s.contents.entries()) {
      const location = compact
        ? [
            count === 1
              ? 0.5
              : count === 2
                ? 0.238 + 0.524 * j
                : count === 3
                  ? 0.168 + 0.332 * j
                  : j % 2 === 0
                    ? 0.239
                    : 0.761,
            count === 4 ? 0.577 + 0.21 * Math.floor(j / 2) : count === 3 ? (j === 1 ? 0.766 : 0.61) : 0.669,
          ]
        : pts[j] || [0.5, 0.095]
      const item = node(
        'job.' + position.jobId,
        'job',
        location[0],
        location[1],
        compact ? 36 : tight ? 34 : 38,
        { name: position.name, position, category: proc.category, featured: selected, proc },
      )
      jobs.set(position.jobId, item)
      edge(step, item, 'contains', [position.edge], {
        category: proc.category,
        featured: selected,
        bend: j % 2 === 0 ? 0.058 : -0.052,
      })
    }
  }
  if (place && showData) {
    for (const bind of linkedTo(place)) {
      const a = jobs.get(bind.from.id),
        b = jobs.get(bind.to.id)
      if (!a || !b) continue
      const field = k.apis[bind.from.api].outputs[bind.source]
      const to = k.apis[bind.to.api].inputs[bind.target]
      const incoming = bind.to.id === place.job.id
      const e = edge(a, b, 'binding', [bind.id], {
        bind,
        incoming,
        bend: incoming ? -0.12 : 0.11,
        name: field.name + ' → ' + to.name,
      })
      e.key += '.' + bind.target
    }
  }
  return {
    ...frame,
    place,
    stage,
    stages,
    portion: slice,
    page,
    pages: Math.ceil(stages.length / size),
    size,
    arcs: valueArcs(frame),
  }
}

function shorten(p, q, space) {
  const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
  return { x: p.x + ((q.x - p.x) * space) / d, y: p.y + ((q.y - p.y) * space) / d }
}
const pair = (p) => Math.round(10 * p.x) / 10 + ' ' + Math.round(10 * p.y) / 10
// Start and finish at the icon rims. Curves route around the captions.
// A descriptive edge label is placed on the curve and shares its target.
export function curve(a, b, edge, mark, frame) {
  const { compact, px, py } = frame
  if (edge.kind === 'handoff') {
    let p, q
    const move = (x, y) => ({ x: px(x), y: py(y) })
    switch (edge.direction) {
      case 'across':
        p = move(0.406, compact ? 0.273 : 0.293)
        q = move(0.594, compact ? 0.273 : 0.293)
        break
      case 'down':
        p = move(compact ? 0.48 : 0.525, compact ? 0.328 : 0.368)
        q = move(compact ? 0.472 : 0.486, compact ? 0.557 : 0.576)
        break
      case 'back':
        p = move(compact ? 0.716 : 0.662, compact ? 0.627 : 0.633)
        q = move(compact ? 0.992 : 0.804, compact ? 0.342 : 0.416)
        break
      default:
        p = move(compact ? 0.392 : 0.411, compact ? 0.691 : 0.673)
        q = move(compact ? 0.026 : 0.23, compact ? 0.635 : 0.586)
    }
    const begin = shorten(a, p, a.size / 2 + 2)
    const end = shorten(b, q, b.size / 2 + 7)
    return 'M ' + pair(begin) + ' Q ' + pair(p) + ' ' + pair(mark) + ' Q ' + pair(q) + ' ' + pair(end)
  }
  const bend = edge.bend || 0
  const c = { x: (a.x + b.x) / 2 + (b.y - a.y) * bend, y: (a.y + b.y) / 2 - (b.x - a.x) * bend }
  if (edge.kind === 'role' && compact && mark) {
    c.x = mark.x * 2 - c.x
    c.y = mark.y * 2 - c.y
  }
  if (edge.kind === 'binding' && frame.arcs[edge.key]) return frame.arcs[edge.key]
  return (
    'M ' +
    pair(shorten(a, c, a.size / 2)) +
    ' Q ' +
    pair(c) +
    ' ' +
    pair(shorten(b, c, b.size / 2 + (edge.kind === 'binding' ? 7 : 0)))
  )
}
