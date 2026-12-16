"""Compare each rendered tool usage with its source jobs in the offline #62 mock.

Use --html for another build, --chromium for a local browser, or --api alarm
for a focused check. The wire oracle traverses the fixture documents instead
of using the API catalogue or the guide projection.
"""

import argparse
import json
from pathlib import Path
import subprocess

import verify_offline as browser

ORACLE = """
import { ALL_PROCEDURES, APIS, flatten } from './model/model.js'
import { criterion, technicalRule } from './semantics.js'
import { variants } from './knowledge.js'

const origins = {constant:'고정값', context:'업무 환경', user:'담당자 입력'}
const label = job => job.no + ' ' + job.name
const field = (output,input) => output.name === input.name ? output.name : output.name + input.name
const groups = Object.fromEntries(Object.keys(APIS).map(api => [api, []]))
for (const proc of Object.values(ALL_PROCEDURES)) {
  const jobs = flatten(proc)
  for (const job of jobs.filter(j => j.api)) {
    const op = APIS[job.api]
    const sources = Object.entries(op.inputs).map(([key,input]) => {
      const ref = job.inputs[key]
      if (ref.kind !== 'result') return [origins[ref.kind], input.name + ' ' + ref.value]
      const from = jobs.find(candidate => candidate.id === ref.job)
      return [label(from), field(APIS[from.api].outputs[ref.key], input)]
    })
    const targets = []
    const consumed = new Set()
    for (const dest of jobs) {
      for (const [key,ref] of Object.entries(dest.inputs || {})) {
        if (ref.kind !== 'result' || ref.job !== job.id) continue
        consumed.add(ref.key)
        targets.push([label(dest), field(op.outputs[ref.key], APIS[dest.api].inputs[key])])
      }
    }
    const retained = Object.keys(op.outputs).filter(key => !consumed.has(key))
    const variant = variants[job.task]
    groups[job.api].push({
      hash: '#tools/' + job.api + '/uses/' + proc.id + '/' + job.id,
      api: op.name, method: op.method, path: op.path, pid: proc.id, proc: proc.name, purpose: proc.category,
      job: label(job), stage: job.stageNo + '단계 · ' + job.stageName,
      sources, targets, retained,
      rule: (variant ? variant.name + ' ' : '') + criterion({proc,job}, variant || {rule: technicalRule(job.api,op)})
    })
  }
}
for (const uses of Object.values(groups)) {
  const procs = new Set(uses.map(u => u.pid)).size
  for (const row of uses) {
    row.procs = procs
    row.total = uses.length
  }
}
console.log(JSON.stringify(groups))
"""

# Each route is rendered by the app's hashchange listener. Wait for the new
# position before reading the active example and both ends of each SVG wire.
READ = """async batch => {
  const $ = selector => document.querySelector('.uTools ' + selector)
  const all = (selector, map) => Array.from(document.querySelectorAll('.uTools ' + selector), map)
  const text = selector => $(selector)?.textContent.trim()
  const issues = []
  for (const row of batch) {
    if (location.hash !== row.hash) {
      const navigated = new Promise(resolve =>
        window.addEventListener('hashchange', resolve, {once:true}))
      location.hash = row.hash
      await navigated
    }
    const ready = () => text('.xTaskTop h2') === row.api &&
      text('.xUseTitle strong') === row.proc && text('.xFocusJob strong') === row.job
    for (let i = 0; i < 60 && !ready(); i++) {
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    const check = (what, actual, expected) => {
      if (JSON.stringify(actual) !== JSON.stringify(expected))
        issues.push({hash:row.hash, what, actual, expected})
    }
    check('API', text('.xTaskTop h2'), row.api)
    check('method', text('.uMethod b'), row.method)
    check('path', text('.uMethod code'), row.path)
    check('procedure', text('.xUseTitle strong'), row.proc)
    check('stage', text('.xFocusJob span:first-child'), row.stage)
    check('position', text('.xFocusJob strong'), row.job)
    check('uses tab', $('.uToolTabs [data-tab=uses]')?.getAttribute('aria-selected'), 'true')
    check('uses', text('.uToolTabs [data-tab=uses] small'), String(row.total))
    check('procedure count', text('.xUseHead h3 small'), row.procs + '개 절차 · ' + row.total + '곳')
    const active = all('.xExampleUse[aria-pressed=true]', el =>
      [el.querySelector('strong').textContent, el.querySelector('.xAlias').textContent,
       el.classList.contains('kp-' + row.purpose)])
    check('selected example', active, [[row.proc, row.job, true]])
    if (row.total <= 4) check('visible examples', all('.xExampleUse', () => 1).length, row.total)
    check('completion', text('.xRuleLine > span:last-child'), row.rule)
    for (const [side,expected] of [['.xSources',row.sources], ['.xTargets',row.targets]]) {
      const actual = all(side + ' .xPoint', node =>
        [node.querySelector('.xPointTitle').textContent, node.querySelector('.xPointValue').textContent])
      check(side,actual,expected)
    }
    check('retained results', all('.xRetained code', node => node.textContent), row.retained)
    check('no consumer', !!$('.xNoTarget'), row.targets.length === 0)
    const wires = all('.xIO .xWires path[d]', node => [node.dataset.from,node.dataset.to])
    check('wires', wires, [
      ...row.sources.map((_, i) => ['i' + i, 'current']),
      ...row.targets.map((_, i) => ['current', 'o' + i])
    ])
    if (issues.length) return issues
  }
  return issues
}"""


def expectations():
    data = subprocess.check_output(["node", "--input-type=module", "-e", ORACLE], cwd=browser.ROOT)
    groups = json.loads(data)
    assert len(groups) == 500 and all(groups.values())
    rows = [row for group in groups.values() for row in group]
    assert len(rows) == len({r["hash"] for r in rows}) == 2070
    assert sum(len(r["sources"]) for r in rows) == 2366
    assert sum(len(r["targets"]) for r in rows) == 2019
    assert {r["hash"] for r in groups["alarm"]} == {
        f"#tools/alarm/uses/{pid}/alert" for pid in ("transfer", "shift", "incident", "anomaly")
    }
    assert len(groups["pm"]) == 40 and groups["pm"][0]["procs"] == 1
    assert len(groups["shared_shift"]) == 250
    return groups


def verify(rows):
    browser.load(1440, 900, start="tools/alarm/uses/shift/alert")
    try:
        for first in range(0, len(rows), 90):
            batch = rows[first : first + 90]
            problems = browser.page.evaluate(READ, batch)
            browser.intact()
            assert not problems, problems[:3]
            if first % 450 == 0:
                print("Compared", first + len(batch), "/", len(rows), flush=True)
    finally:
        browser.page.close()
    browser.intact()


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, default=browser.DEFAULT_HTML)
    parser.add_argument("--chromium")
    parser.add_argument("--api", help="Limit browser checks to a single API identifier")
    args = parser.parse_args()
    if not __debug__:
        parser.error("Run with assertions enabled")
    groups = expectations()
    if args.api:
        if args.api not in groups:
            parser.error("Unknown API identifier")
        groups = {args.api: groups[args.api]}
    rows = [row for group in groups.values() for row in group]
    with browser.session(args.html, args.chromium):
        verify(rows)
    print(
        "PASS",
        len(groups),
        "APIs,",
        len(rows),
        "positions,",
        sum(len(r["sources"]) for r in rows),
        "inputs,",
        sum(len(r["targets"]) for r in rows),
        "downstream bindings,",
        len(browser.errors),
        "browser errors,",
        len(browser.requests),
        "external requests",
    )


if __name__ == "__main__":
    run()
