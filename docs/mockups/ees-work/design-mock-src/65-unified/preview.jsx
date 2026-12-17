import { createRoot } from 'react-dom/client'
import Application from '@app/index.jsx'
import { bridge, user } from './offline.mjs'

const original = document.getElementById('edition63')
const current = document.getElementById('edition65')
const bar = document.getElementById('comparison')
const buttons = bar.querySelectorAll('button')
// A native modal makes its siblings inert. Keep the switch in the active sheet
// so it remains available to touch and keyboard users at small widths.
function placeSwitcher() {
  const sheets = document.querySelectorAll('dialog.sheet[open] > .modalBody')
  const parent = sheets[sheets.length - 1] || document.body
  if (bar.parentNode !== parent) parent.prepend(bar)
}
new MutationObserver(placeSwitcher).observe(document.getElementById('root'), {
  childList: true,
  attributes: true,
  subtree: true,
  attributeFilter: ['open'],
})
function choose(edition) {
  original.media = edition === '63' ? 'all' : 'not all'
  current.media = edition === '65' ? 'all' : 'not all'
  document.documentElement.dataset.edition = edition
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.value === edition))
}
buttons.forEach((button) => button.addEventListener('click', () => choose(button.value)))
document.addEventListener('keydown', (event) => {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['Digit1', 'Digit2'].includes(event.code)) return
  event.preventDefault()
  choose(event.code === 'Digit1' ? '63' : '65')
})
createRoot(document.getElementById('root')).render(<Application bridge={bridge} session={{ user }} />)
