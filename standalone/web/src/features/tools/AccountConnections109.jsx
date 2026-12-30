import { useState } from 'react'
import { TokenEditor, useRoutes109 } from './Token109.jsx'
import { AuthDialog109, PersonalHeaders109 } from './Auth109.jsx'
import './direct108.css'
import './universal109.css'

// Team members without tool-edit permission can still supply their own identity.
export default function AccountConnections109({ bridge }) {
  const store = useRoutes109(bridge)
  const [selected, select] = useState('')
  const [notice, say] = useState('')
  const [all, editAll] = useState(false)
  const [mode, toggleToken] = useState(false)
  const routes = store.routes.filter(
    (r) =>
      r.kind === 'personal' ||
      (r.kind === 'service' && r.ready && (r.scheme === 'bearer' || r.personal_headers?.length)),
  )
  const active = routes.find((r) => r.id === selected)
  if (store.error)
    return (
      <p className="formIssue" role="alert">
        {store.error}
      </p>
    )
  if (!routes.length) return null
  return (
    <details className="members109">
      <summary>내 API 인증</summary>
      {notice && <p role="status">{notice}</p>}
      {active ? (
        <div className="wb76">
          <div className="app76">
            <div className="direct108 direct109">
              <p className="accountTarget109">
                {active.method} {active.origin + active.path}
              </p>
              {!all && active.kind === 'service' && active.personal_headers?.length > 1 ? (
                <>
                  <p>헤더를 하나씩 등록하거나 변경할 수 있어요. 다른 인증값은 유지됩니다.</p>
                  <PersonalHeaders109 route={active} toggleToken={toggleToken} accountOnly />
                  <div className="line109">
                    <button className="light108" type="button" onClick={() => select('')}>
                      닫기
                    </button>
                    <button className="neutral108" type="button" onClick={() => editAll(true)}>
                      {active.scheme === 'bearer' ? '전체 설정 · 사용자 증명' : '전체 설정'}
                    </button>
                  </div>
                  <AuthDialog109
                    route={active}
                    mode={mode}
                    store={store}
                    bridge={bridge}
                    cancel={() => toggleToken(false)}
                    finish={(next) => {
                      say(
                        next.personal_registered.includes(mode.header)
                          ? '내 인증 헤더를 저장했습니다.'
                          : '내 인증 헤더를 해제했습니다.',
                      )
                      toggleToken(false)
                    }}
                  />
                </>
              ) : (
                <TokenEditor
                  key={active.id}
                  route={active}
                  store={store}
                  bridge={bridge}
                  proofOnly={active.kind === 'service'}
                  cancel={() => select('')}
                  finish={(next) => {
                    select('')
                    say(
                      next.kind === 'service'
                        ? next.personal_headers?.length
                          ? next.personal_ready
                            ? '내 인증 헤더를 저장했습니다.'
                            : '내 인증 헤더를 해제했습니다.'
                          : next.proof
                            ? '내 사용자 증명을 저장했습니다.'
                            : '내 사용자 증명을 해제했습니다.'
                        : next.ready
                          ? '개인 토큰을 저장했습니다.'
                          : '개인 토큰을 해제했습니다.',
                    )
                  }}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        routes.map((route) => {
          const personal = route.kind === 'personal'
          const required = !!route.personal_headers?.length
          const ready = personal ? route.ready : required ? route.personal_ready : route.proof
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => {
                say('')
                editAll(false)
                toggleToken(false)
                select(route.id)
              }}
            >
              <b>
                {personal ? '개인 토큰' : required ? '내 인증 헤더' : '내 사용자 증명 · 선택'}{' '}
                {ready ? '관리' : '등록'}
              </b>
              <small>
                {route.name ? route.name + ' · ' : ''}
                {route.method} {route.origin + route.path}
              </small>
            </button>
          )
        })
      )}
    </details>
  )
}
