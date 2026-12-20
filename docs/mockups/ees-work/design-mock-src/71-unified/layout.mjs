export function projectionLayout(model, items, width, height, lens) {
  const groups = model.bySystem(items),
    multi = groups.length > 1,
    triple = groups.length === 3
  const flat = height < 365 && width > 510
  const narrow = !flat && width < (multi ? 716 : 584) && height > width * 0.8
  const nRows = groups.map((g) => Math.ceil(g.items.length / 3)),
    count = nRows.reduce((a, b) => a + b, 0)
  const folded = !lens && multi && (flat || (narrow && height < count * 63 + 84))
  const W = Math.max(
    width,
    flat ? (lens && items.length > 5 ? 930 : 756) : narrow ? 362 : multi ? 846 : 658,
  )
  const H = Math.max(
    height,
    flat ? 272 : narrow ? (multi ? (folded ? 388 : count * 91 + 95) : 554) : multi ? 646 : 550,
  )
  const bottom = flat ? 60 : narrow ? (multi ? 95 : 68) : multi ? 77 : 64
  const at = (x, y) => ({ x: x * W, y: 14 + y * (H - bottom) })
  const points = [],
    edges = [],
    hubs = []
  const order = ['shift', 'incident', 'work004', 'work005', 'work006', 'work007', 'regular']
  const node = (o, p) => {
    points.push({ ...o, ...p })
    return points.at(-1)
  }
  const position = (c, r, theta) => ({ x: c.x + r.x * Math.cos(theta), y: c.y + r.y * Math.sin(theta) })
  const orbit = (center, radius, n, offset = -Math.PI / 2) =>
    Array.from({ length: n }, (_, i) => position(center, radius, offset + (i * Math.PI * 2) / n))
  groups.forEach((g, gi) => {
    const names = g.items.slice().sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)),
      n = names.length
    let center,
      spots = []
    if (flat && multi) {
      if (folded) center = at((gi + 0.5) / groups.length, triple && gi === 1 ? 0.162 : 0.55)
      else {
        const wt = items.length + groups.length,
          span = (n + 1) / wt
        const start = groups.slice(0, gi).reduce((x, a) => x + a.items.length + 1, 0) / wt
        center = at(start + span / 2, 0.281)
        spots = names.map((_, i) => at(start + ((i + 0.5) * span) / n, 0.657))
      }
    } else if (flat) {
      center = at(0.5, 0.435)
      const pts =
        n === 7
          ? [
              [0.132, 0.105],
              [0.365, 0.105],
              [0.648, 0.105],
              [0.867, 0.105],
              [0.784, 0.66],
              [0.454, 0.71],
              [0.194, 0.652],
            ]
          : n === 2
            ? [
                [0.185, 0.39],
                [0.814, 0.39],
              ]
            : [
                [0.136, 0.118],
                [0.842, 0.118],
                [0.771, 0.658],
                [0.221, 0.658],
                [0.331, 0.118],
                [0.665, 0.118],
              ]
      spots = pts.map((s) => at(...s))
    } else if (narrow && multi) {
      if (folded)
        center = at(
          ...(triple
            ? [
                [0.5, 0.126],
                [0.229, 0.746],
                [0.771, 0.746],
              ]
            : [
                [0.228, 0.473],
                [0.772, 0.473],
              ])[gi],
        )
      else {
        const row = (H - bottom) / count,
          prev = nRows.slice(0, gi).reduce((a, b) => a + b, 0)
        center = { x: W * (lens ? 0.248 : 0.166), y: row * (prev + nRows[gi] / 2) + 1 }
        const cols = n === 4 ? 2 : 3,
          start = lens ? 0.35 : 0.293
        spots = names.map((p, i) => {
          const j = Math.floor(i / cols),
            colsHere = Math.min(n - j * cols, cols)
          return {
            x: W * (start + ((1 - start) * (i - j * cols + 0.5)) / colsHere),
            y: row * (prev + j + 0.5) - 1,
          }
        })
      }
    } else if (!multi) {
      center = at(0.5, 0.472)
      if (narrow && n > 3) {
        const pts =
          n === 7
            ? [
                [0.5, 0.064],
                [0.821, 0.237],
                [0.817, 0.555],
                [0.673, 0.834],
                [0.281, 0.834],
                [0.182, 0.555],
                [0.178, 0.237],
              ]
            : n === 5
              ? [
                  [0.5, 0.089],
                  [0.826, 0.322],
                  [0.746, 0.753],
                  [0.254, 0.753],
                  [0.174, 0.322],
                ]
              : n === 6
                ? [
                    [0.264, 0.118],
                    [0.738, 0.118],
                    [0.828, 0.51],
                    [0.769, 0.828],
                    [0.237, 0.828],
                    [0.175, 0.51],
                  ]
                : [
                    [0.235, 0.147],
                    [0.765, 0.147],
                    [0.765, 0.77],
                    [0.235, 0.77],
                  ]
        spots = pts.map((s) => at(...s))
      } else {
        const rx = Math.min(W * (narrow ? 0.303 : 0.36), (H - bottom) * 0.526),
          ry = Math.min((H - bottom) * (n < 5 ? 0.319 : 0.361), W * 0.341)
        spots = orbit(
          center,
          { x: rx, y: ry },
          n,
          n === 2 ? 0 : n === 4 ? -Math.PI * 0.25 : -Math.PI * 0.5,
        )
      }
    } else if (triple) {
      const upper = gi === 1
      const cy = gi === 0 ? 0.471 : upper ? 0.227 : 0.713
      center = at(gi === 0 ? 0.225 : 0.763, cy)
      if (gi === 0) {
        const pts =
          n === 7
            ? [
                [0.222, 0.077],
                [0.368, 0.201],
                [0.386, 0.456],
                [0.349, 0.775],
                [0.14, 0.775],
                [0.08, 0.477],
                [0.084, 0.216],
              ]
            : n === 6
              ? [
                  [0.222, 0.077],
                  [0.374, 0.252],
                  [0.374, 0.598],
                  [0.222, 0.819],
                  [0.086, 0.598],
                  [0.086, 0.252],
                ]
              : n === 5
                ? [
                    [0.226, 0.12],
                    [0.395, 0.347],
                    [0.334, 0.743],
                    [0.124, 0.743],
                    [0.081, 0.347],
                  ]
                : n === 3
                  ? [
                      [0.216, 0.116],
                      [0.366, 0.75],
                      [0.089, 0.725],
                    ]
                  : n <= 2
                    ? [
                        [0.219, 0.121],
                        [0.219, 0.814],
                      ]
                    : [
                        [0.095, 0.164],
                        [0.36, 0.164],
                        [0.357, 0.78],
                        [0.095, 0.78],
                      ]
        spots = pts.map((s) => at(...s))
      } else {
        const pts =
          n === 1
            ? [[0.912, cy]]
            : n === 2
              ? [
                  [0.62, cy - 0.137],
                  [0.91, cy + 0.13],
                ]
              : n === 3
                ? [
                    [0.625, cy - 0.115],
                    [0.904, cy - 0.113],
                    [0.881, cy + 0.144],
                  ]
                : [
                    [0.62, cy - 0.139],
                    [0.895, cy - 0.139],
                    [0.894, cy + 0.135],
                    [0.618, cy + 0.135],
                  ]
        spots = pts.map((s) => at(...s))
      }
    } else {
      const cx = gi === 0 ? 0.242 : 0.755
      center = at(cx, 0.482)
      const r = { x: W * 0.161, y: (H - bottom) * (n > 4 ? 0.342 : 0.282) }
      if (n === 7) {
        spots = [
          [0, -1],
          [0.86, -0.71],
          [1, 0.235],
          [0.695, 0.94],
          [-0.695, 0.94],
          [-1, 0.08],
          [-0.86, -0.71],
        ].map(([x, y]) => ({ x: center.x + x * r.x, y: center.y + y * r.y }))
      } else spots = orbit(center, r, n, n === 4 ? -Math.PI * 0.25 : -Math.PI * 0.5)
    }
    // A future catalog may have more procedures than the sample-specific layouts.
    if (!folded && (spots.length < n || spots.some(({ x, y }) => !Number.isFinite(x + y)))) {
      spots = orbit(
        center,
        { x: W * (multi ? 0.145 : 0.3), y: (H - bottom) * (triple ? 0.145 : 0.29) },
        n,
      )
    }
    const hub = node({ id: 'system-' + g.id, system: g.id, items: g.items, shape: 'system' }, center)
    hubs.push(hub)
    if (!folded)
      names.forEach((p, i) => {
        node({ id: p.id, p, shape: 'proc' }, spots[i])
        edges.push({
          a: hub.id,
          b: p.id,
          type: lens && !multi ? 'uses' : 'member',
          branch: narrow && multi && n > 1,
        })
      })
  })
  if (lens && multi) {
    const root = flat
      ? at((hubs[0].x + hubs[1].x) / (2 * W), 0.058)
      : narrow
        ? { x: W * 0.095, y: ((H - bottom) * nRows[0]) / count - 9 }
        : at(0.495, 0.471)
    node({ id: 'api-' + lens.id, shape: 'api', api: lens }, root)
    hubs.forEach((h) => edges.push({ a: 'api-' + lens.id, b: h.id, type: 'uses' }))
  } else if (multi) {
    hubs.forEach((h, i) =>
      hubs.slice(i + 1).forEach((b) => {
        const shared = model.common([...h.items, ...b.items])
        if (shared.length)
          edges.push({
            a: h.id,
            b: b.id,
            type: 'shared',
            shared,
            pair: [h.system, b.system],
            outer: triple && i === 0 && b === hubs[2],
          })
      }),
    )
  }
  if (!multi && lens && hubs[0]) {
    hubs[0].shape = 'api'
    hubs[0].api = lens
  }
  return {
    points,
    edges,
    hubs,
    W,
    H,
    narrow,
    flat,
    multi,
    folded,
    small: flat || multi || narrow,
    k: Math.min(1, width / W || 1, height / H || 1),
  }
}
