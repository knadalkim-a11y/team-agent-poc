import { useState } from 'react'
import { Download } from 'lucide-react'
import { Modal } from './model/common'

// Recreate only the immutable application and its licenses. Current DOM, query,
// pins, measurements, user-entered fields and any host scripts are never copied.
const filename = 'ees-workflow-62.html'
function cleanCopy() {
  const pieces = [
    'meta[charset]',
    'meta[name=viewport]',
    'meta[http-equiv="Content-Security-Policy"]',
    'style[data-mock-fonts]',
    'style#journey-theme',
    'script#journey-code',
    'script#dependency-licenses',
    'script#font-licenses',
  ]
  const [charset, viewport, policy, fonts, theme, code, license, fontLicense] = pieces.map((selector) => {
    const el = document.querySelector(selector)
    if (!el || el.hasAttribute('src')) throw new Error('Missing built-in source')
    return el.outerHTML
  })
  return new Blob(
    [
      [
        '<!doctype html>',
        '<html lang="ko">',
        '<head>',
        charset,
        viewport,
        policy,
        '<title>업무 지도 · EES Workflow</title>',
        fonts,
        theme,
        '</head>',
        '<body>',
        '<div id="root"></div>',
        code,
        license,
        fontLicense,
        '</body>',
        '</html>',
        '',
      ].join('\n'),
    ],
    { type: 'text/html;charset=utf-8' },
  )
}
export function SaveExample() {
  const [problem, set] = useState(false)
  function save() {
    try {
      const asset = URL.createObjectURL(cleanCopy())
      const link = document.createElement('a')
      link.href = asset
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(asset), 30000)
      set(false)
    } catch {
      set(true)
    }
  }
  return (
    <>
      <button className="btn primary" type="button" onClick={save}>
        <Download size={16} />
        HTML 내려받기
      </button>
      {problem && (
        <p role="alert" className="caution">
          화면 파일을 준비하지 못했습니다. 페이지를 다시 열어 주세요.
        </p>
      )}
    </>
  )
}
export default function Offline({ close }) {
  return (
    <Modal title="62번 시안 내려받기" close={close} className="jOffline">
      <h3>업무 지도·업무 절차·실행 기록·도구</h3>
      <p>
        HTML 파일 하나로 저장합니다. 내려받은 파일을 브라우저에서 열면 인터넷 없이 업무 절차와 업무 지도,
        실행 예시를 살펴볼 수 있습니다.
      </p>
      <p>합성 자료만 포함합니다. 이 탭에서 편집한 초안과 즐겨찾기는 파일에 담지 않습니다.</p>
      <div>
        <button className="btn outline" onClick={close}>
          업무 지도로 돌아가기
        </button>
        <SaveExample />
      </div>
    </Modal>
  )
}
