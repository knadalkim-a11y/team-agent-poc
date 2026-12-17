import logo from '@app/logo.svg'
import { Modal } from '@app/shared.jsx'
import { notice } from './offline.mjs'

export function Brand() {
  return (
    <span className="identity">
      <img alt="" src={logo} width="30" height="30" />
      EES Workflow
    </span>
  )
}
export function Profile() {
  return <p>시안에서는 예시 계정만 표시합니다. {notice}</p>
}
export default function Settings({ close }) {
  return (
    <Modal title="관리 설정" close={close}>
      <p>계정과 권한 관리는 독립 앱에서 이용할 수 있습니다. {notice}</p>
    </Modal>
  )
}
