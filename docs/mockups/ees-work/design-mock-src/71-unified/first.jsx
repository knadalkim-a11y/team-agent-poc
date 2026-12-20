import React, { useMemo, useState, useRef } from 'react'
import {
  ArrowRight,
  ChevronRight,
  BookOpen,
  FileText,
  ClipboardPaste,
  Layers,
  FileCheck2,
  Plus,
  RotateCcw,
  Check,
  Link2,
  ListTree,
  Network,
  ChevronDown,
  Pencil,
  ArrowDown,
  UserRound,
  Settings2,
  FolderOpen,
} from 'lucide-react'
import { Segment, Field, Select, IconBtn, summaryText, unit, Glyph, Warning, name } from './common.jsx'
import { templates, seed, parseList, asManual, startDoc } from './gsop.mjs'
import { recommend, featureOf } from './work.mjs'
import { cases } from './examples.mjs'
import { allJobs } from './engine.mjs'

export function First({ app }) {
  const g = app.gs,
    d = g.doc
  const [sample, select] = useState(d.seed || (d.system === 'APC' ? 'lot' : 'jig'))
  const [error, warn] = useState('')
  const title = useRef(),
    text = useRef()
  const patch = (o, k) => {
    warn('')
    g.update((doc) => Object.assign(doc, o), null, k)
  }
  const stages = useMemo(() => parseList(d.text), [d.text])
  const active = !!stages.length,
    example = templates[sample]
  const items = active ? stages : parseList(seed(sample).text)
  const count = stages.reduce((a, s) => a + s.jobs.length, 0)
  async function fill(s = sample) {
    if (
      (d.text.trim() || d.name.trim()) &&
      !(await g.ask(
        '예시로 채울까요?',
        '지금 입력한 이름과 작업 내용이 예시로 바뀝니다.',
        '예시로 채우기',
      ))
    )
      return
    if (d.system === cases[s].system) patch(seed(s))
    else g.load(app, startDoc(cases[s].system, s))
    select(s)
    g.detailSet(false)
  }
  function begin(e) {
    e.preventDefault()
    if (!d.name.trim()) {
      warn('업무 절차의 이름을 적어 주세요.')
      title.current.focus()
      return
    }
    if (!count) {
      warn('평소에 하는 일을 한 가지 이상 적어 주세요.')
      text.current.focus()
      return
    }
    const doc = asManual(d)
    g.load(app, doc)
    app.notify('작업 ' + count + '개를 만들었습니다. 원하는 작업에 API를 연결하세요.')
  }
  return (
    <div className="g-columns w-getstarted">
      <form onSubmit={begin} className="g-paper w-startpaper">
        <div className="g-document">
          <div className="g-page w-startpage">
            <header className="w-intro">
              <h2>새 업무 절차</h2>
              <p>평소 하던 일을 순서대로 적어 주세요. API를 연결할 작업은 나중에 고를 수 있습니다.</p>
            </header>
            <div className="g-form w-firstform">
              <Field title="절차 이름">
                <input
                  ref={title}
                  aria-label="절차 이름"
                  className="g-input"
                  value={d.name}
                  onChange={(e) => patch({ name: e.target.value }, 'startname')}
                  placeholder="예) 검사 지그 예방 점검"
                />
              </Field>
              <div className="w-basicgrid">
                <Field title="담당 시스템">
                  <Select
                    label="담당 시스템"
                    options={{ EMS: 'EMS · 설비·지그 유지보전', APC: 'APC · 공정 조건' }}
                    value={d.system}
                    onChange={(system) => {
                      select(system === 'APC' ? 'lot' : 'jig')
                      patch({ system, seed: undefined })
                      app.openEditor(system)
                    }}
                  />
                </Field>
                <Field title="업무 분류">
                  <Segment
                    label="업무 분류"
                    options={{ 셋업: '셋업', 운영: '운영', 장애대응: '장애대응' }}
                    value={d.category}
                    set={(category) => patch({ category })}
                  />
                </Field>
              </div>
              <Field
                title="작업 목록"
                extra={
                  <button type="button" className="g-textlink" onClick={() => fill()}>
                    <ClipboardPaste size={15} />
                    예시 채우기
                  </button>
                }
              >
                <textarea
                  ref={text}
                  aria-label="작업 목록"
                  className="g-input w-raw"
                  value={d.text}
                  onChange={(e) => patch({ text: e.target.value }, 'starttext')}
                  placeholder={
                    '한 줄에 한 가지씩 입력하거나 엑셀에서 붙여넣으세요.\n\n예) ' +
                    example.list.join('\n     ') +
                    '\n     ' +
                    example.final
                  }
                />
                <div className="w-under">
                  <small>단계를 나누려면 새 줄에 [단계 이름]을 적으세요.</small>
                  <span className="grow" />
                  {active && (
                    <small>
                      {stages.length}단계 · 작업 {count}개
                    </small>
                  )}
                </div>
              </Field>
              <details className="w-tip">
                <summary>
                  <FileText size={15} />
                  엑셀에서 복사하는 방법
                  <ChevronDown size={15} />
                </summary>
                <p>
                  단계, 작업, 수행 내용, 완료 기준 순서로 셀을 복사하세요. 첫 두 열만 있어도 됩니다.
                  단계가 없으면 작업 이름 한 열만 붙여넣으세요.
                </p>
                <button
                  type="button"
                  className="g-textlink"
                  onClick={() =>
                    patch({
                      text:
                        (d.text ? d.text + '\n' : '') +
                        example.stage +
                        '\t' +
                        example.list[0] +
                        '\n' +
                        example.stage +
                        '\t' +
                        example.list[1] +
                        '\n' +
                        example.last +
                        '\t' +
                        example.final +
                        '\t' +
                        example.instruction +
                        '\t' +
                        example.criteria,
                    })
                  }
                >
                  엑셀 예시 추가
                </button>
              </details>
              <Field title="업무 설명" extra={<small>선택</small>}>
                <textarea
                  className="g-input"
                  rows="2"
                  aria-label="업무 설명"
                  value={d.desc}
                  onChange={(e) => patch({ desc: e.target.value }, 'startdesc')}
                  placeholder="언제 하는지, 무엇을 확인하는지 적어 주세요."
                />
              </Field>
            </div>
          </div>
        </div>
        <div className="g-bottom">
          {error ? (
            <span className="w-error" role="alert">
              {error}
            </span>
          ) : (
            <small>먼저 직접 수행하는 작업으로 시작합니다.</small>
          )}
          <span className="grow" />
          <button className="btn primary" type="submit">
            절차 만들기 <ArrowRight size={16} />
          </button>
        </div>
      </form>
      <aside className="g-inspector w-exaside" aria-label="작성 미리보기">
        <div className="g-ihead">
          <strong>{active ? '작성 미리보기' : '작성 예시'}</strong>
          <span className="grow" />
          <small>{active ? '입력한 내용' : cases[sample].system + ' · 예시'}</small>
        </div>
        <div className="g-settings w-exbody">
          {!active && (
            <Segment
              label="작성 예시 선택"
              value={sample}
              set={select}
              options={{ jig: '지그 점검', alarm: '설비 알람', lot: 'LOT 검증' }}
            />
          )}
          <h3>{active ? d.name || '새 업무 절차' : cases[sample].title}</h3>
          <div className="w-previewstages">
            {items.map((s, i) => (
              <section key={s.id}>
                <h4>
                  <span className="g-number">{String(i + 1).padStart(2, '0')}</span>
                  {s.name}
                </h4>
                {s.jobs.map((j, k) => (
                  <div key={j.id} className="w-previewrow">
                    <span>
                      {i + 1}.{k + 1}
                    </span>
                    <strong>{j.name}</strong>
                  </div>
                ))}
              </section>
            ))}
          </div>
          {!active ? (
            <button className="btn w-copy" onClick={() => fill()}>
              <ClipboardPaste size={15} />이 예시로 채우기
            </button>
          ) : (
            <p className="g-help">
              <Check size={15} />
              입력한 순서대로 {count}개 작업을 구성했습니다. 단계와 작업은 만든 후에도 편집할 수 있습니다.
            </p>
          )}
          <div className="w-tiptext">
            <Link2 size={17} />
            <span>
              절차를 만든 후 <b>API 연결</b>에서 대상과 조건을 고르세요. 담당자가 직접 판단할 작업은
              그대로 둡니다.
            </span>
          </div>
        </div>
      </aside>
    </div>
  )
}
export function Flow({ app }) {
  const g = app.gs
  const [selected, pick] = useState(g.current?.job.id)
  const s = g.plan.steps.find((s) => s.job.id === selected) || g.plan.steps[0]
  const outbound = g.plan.steps.filter((next) => next.input === s || next.other === s || next.gate === s)
  if (!s) return <p>먼저 절차에 작업을 추가하세요.</p>
  const node = (x, rel) => (
    <button key={x.job.id} className="w-branch" onClick={() => pick(x.job.id)}>
      <span>{rel}</span>
      <strong>{name(x)}</strong>
      <ChevronRight size={14} />
    </button>
  )
  return (
    <>
      <p className="g-help">
        현재 초안의 작업을 선택하면 앞에서 받은 정보와 다음에 쓰일 곳을 볼 수 있습니다.
      </p>
      <div className="w-flow">
        <div className="w-rail">
          {g.doc.stages.map((stage, i) => (
            <section key={stage.id}>
              <h4>
                {String(i + 1).padStart(2, '0')} {stage.name}
              </h4>
              {g.plan.steps
                .filter((x) => x.stage === stage)
                .map((x) => (
                  <button key={x.job.id} aria-pressed={x === s} onClick={() => pick(x.job.id)}>
                    <Glyph kind={x.job.workIcon || x.job.kind} size={15} />
                    <span>
                      <strong>{name(x)}</strong>
                      <small>{x.job.workName || unit(x)}</small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))}
            </section>
          ))}
        </div>
        <div className="w-edges">
          <small>앞선 작업</small>
          {s.input && node(s.input, s.job.kind === 'manual' ? '판단 자료' : '대상 전달')}
          {s.other && node(s.other, '다른 결과')}
          {s.gate && s.gate !== s.input && node(s.gate, '진행 조건')}
          {!s.input && !s.other && !s.gate && <p>이전 결과가 필요하지 않습니다.</p>}
          <ArrowDown size={18} />
          <article>
            <strong>{name(s)}</strong>
            <p>{summaryText(s)}</p>
            {s.connections && (
              <ol className="c71-chain-list">
                {s.connections.map((c, i) => (
                  <li key={c.id}>
                    <span>{i + 1}</span>
                    <div>
                      <b>{c.name}</b>
                      <small>{c.source_text}</small>
                      <small>
                        {c.requests.length}회 조회 · {c.count}건
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {s.job.human_confirmation && s.job.confirmation_notes && (
              <p>담당자 확인 · {s.job.confirmation_notes}</p>
            )}
            <small>{s.problem ? '설정 확인' : unit(s)}</small>
          </article>
          <ArrowDown size={18} />
          <small>다음에 쓰는 곳</small>
          {outbound.map((x) =>
            node(x, x.gate === s ? '진행 조건' : x.job.kind === 'manual' ? '판단 자료' : '대상 전달'),
          )}
          {!outbound.length && <p>연결된 작업이 없습니다.</p>}
          <button
            className="btn"
            onClick={() => {
              g.close()
              g.pick(s.job.id)
            }}
          >
            작업 설정 열기
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          닫기
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={() => g.show('trial')}>
          시험 실행
        </button>
      </div>
    </>
  )
}
