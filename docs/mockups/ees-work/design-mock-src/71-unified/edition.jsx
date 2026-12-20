import React from 'react'
import {
  ArrowRight,
  Play,
  BookOpen,
  Check,
  FileCheck2,
  Map,
  History,
  ChevronRight,
  Info,
} from 'lucide-react'
import { Warning, Glyph, name, unit, summaryText } from './common.jsx'
export function Register({ app }) {
  const g = app.gs,
    doc = g.doc,
    p = g.plan,
    n = p.steps.filter((s) => s.job.kind === 'manual').length
  const version = 1 + (g.registered?.version || 0)
  const need = p.steps.filter((s) => s.issues).reduce((t, s) => t + s.issues, 0)
  return (
    <>
      <div className="w-connectlead">
        <Glyph kind="summary" />
        <div>
          <small>
            {doc.system} · {doc.category} · {doc.stages.length}단계
          </small>
          <h3>{doc.name || '새 절차'}</h3>
        </div>
      </div>
      <div className="w-counttitle">
        <strong>
          연결 {p.steps.length - n}개 · 직접 수행 {n}개
        </strong>
        <span>등록할 버전 · {version}판</span>
      </div>
      <div className="w-runsteps w-registration" role="region" tabIndex={0} aria-label="등록할 작업">
        {p.steps.map((s) => (
          <div className="w-step" key={s.job.id}>
            <span className="w-stepno">{s.number}</span>
            <span>
              <strong>{s.job.name}</strong>
              <small>{summaryText(s)}</small>
            </span>
            <span className="w-aside">
              {s.job.kind === 'manual'
                ? '직접 수행'
                : s.job.kind === 'linked'
                  ? 'API ' + s.job.api_connections.length + '개'
                  : '결과 처리'}
            </span>
          </div>
        ))}
      </div>
      {p.problem ? (
        <Warning>{p.problem}</Warning>
      ) : need > 0 ? (
        <Warning>확인이 필요한 결과가 있습니다. 시험 실행에서 원인을 확인하세요.</Warning>
      ) : null}
      <p className="g-help">
        <Info size={15} />
        {g.registered
          ? '업무 절차와 업무 지도에는 새로 등록하는 ' +
            version +
            '판만 표시됩니다. 기존 시험 기록은 유지됩니다.'
          : '이 브라우저의 업무 절차 목록과 업무 지도에 추가합니다. 사내 시스템에 공유되지 않습니다.'}
      </p>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          취소
        </button>
        <span className="grow" />
        {p.problem ? (
          <button className="btn primary" onClick={g.fix}>
            설정 확인
          </button>
        ) : (
          <button className="btn primary" onClick={g.publish}>
            <Check size={15} />
            {version === 1 ? '등록하기' : version + '판 등록하기'}
          </button>
        )}
      </div>
    </>
  )
}
export function Registered({ app, edition, session, just = false }) {
  if (!edition) return <p>등록한 절차를 찾을 수 없습니다.</p>
  const g = app.gs,
    d = edition.doc
  const open = (space) => {
    g.close()
    app.go(
      {
        space,
        id: edition.id,
        version: edition.version,
        scope: app.route.scope.includes(d.system) ? app.route.scope : [d.system],
        ...(space === 'map' ? { view: 'all' } : {}),
      },
      true,
    )
  }
  return (
    <>
      <div className="w-connectlead">
        <Glyph kind="filter" />
        <div>
          <small>
            {d.system} · {d.category} · {edition.version}판
          </small>
          <h3>{d.name}</h3>
        </div>
      </div>
      <p className="g-help w-pubtip">
        <Info size={15} />
        {session
          ? '저장이 차단되어 현재 탭에서만 확인할 수 있습니다.'
          : just
            ? '이 브라우저에 등록했습니다. 조건을 다시 편집해도 새 버전을 등록하기 전까지 이 절차는 유지됩니다.'
            : '이 브라우저에 등록한 절차입니다. 사내 시스템은 변경되지 않습니다.'}
      </p>
      <div className="w-optionlist w-openpub">
        <button onClick={() => open('guide')}>
          <BookOpen size={18} />
          <span>
            <strong>업무 절차에서 보기</strong>
            <small>등록한 단계와 작업을 GSOP로 확인합니다.</small>
          </span>
          <ChevronRight size={15} />
        </button>
        <button onClick={() => open('map')}>
          <Map size={18} />
          <span>
            <strong>업무 지도에서 보기</strong>
            <small>{d.system}의 다른 절차와 함께 봅니다.</small>
          </span>
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="g-dialogfoot">
        <button className="btn" onClick={g.close}>
          닫기
        </button>
        <span className="grow" />
        <button className="btn primary" onClick={() => g.restore(app, d, true)}>
          <Play size={15} fill="currentColor" />
          시험 실행
        </button>
      </div>
    </>
  )
}
export function Shelf({ app }) {
  const g = app.gs
  const entries = g.registry.filter((r) => app.route.scope.includes(r.doc.system))
  return (
    <>
      <p className="g-help">
        <Info size={15} />
        현재 선택한 시스템에서 이 브라우저에 등록한 절차입니다.
      </p>
      <div className="g-library">
        {!entries.length && (
          <p className="g-empty">등록한 절차가 없습니다. 절차를 작성한 뒤 ‘절차 등록’을 눌러 보세요.</p>
        )}
        {entries.map((r) => (
          <div className="g-flex" key={r.id}>
            <button onClick={() => g.show('published', { edition: r })}>
              <FileCheck2 size={18} />
              <span>
                <strong>{r.doc.name}</strong>
                <small>
                  {r.doc.system} · {r.doc.category} · {r.doc.stages.length}단계 · {r.version}판
                </small>
              </span>
              <div className="grow" />
              <ChevronRight size={15} />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
