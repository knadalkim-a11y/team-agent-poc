import { useRef, useLayoutEffect } from 'react'
import {
  ChevronRight,
  ChevronLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Copy,
  Trash2,
  TriangleAlert,
  PanelRightClose,
  GitBranch,
  GitMerge,
  Link2,
  X,
  Check,
  Square,
  Layers3,
  CornerDownRight,
  Maximize2,
  Minimize2,
  ClipboardPaste,
  BookOpen,
  FileText,
} from 'lucide-react'
import { Btn, Pic, cx } from './parts.jsx'
import { incomingJobs, jobTitle, stageTitle } from './graph.js'
import { useFlow } from './Context.jsx'
import { newId } from '../actions.js'
import { categories } from '../model.js'
import { jobName } from '../workbench/paths.js'
import { Text, Select, Toggle, FieldHead, Section, Alert, Notice, LinkRow } from './Widgets.jsx'

export function Panel({ children, extra }) {
  const {
    id,
    selected,
    f,
    activeApi,
    j,
    stage,
    phone,
    tall,
    full,
    openPanel,
    issues,
    page,
    duplicate,
    remove,
    shift,
    locked,
    cancel,
    change,
    def,
    canCopy,
    supported,
    startScope,
    moveApi,
  } = useFlow()
  const inner = useRef(null)
  const sub = page !== 'main'
  const pos = activeApi ? activeApi.slot - 1 : j ? j.k : f.byStage[id]?.i
  const count = activeApi ? j.job.apis.length : j ? stage.jobs.length : f.stages.length
  const label = activeApi ? 'API' : j ? '작업' : '단계'
  const title =
    {
      api: 'API 설정',
      picker: 'API 연결',
      route: '실행 조건',
      data: '입력·결과',
      join: '경로 합류',
      edges: '결과 전달',
    }[page] || (id === 'root' ? '절차 정보' : label + ' 설정')
  useLayoutEffect(() => {
    inner.current?.scrollTo(0, 0)
  }, [id, page])
  const warnings = issues.filter((x) => x.id === selected)
  const move = (delta) => (activeApi ? moveApi(delta) : shift(delta))
  return (
    <aside className="inspector79 side80" aria-label={title}>
      <div className="pane79 detailCap79 head80">
        {sub && <Btn icon={ChevronLeft} label="작업 설정으로" onClick={cancel} />}
        <h2 aria-live="polite">{title}</h2>
        {stage && <span className="itemNo80">{j?.no || f.byStage[id]?.no}</span>}
        <span className="end79" />
        {(!sub || activeApi) && stage && !locked && (
          <div className="itemTools80">
            <Btn
              icon={ArrowUp}
              label={label + ' 위로 이동'}
              disabled={pos === 0}
              onClick={() => move(-1)}
            />
            <Btn
              icon={ArrowDown}
              label={label + ' 아래로 이동'}
              disabled={pos === count - 1}
              onClick={() => move(1)}
            />
            {!activeApi && canCopy && <Btn icon={Copy} label={label + ' 복제'} onClick={duplicate} />}
            {!activeApi && (
              <Btn icon={Trash2} label={label + ' 삭제'} className="remove80" onClick={remove} />
            )}
          </div>
        )}
        {phone && (
          <Btn
            className="tallBtn80"
            icon={tall ? Minimize2 : Maximize2}
            label={tall ? '설정 줄이기' : '설정 크게 보기'}
            onClick={() => full(!tall)}
          />
        )}
        <Btn
          icon={phone ? X : PanelRightClose}
          label={phone ? '패널 닫기' : '패널 접기'}
          onClick={() => openPanel(false)}
        />
      </div>
      <div
        ref={inner}
        className={cx(
          'details79',
          sub && page !== 'join' ? 'native81 inspector-content scroll' : 'fields80',
        )}
        tabIndex={0}
        role="region"
        aria-label="설정 내용"
      >
        {!!warnings.length && <Alert items={warnings} />}
        {page === 'join' ? (
          <JoinPanel />
        ) : sub ? (
          children
        ) : id === 'root' ? (
          <Document />
        ) : j ? (
          <Job key={id}>{extra}</Job>
        ) : stage ? (
          <Stage />
        ) : (
          <Document />
        )}
      </div>
      {sub && (
        <div className="foot80">
          <Btn icon={ChevronLeft} kind="outline" onClick={cancel}>
            {locked ? '설정 취소' : '작업으로 돌아가기'}
          </Btn>
          {supported && j && !locked && (
            <Btn
              icon={Check}
              kind="outline"
              onClick={() => startScope(activeApi ? 'api' : 'job', j.job.id, '', activeApi?.link)}
            >
              {activeApi ? '이 API만 조회' : '이 작업만 시험'}
            </Btn>
          )}
        </div>
      )}
    </aside>
  )
}
function Document() {
  const { def, change, f, select, systems, saved, addStage, paste, pop, sandbox } = useFlow()
  const update = (key, value) =>
    change(
      (d) => {
        d[key] = value
      },
      false,
      'doc' + key,
    )
  return (
    <>
      <Section>
        <Text
          label="절차 이름"
          value={def.name}
          change={(v) => update('name', v)}
          placeholder="예) 설비 이상 점검"
        />
        <div className="pair81">
          <Select
            label="시스템"
            options={systems}
            disabled={!!saved}
            value={def.system_id}
            change={(v) => update('system_id', v)}
          />
          <Select
            label="업무 분류"
            options={Object.entries(categories)}
            value={def.category}
            change={(v) => update('category', v)}
          />
        </div>
        <Text
          label="업무 설명"
          rows={3}
          value={def.description || ''}
          change={(v) => update('description', v)}
          placeholder="이 절차를 언제 시작하고 무엇을 확인하나요?"
        />
        <Select
          label="수행 범위"
          value={def.execution_scope || ''}
          change={(v) => update('execution_scope', v)}
          options={[
            ...(!def.execution_scope ? [['', '기존 설정 유지']] : []),
            ['system', '시스템 단위'],
            ['factory', '공장 단위'],
          ]}
        />
        <Select
          label="작업 진행"
          value={def.job_order || 'dependencies'}
          disabled={f.jobs.some((x) => x.job.step.node.route)}
          options={[
            ['sequential', '등록한 순서대로'],
            ['dependencies', '선행 조건과 담당자 확인에 따라'],
          ]}
          change={(v) => update('job_order', v)}
        />
      </Section>
      <Section>
        <FieldHead
          action={
            <Btn icon={Plus} onClick={() => addStage()}>
              단계 추가
            </Btn>
          }
        >
          단계 <em>{f.stages.length}</em>
        </FieldHead>
        <div className="links80">
          {f.stages.map(({ stage: t, no }) => (
            <LinkRow
              key={t.id}
              no={no}
              title={stageTitle(t)}
              info={'작업 ' + t.jobs.length + '개'}
              go={() => select(t.id)}
            />
          ))}
        </div>
        {paste && (
          <Btn kind="outline" icon={ClipboardPaste} onClick={paste}>
            여러 작업 붙여넣기
          </Btn>
        )}
        <Btn kind="outline" icon={BookOpen} onClick={() => pop({ kind: 'read' })}>
          GSOP로 읽기
        </Btn>
        {sandbox && <Notice>연습용 초안은 이 창에서만 유지됩니다.</Notice>}
      </Section>
    </>
  )
}
function Stage() {
  const { stage, f, patchNode, addJob, select, node, addStage } = useFlow()
  return (
    <>
      <Section>
        <Text
          label="단계 이름"
          value={stage.title}
          change={(v) => patchNode({ name: v })}
          placeholder="예) 점검 대상 선정"
        />
        <Text
          label="단계 설명"
          rows={2}
          value={node.instructions ?? node.description ?? ''}
          change={(v) => patchNode({ instructions: v })}
          placeholder="이 단계에서 확인할 내용을 적으세요."
        />
      </Section>
      <Section>
        <FieldHead
          action={
            <Btn icon={Plus} label="이 단계에 작업 추가" onClick={() => addJob(stage.id)}>
              작업 추가
            </Btn>
          }
        >
          작업 <em>{stage.jobs.length}</em>
        </FieldHead>
        <div className="links80">
          {stage.jobs.map((z) => (
            <LinkRow
              key={z.id}
              no={f.byJob[z.id].no}
              title={jobTitle(z)}
              info={z.apis.length ? 'API ' + z.apis.length + '개' : '직접 수행'}
              go={() => select(z.id)}
            />
          ))}
        </div>
        <Requirements />
      </Section>
      <Section>
        <Btn kind="outline" className="wide80" icon={Layers3} onClick={() => addStage(stage.id)}>
          바로 다음에 단계 추가
        </Btn>
      </Section>
    </>
  )
}
function Requirements() {
  const { node, j, f, stage, patchNode } = useFlow()
  const deps = node.deps || []
  const list = f.stages.flatMap((t) => {
    const prev = t.i < f.byStage[stage.id].i
    return [
      ...(prev || deps.includes(t.stage.id) ? [[t.stage.id, t.no + '단계 ' + stageTitle(t.stage)]] : []),
      ...t.stage.jobs
        .filter((z) => prev || (j && f.byJob[z.id].m < j.m) || deps.includes(z.id))
        .map((z) => [z.id, f.byJob[z.id].no + ' ' + jobTitle(z)]),
    ]
  })
  if (!list.length) return null
  return (
    <details className="deps81">
      <summary>
        선행 작업 <small>{deps.length ? deps.length + '개' : '지정 안 함'}</small>
      </summary>
      {list.map(([id, title]) => (
        <label key={id}>
          <input
            type="checkbox"
            checked={deps.includes(id)}
            disabled={node.connection_deps?.includes(id)}
            onChange={(e) =>
              patchNode({ deps: e.target.checked ? [...deps, id] : deps.filter((x) => x !== id) })
            }
          />
          {title}
        </label>
      ))}
    </details>
  )
}
function JoinPanel() {
  const { j, f, select } = useFlow()
  if (!j) return null
  return (
    <Section>
      <h3>
        {j.no} {jobTitle(j.job)}
      </h3>
      <Notice>
        선택된 경로 하나가 도착하면 이 작업을 한 번 실행합니다. 다른 경로는 기다리지 않습니다.
      </Notice>
      <div className="links80">
        {j.job.incoming.map(({ from, exit }) => (
          <LinkRow
            key={JSON.stringify([from, exit.id])}
            no={f.byJob[from].no}
            title={f.byJob[from].job.title}
            info={exit.text}
            go={() => select(from, 'route')}
          />
        ))}
      </div>
      <p className="muted80">
        여러 경로가 만나는 작업의 필수 입력은 모든 경로에서 얻을 수 있어야 합니다.
      </p>
    </Section>
  )
}
function Checks() {
  const { node, patchNode } = useFlow()
  const list = node.confirmation_items || []
  const ref = useRef(null)
  const linked = node.api_connections?.length
  const change = (items) =>
    patchNode({
      confirmation_items: items,
      ...(!linked ? { result_block: items.length ? 'checklist' : 'human_confirm' } : {}),
    })
  return (
    <div className="checks80">
      {!linked && (
        <>
          <FieldHead
            action={
              <Btn
                icon={Plus}
                disabled={list.length >= 100}
                onClick={() => {
                  change([...list, { id: newId('c'), name: '' }])
                  requestAnimationFrame(() => ref.current?.querySelector('li:last-child input')?.focus())
                }}
              >
                항목 추가
              </Btn>
            }
          >
            확인 목록 {list.length > 0 && <em>{list.length}</em>}
          </FieldHead>
          <ol ref={ref}>
            {list.map((c, i) => (
              <li key={c.id}>
                <span>{i + 1}</span>
                <input
                  aria-label={'확인 항목 ' + (i + 1)}
                  maxLength={160}
                  value={c.name}
                  onChange={(e) =>
                    change(list.map((x) => (x === c ? { ...c, name: e.target.value } : x)))
                  }
                />
                <Btn
                  label={'확인 항목 ' + (i + 1) + ' 삭제'}
                  icon={X}
                  onClick={() => change(list.filter((x) => x !== c))}
                />
              </li>
            ))}
          </ol>
        </>
      )}
      <label className="noteCheck81">
        <input
          type="checkbox"
          checked={!!node.confirmation_note_required}
          onChange={(e) => patchNode({ confirmation_note_required: e.target.checked })}
        />
        확인 메모 필수
      </label>
    </div>
  )
}
function Job({ children }) {
  const {
    id,
    f,
    j,
    stage,
    select,
    addJob,
    move,
    p,
    node,
    patchNode,
    target,
    openPicker,
    supported,
    advanced,
    issues,
  } = useFlow()
  const z = j.job
  const cond = z.route.mode === 'branch'
  const info = z.apis.length ? 'API 실행 후 확인을 기다립니다.' : '담당자가 직접 수행합니다.'
  const count = incomingJobs(z).length
  const reviews = f.apis.filter((x) => x.m < j.m && !x.job.route.local && x.call.l.outputs?.length)
  const review = reviews.find(
    (x) => x.job.id === node.review_source?.job_id && x.link === node.review_source.connection_id,
  )
  return (
    <>
      <Section>
        <Text
          label="작업 이름"
          value={z.title}
          change={(v) => patchNode({ name: v })}
          placeholder="예) 누락 설비 확인"
        />
        <Text
          label="수행 내용"
          rows={2}
          value={node.instructions || ''}
          change={(v) => patchNode({ instructions: v })}
          placeholder="담당자가 할 일을 적으세요."
        />
      </Section>
      {target ? (
        <Section className="services80">
          <FieldHead
            action={
              <Btn
                className="addApi80"
                icon={Plus}
                label="API 연결"
                disabled={z.apis.length >= 16}
                onClick={() => openPicker(id)}
              >
                API 연결
              </Btn>
            }
          >
            연결한 API <em>{z.apis.length}</em>
          </FieldHead>
          {z.apis.length ? (
            <div className="links80">
              {z.apis.map((a, i) => {
                const problem = issues.some((x) => x.link === a.link && x.id === id)
                const values = Object.values(a.inputs)
                return (
                  <LinkRow
                    key={a.id}
                    no={String(i + 1)}
                    title={a.title}
                    info={
                      problem
                        ? '확인 필요'
                        : values[0]?.column || a.call.op?.inputs[0]?.label || '입력 없음'
                    }
                    icon={problem ? TriangleAlert : values.length ? Link2 : undefined}
                    warn={problem}
                    go={() => select(a.id)}
                  />
                )
              })}
            </div>
          ) : (
            <p className="muted80">조회나 처리가 필요하면 API를 연결하세요.</p>
          )}
          <div className="confirmRow80">
            <Toggle
              label="담당자 확인"
              value={z.confirm}
              fixed={!z.apis.length}
              change={(v) =>
                patchNode({
                  human_confirmation: v,
                  ...(!v
                    ? { confirmation_note_required: false, manual_outputs: [], review_source: undefined }
                    : {}),
                })
              }
              info={z.confirm ? info : 'API가 끝나면 바로 다음으로 진행합니다.'}
            />
          </div>
          {supported && z.confirm && (reviews.length > 0 || node.review_source) && (
            <Select
              label="함께 볼 이전 결과"
              value={node.review_source ? review?.id || '' : 'none'}
              empty="출처를 다시 선택하세요"
              options={[
                ['none', '이전 결과 없이 확인'],
                ...reviews.map((x) => [
                  x.id,
                  x.no + ' ' + x.title + (x.job.apis.length > 1 ? ' · API ' + x.slot : ''),
                ]),
              ]}
              change={(v) => {
                const x = reviews.find((r) => r.id === v)
                patchNode({ review_source: x ? { job_id: x.job.id, connection_id: x.link } : undefined })
              }}
            />
          )}
          {z.confirm && <Checks />}
        </Section>
      ) : (
        <Section>
          <Notice>이 작업에는 기존 방식으로 설정한 도구 또는 별도 판정 절차가 있습니다.</Notice>
          <Btn kind="outline" onClick={advanced}>
            도구와 판정 설정
          </Btn>
        </Section>
      )}
      <Section className="routes80">
        {supported && (
          <button
            className={cx('toNext80', cond && 'cond80')}
            onClick={() => select(id, 'route')}
            title="다음 작업 및 실행 조건"
          >
            <Pic icon={cond ? GitBranch : z.route.mode === 'end' ? Square : CornerDownRight} size={17} />
            <span>
              <b>{cond ? '결과에 따라 분기' : z.route.mode === 'end' ? '여기서 종료' : '다음 작업'}</b>
              <small>
                {cond
                  ? z.exits[0].text + ' → ' + jobName(p, z.exits[0].to)
                  : z.route.mode === 'end'
                    ? '다음 작업을 실행하지 않음'
                    : jobName(p, z.route.next)}
              </small>
            </span>
            <i>실행 조건</i>
            <Pic icon={ChevronRight} size={15} />
          </button>
        )}
        {count > 1 && (
          <Btn icon={GitMerge} className="data81" onClick={() => select(id, 'join')}>
            {count}개 경로 합류
          </Btn>
        )}
        <Text
          label="완료 기준"
          limit={250}
          value={node.completion?.rule || ''}
          change={(v) => patchNode({ completion: { ...node.completion, rule: v } })}
          placeholder="예) 모든 대상 설비의 점검 기록을 확인함"
        />
        <Requirements />
        {target && (
          <Btn
            icon={z.apis.length ? Link2 : FileText}
            kind="outline"
            className="wide80"
            onClick={() => select(id, 'data')}
          >
            {z.apis.length ? '입력·결과와 전달 설정' : '입력·결과와 확인용 파일'}
          </Btn>
        )}
        {children}
      </Section>
      <Section>
        <Select
          label="소속 단계"
          value={stage.id}
          options={f.stages.map((t) => [t.stage.id, t.no + ' ' + stageTitle(t.stage)])}
          change={(sid) => move(id, sid)}
        />
        <Btn kind="outline" className="wide80" icon={Plus} onClick={() => addJob(stage.id, id)}>
          이 작업 다음에 추가
        </Btn>
        {target && advanced && (
          <Btn className="wide80" onClick={advanced}>
            기존 도구와 판정 설정
          </Btn>
        )}
      </Section>
    </>
  )
}
