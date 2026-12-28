import React, { useRef, useLayoutEffect, useState, useId } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  Check,
  TriangleAlert,
  X,
  GitBranch,
  Move,
  Waypoints,
  Link2,
  ChevronsRight,
} from 'lucide-react'
import { useFlow } from '../../shared/FlowContext.jsx'
import { numberType } from '../../domain/graph/sim98.js'
import { describe } from '../../domain/graph/edit98.js'

export function Callout({ children, warn = false, good = false, subtle = false }) {
  return (
    <div
      role={warn ? 'status' : undefined}
      className={'call98' + (warn ? ' warn98' : good ? ' good98' : subtle ? ' sub98' : '')}
    >
      {warn ? <TriangleAlert size={15} /> : good ? <Check size={15} /> : null}
      <div>{children}</div>
    </div>
  )
}
export function Button({ primary, danger, icon: Icon, children, className = '', ...props }) {
  return (
    <button
      type="button"
      className={'button98 ' + className + (primary ? ' primary98' : danger ? ' danger98' : '')}
      {...props}
    >
      {Icon && <Icon size={15} aria-hidden />}
      {children}
    </button>
  )
}
export function Select({
  label,
  value,
  change,
  options,
  hide = false,
  aria,
  disabled = false,
  sub = '',
}) {
  return (
    <label className="field98">
      {!hide && (
        <span>
          {label}
          {sub && <small>{sub}</small>}
        </span>
      )}
      <select
        aria-label={aria || label}
        value={value ?? ''}
        onChange={(e) => change(e.target.value)}
        disabled={disabled}
      >
        {options.map(([v, name, disabled]) => (
          <option value={v} key={v} disabled={!!disabled}>
            {name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Field({
  label,
  value,
  change,
  aria,
  placeholder,
  hide = false,
  max = 80,
  auto = false,
  ...rest
}) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    if (auto && matchMedia('(min-width:761px)').matches) ref.current?.focus({ preventScroll: true })
  }, [])
  return (
    <label className="field98">
      {!hide && <span>{label}</span>}
      <input
        ref={ref}
        aria-label={aria || label}
        value={value ?? ''}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        {...rest}
      />
    </label>
  )
}
export function Value({ f, value, change, aria, label, placeholder, hide }) {
  const id = useId()
  if (f?.type === 'boolean')
    return (
      <Select
        {...{ aria, label, hide, value, change }}
        options={[
          ['true', '참'],
          ['false', '거짓'],
        ]}
      />
    )
  return (
    <>
      <Field
        {...{ label, aria, value, change, hide }}
        max={180}
        list={f?.values?.length ? id : undefined}
        placeholder={placeholder || (numberType(f) ? '숫자 입력' : '비교할 값 입력')}
        type={numberType(f) ? 'number' : 'text'}
        step={numberType(f) ? (f.type === 'integer' ? 1 : 'any') : undefined}
      />
      {f?.values?.length > 0 && (
        <datalist id={id}>
          {f.values.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </>
  )
}
export function Intro({ k, children, kind = '기준 작업' }) {
  const { f } = useFlow()
  return (
    <div className="origin98">
      {k && (
        <>
          <span>{kind}</span>
          <strong>{describe(f, k)}</strong>
        </>
      )}
      {children}
    </div>
  )
}
export function Chain({ parts, stack = false }) {
  return (
    <div className={'chain98' + (stack ? ' vertical98' : '')}>
      {parts.filter(Boolean).map((x, i) => (
        <React.Fragment key={i}>
          {!!i && (stack ? <ArrowDown size={14} /> : <ArrowRight size={14} />)}
          <span>{x}</span>
        </React.Fragment>
      ))}
    </div>
  )
}
export function Summary({ items }) {
  return (
    <div className="changes98">
      {items.filter(Boolean).map(([l, t], i) => (
        <div key={i}>
          <span>{l}</span>
          <strong>{t}</strong>
        </div>
      ))}
    </div>
  )
}
export function Warnings({ plan }) {
  if (!plan) return null
  if (plan.error) return <Callout warn>{plan.error}</Callout>
  const warnings = [
    ...(plan.orphan || []).map(
      (t) => '‘' + t.title + '’에 들어오는 경로가 사라져요. 작업은 남아 있어요.',
    ),
    ...(plan.warnings || [])
      .filter((x) => !plan.orphan?.some((o) => o.key === x.id))
      .map((t) => t.message),
  ]
  return warnings.length ? (
    <Callout warn>
      {warnings[0]}
      {warnings.length > 1 ? ' 외 ' + (warnings.length - 1) + '건' : ''}
    </Callout>
  ) : null
}
export function Form({ title, back, children, foot, submit, label, disabled, danger, bare = false }) {
  const { design: d, phone, openPanel } = useFlow()
  const content = useRef(null)
  const exit = back || d.close
  const go = (e) => {
    e.preventDefault()
    if (!disabled && submit) submit()
  }
  useLayoutEffect(() => {
    if (d.error) content.current?.querySelector('.problem98')?.scrollIntoView({ block: 'nearest' })
  }, [d.error])
  return (
    <aside className="inspector79 act98" aria-label={title}>
      <div className="hd98">
        {!bare && (
          <button type="button" title="돌아가기" aria-label="돌아가기" onClick={exit}>
            <ArrowLeft size={17} />
          </button>
        )}
        <h2>{title}</h2>
        {!bare && (
          <button
            type="button"
            title="닫기"
            aria-label={title + ' 닫기'}
            onClick={() => {
              d.close()
              if (phone) openPanel(false)
            }}
          >
            <X size={17} />
          </button>
        )}
      </div>
      <form
        onSubmit={go}
        noValidate
        onChangeCapture={() => {
          d.report('')
          if (submit && d.mode !== 'data') d.setStaged(true)
        }}
      >
        <div className="body98" ref={content}>
          {children}
          {d.error && (
            <div className="problem98" role="alert">
              <Callout warn>{d.error}</Callout>
            </div>
          )}
        </div>
        {(foot || submit) && (
          <div className="foot98">
            {foot || (
              <>
                <Button onClick={exit}>취소</Button>
                <Button type="submit" danger={!!danger} primary={!danger} disabled={disabled}>
                  {label || '적용'}
                </Button>
              </>
            )}
          </div>
        )}
      </form>
    </aside>
  )
}
export function Quick98() {
  const { design: d, j, free } = useFlow()
  if (!d?.enabled || !j) return null
  const t = j.job,
    from = t.id,
    condition = t.route.mode === 'branch'
  return (
    <div className="quick98">
      <Button
        icon={GitBranch}
        className="fork98"
        onClick={() =>
          free && !condition
            ? free.open('fork101', { from })
            : d.show(condition ? 'routes' : 'branch', { from })
        }
      >
        {condition ? '분기 수정' : free ? '분기 추가' : '분기 만들기'}
      </Button>
      {free ? (
        <Button icon={Link2} onClick={() => free.begin(from)}>
          선 연결
        </Button>
      ) : (
        <Button icon={Move} onClick={() => d.show('move', { from })}>
          위치 이동
        </Button>
      )}
      {t.apis.length > 0 && (
        <Button
          icon={Link2}
          onClick={() => {
            const attachment = t.step?.inputs?.find((a) => a.f?.in === 'file')
            d.show(
              'data',
              attachment ? { from, api: attachment.link.id, name: attachment.name } : { from },
            )
          }}
        >
          입력 연결
        </Button>
      )}
    </div>
  )
}
export function NextPath({ from, label = '이 작업을 지나는 조건으로 보기' }) {
  const { design: d } = useFlow()
  return (
    <Button icon={Waypoints} className="text98" onClick={() => d.preview(from)}>
      {label}
    </Button>
  )
}
export function forward(f, key) {
  return f.jobs.filter((j) => j.m > f.byJob[key].m).map((j) => [j.job.id, describe(f, j.job.id)])
}
