import { useState, useRef, useLayoutEffect } from 'react'
import {
  Braces,
  Expand,
  Shrink,
  Minus,
  Plus,
  PenLine,
  SlidersHorizontal,
  ArrowUpRight,
  GitFork,
} from 'lucide-react'
import { targetsFor } from './data'

function Wire({ side, count, indices, focus }) {
  const reverse = side === 'out'
  const paths = Array.from({ length: count }, (_, i) => {
    const nodeY = count === 1 ? 110 : 51 + i * 118
    const fieldY = reverse ? 167 + indices[i] * 32 : count === 1 ? 115 : 99 + i * 32
    return reverse ? [fieldY, nodeY] : [nodeY, fieldY]
  })
  return (
    <div className={'wire ' + side}>
      <svg viewBox="0 0 100 220" preserveAspectRatio="none" aria-hidden="true">
        {paths.map(([a, b], i) => (
          <path
            className={focus === side + i ? 'lit' : ''}
            key={i}
            vectorEffect="non-scaling-stroke"
            d={'M0 ' + a + ' C 49 ' + a + ' 51 ' + b + ' 100 ' + b}
          />
        ))}
      </svg>
      {paths.map(([a, b], i) => (
        <span key={i}>
          <i style={{ top: a, left: 0 }} />
          <i style={{ top: b, left: '100%' }} />
        </span>
      ))}
    </div>
  )
}
export function Flow({ job, all, go, show, large = false }) {
  const [zoom, setZoom] = useState(1)
  const outs = targetsFor(all, job)
  const groups = job.outputs
    .map((o, index) => ({ index, field: o, list: outs.filter((t) => t.output[0] === o[0]) }))
    .filter((g) => g.list.length)
  const ins = job.inputs || []
  const viewport = useRef(null)
  const [width, measure] = useState(0)
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([entry]) => measure(entry.contentRect.width))
    obs.observe(viewport.current)
    return () => obs.disconnect()
  }, [])
  const [focus, setFocus] = useState('')
  function node(other, key, label, caption, i, side, list = []) {
    const many = list.length > 1
    const Icon = many ? GitFork : other ? Braces : SlidersHorizontal
    return (
      <button
        key={i}
        className={'node ' + (side === 'in' ? 'source' : 'target') + (focus === side + i ? ' nodeon' : '')}
        onFocus={() => setFocus(side + i)}
        onBlur={() => setFocus('')}
        onMouseEnter={() => setFocus(side + i)}
        onMouseLeave={() => setFocus('')}
        onClick={() => (many ? show('destinations', list) : other ? go(other.id) : show('bind', i))}
        title={many ? '모든 사용처 보기' : other ? other.num + ' ' + other.name + ' 열기' : '입력 설정'}
      >
        <span className="nodefrom">
          <Icon size={15} />
          {many ? list.length + '개 입력에 연결' : other ? other.num + ' ' + other.name : caption}
          <ArrowUpRight size={13} className="jump" />
        </span>
        <span className="nodefield">{label}</span>
        <code>{key}</code>
      </button>
    )
  }
  return (
    <section className={'flow ' + (large ? 'big' : '')} aria-label="데이터 흐름">
      <div className="graphViewport" ref={viewport}>
        <div className="graph" style={{ '--zoom': zoom, '--size': width ? width + 'px' : '100%' }}>
          <div className="graphhead">
            <span>입력 출처</span>
            <span>호출 API</span>
            <span>결과 사용처</span>
          </div>
          <div className="nodes">
            <div className="ends">
              {ins.map(([k, name, id, key], i) => {
                const from = all.find((x) => x.id === id)
                return node(
                  from,
                  from ? key : k,
                  from?.outputs.find((o) => o[0] === key)?.[1] || name,
                  key,
                  i,
                  'in',
                )
              })}
            </div>
            <Wire count={ins.length} side="in" focus={focus} />
            <button className="centerNode" onClick={() => show('api')} title="API 명세 보기">
              <strong>
                <span className="apiIcon">
                  <Braces size={18} />
                </span>
                {job.api}
              </strong>
              <span className="apiPath">
                <b>GET</b>
                <code>{job.path}</code>
              </span>
              <div className="ports">
                {ins.map(([k, n], i) => (
                  <div className={focus === 'in' + i ? 'shining' : ''} key={k}>
                    <span>{n}</span>
                    <code>{k}</code>
                  </div>
                ))}
              </div>
              <div className="ports outports">
                {job.outputs.map(([k, n], i) => (
                  <div
                    key={k}
                    className={groups.some((g, z) => focus === 'out' + z && g.index === i) ? 'shining' : ''}
                  >
                    <span>{n}</span>
                    <code>{k}</code>
                  </div>
                ))}
              </div>
            </button>
            <Wire count={groups.length} indices={groups.map((g) => g.index)} side="out" focus={focus} />
            <div className="ends">
              {outs.length ? (
                groups.map(({ list, field }, i) => {
                  const target = list.length > 1 ? field : list[0].input
                  return node(list[0].job, target[0], target[1], field[0], i, 'out', list)
                })
              ) : (
                <div className="no-end">
                  <GitFork size={18} />
                  연결된 후속 입력 없음
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flowControls">
        <button aria-label="축소" disabled={zoom <= 0.81} onClick={() => setZoom((v) => v - 0.1)}>
          <Minus />
        </button>
        <button className="zoom" title="기본 크기" onClick={() => setZoom(1)}>
          {Math.round(zoom * 100)}%
        </button>
        <button aria-label="확대" disabled={zoom >= 1.49} onClick={() => setZoom((v) => v + 0.1)}>
          <Plus />
        </button>
        <span></span>
        <button
          title={large ? '원래 크기' : '흐름 크게 보기'}
          aria-label={large ? '원래 크기' : '흐름 크게 보기'}
          onClick={() => show(large ? '' : 'graph')}
        >
          {large ? <Shrink /> : <Expand />}
        </button>
      </div>
    </section>
  )
}

export function Mapping({ job, all, go, show }) {
  const [tab, setTab] = useState('inputs')
  const output = tab === 'outputs',
    ins = job.inputs,
    outs = targetsFor(all, job)
  const outputRows = job.outputs.flatMap((field) => {
    const used = outs.filter((x) => x.output[0] === field[0])
    return used.length ? used.map((dest) => ({ dest, field })) : [{ field }]
  })
  return (
    <div className="mapping">
      <nav className="tabrow" aria-label="작업 연결 정보">
        {[
          ['inputs', '입력 설정', ins.length],
          ['outputs', '결과 사용처', outs.length],
          ['info', 'API 명세'],
        ].map(([k, n, count]) => (
          <button
            key={k}
            className={k === tab ? 'active' : ''}
            aria-pressed={k === tab}
            onClick={() => setTab(k)}
          >
            {n}
            {count !== undefined && <small>{count}</small>}
          </button>
        ))}
      </nav>
      {tab === 'info' ? (
        <Spec job={job} />
      ) : (
        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>{output ? '결과 항목' : '입력 항목'}</th>
                <th>{output ? '사용 작업' : '입력 출처'}</th>
                <th>{output ? '연결 입력' : '연결 필드'}</th>
                <th>예시 값</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(output ? outputRows.map((x) => x.field) : ins).map(([k, n, id, f, v], i) => {
                const dest = outputRows[i]?.dest,
                  from = output ? dest?.job : all.find((x) => x.id === id)
                const val = output ? id : v,
                  field = output ? dest?.input[0] : id ? f : null
                return (
                  <tr key={k + i}>
                    <td>
                      <strong>{n}</strong>
                      <code>{k}</code>
                    </td>
                    <td>
                      {from ? (
                        <button className="linkjob" onClick={() => go(from.id)}>
                          <span>{from.num}</span>
                          {from.name}
                        </button>
                      ) : output ? (
                        '미연결'
                      ) : (
                        f
                      )}
                    </td>
                    <td>
                      <code className="field">{field || '—'}</code>
                    </td>
                    <td className="example">{val}</td>
                    <td>
                      {!output && (
                        <button
                          className="icon"
                          title={n + ' 수정'}
                          aria-label={n + ' 수정'}
                          onClick={() => show('bind', i)}
                        >
                          <PenLine size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
export function Spec({ job }) {
  return (
    <div className="spec">
      <div className="apiPath">
        <b>GET</b>
        <code>{job.path}</code>
      </div>
      <p>{job.desc}</p>
      {[
        ['요청 파라미터', job.inputs],
        ['응답 필드', job.outputs],
      ].map(([title, data]) => (
        <div key={title}>
          <h4>{title}</h4>
          {data.map(([k, n]) => (
            <div className="kv" key={k}>
              <span>{n}</span>
              <code>{k}</code>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
