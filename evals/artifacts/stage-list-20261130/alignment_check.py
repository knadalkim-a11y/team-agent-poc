"""Measures whether the procedure screen of the real program is aligned, row by row.

product_compare.py answers "is the program what the mock drew". This answers another question: do the rows stand
on shared lines, also the kinds of row the mock did not draw (values to type, a check list, a verdict to choose,
a long verdict word, a failed run, an opened record). One synthetic procedure holds those rows; it is brought to a
mixed state through the service, opened in the built program, unfolded by pressing its rows, and every row is
measured at three window sizes.

usage, from the repository root with the built program in dist/branding:
  EES_TEST_BRANDING_DIR=dist/branding EES_TEST_CHROME=/path/to/chrome \
      python evals/artifacts/stage-list-20261130/alignment_check.py OUTPUT_DIR
"""
import asyncio
import base64
import json
from pathlib import Path
import sys
import unittest
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from ees_work_integrated_fixture import IntegratedNativeCase  # noqa: E402

OUTPUT = Path(sys.argv.pop(1)) if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else ROOT / 'dist/stage-list-alignment'
SIZES = ((1920, 1080), (1366, 768), (480, 900))
READ = 'synthetic-read'
JUDGMENTS = [{'id': 'approved', 'label': '승인', 'status': 'completed'}, {'id': 'conditional', 'label': '조건부 승인', 'status': 'completed'},
    {'id': 'rejected', 'label': '미승인', 'status': 'failed'}]
# Every box is measured from the corner of the middle screen, scrolled or not. text(): the box of the letters
# themselves, not of the element that holds them (an element can be wider than what a person sees of it).
MEASURE = r"""(()=>{
  const root=document.querySelector('#ees-work-content'),R=root.getBoundingClientRect(),n=v=>Math.round(v*10)/10;
  const box=r=>r&&r.width>=0?{l:n(r.left-R.left),r:n(r.right-R.left),t:n(r.top-R.top+root.scrollTop),b:n(r.bottom-R.top+root.scrollTop),w:n(r.width),h:n(r.height),cy:n((r.top+r.bottom)/2-R.top+root.scrollTop)}:null;
  const of=el=>el?box(el.getBoundingClientRect()):null;
  const text=el=>{if(!el)return null;const range=document.createRange();range.selectNodeContents(el);const rects=[...range.getClientRects()].filter(r=>r.width>0);if(!rects.length)return null;
    const first=rects[0],all=range.getBoundingClientRect();return {...box(all),first_cy:n((first.top+first.bottom)/2-R.top+root.scrollTop),lines:new Set(rects.map(r=>Math.round(r.top))).size};};
  const word=el=>el?el.textContent.replace(/\s+/g,' ').trim():'';
  const rows=[...root.querySelectorAll('.ew-run-stage-row,.ew-run-job-row')].map(row=>{
    const stage=row.dataset.row==='stage',act=row.querySelector('.ew-run-act'),control=act?.firstElementChild,state=row.querySelector('.ew-run-state');
    return {kind:row.dataset.row,id:row.dataset.nodeId||row.dataset.jobId,name:word(row.querySelector('strong')),row:of(row),number:of(row.querySelector('.ew-center-task-number')),number_text:text(row.querySelector('.ew-center-task-number')),
      name_text:text(row.querySelector('strong')),description:text(row.querySelector('small')),state:of(state),state_word:word(state),state_text:text(state?.lastElementChild),dot:of(state?.querySelector('.ew-vd-dot')),
      act:of(act),control:of(control),control_word:word(control),control_class:control?control.className:'',control_text:text(control?.querySelector('span')||control),fold:of(row.querySelector('.ew-run-fold')),
      open:stage?row.parentElement.dataset.open:row.parentElement.dataset.expanded};});
  const unders=[...root.querySelectorAll('.ew-run-job-under')].map(under=>({id:under.id.replace('stage-under-',''),box:of(under),padding:[parseFloat(getComputedStyle(under).paddingLeft),parseFloat(getComputedStyle(under).paddingRight)],
    parts:[...under.children].map(part=>({what:part.tagName.toLowerCase()+(part.className?'.'+[...part.classList].join('.'):''),word:word(part).slice(0,40),box:of(part),text:['P','BUTTON'].includes(part.tagName)?text(part.querySelector('span')&&part.tagName==='BUTTON'&&part.classList.contains('ew-vd-run')?part.querySelector('span'):part):null})),
    labels:[...under.querySelectorAll('.ew-vd-ask-values dt')].map(item=>({word:word(item),text:text(item.querySelector('label')||item)})),fields:[...under.querySelectorAll('.ew-vd-ask-values dd :is(input,textarea,select)')].map(item=>({name:item.name,box:of(item)})),
    headings:[...under.querySelectorAll('h4')].map(item=>({word:word(item),text:text(item)})),note:of(under.querySelector('[data-stage-note]')),evidence:of(under.querySelector('.ew-vd-evidence:not(.ew-vd-job-values)'))}));
  const checks=[...root.querySelectorAll('.ew-vd-checks')].map(list=>({job:list.closest('[data-stage-job]')?.dataset.stageJob,box:of(list),items:[...list.children].map(item=>({done:item.dataset.done,mark:of(item.querySelector('input,.ew-vd-check-done')),name:text(item.querySelector('label>span,li>span:not(.ew-vd-check-done)')),when:text(item.querySelector('small')),row:of(item)}))}));
  const head=root.querySelector('.ew-vd-head'),tabs=[...root.querySelectorAll('.ew-center-tabs>button')],summary=root.querySelector('.ew-stage-summary'),tree=root.querySelector('#ees-run-tree');
  return {window:[innerWidth,innerHeight],screen:{w:n(R.width),h:n(R.height),scroll:root.scrollHeight>root.clientHeight+1,sideways:root.scrollWidth>root.clientWidth+1},
    head:{title:text(head?.querySelector('h2')),purpose:text(head?.querySelector('.ew-overview-purpose')),scope:text(head?.querySelector('.ew-center-scope')),more:of(head?.querySelector('.ew-icon-button'))},
    tabs:{bar:of(root.querySelector('.ew-center-tabs')),first:text(tabs[0]),buttons:tabs.map(of)},
    lines:[...root.querySelectorAll('#ees-work-content>.ew-warning,#ees-work-content>.ew-stage-runtime,.ew-stage-runtime>*')].map(item=>({what:item.className,box:of(item),text:text(item)})),
    summary:summary?{box:of(summary),count:text(summary.querySelector('h3')),done:text(summary.querySelector('.ew-stage-completed')),button:of(summary.querySelector('.ew-stage-run-button')),button_word:word(summary.querySelector('.ew-stage-run-button'))}:null,
    tree:of(tree),narrow:tree?getComputedStyle(tree.querySelector('.ew-run-stage-row')).gridTemplateColumns.split(' ').length===3:null,rows,unders,checks,
    cards:[...root.querySelectorAll('.ew-authored-stage-card')].map(of),
    log:[...root.querySelectorAll('.ew-vd-log>li')].slice(0,6).map(item=>({time:text(item.querySelector('time')),words:text(item.querySelector('span'))})),
    rules:[...root.querySelectorAll('.ew-vd-rules h3,.ew-vd-rules li b,.ew-vd-rules p')].slice(0,8).map(item=>({what:item.tagName,word:word(item).slice(0,20),text:text(item)})),
    heading:text(root.querySelector('#ees-work-content>.ew-center-task-heading:not(.ew-stage-summary) h3'))};
})()"""


class AlignmentCheck(IntegratedNativeCase):
    def procedure(self):
        created = self.command('create_workflow', name='정렬 점검 절차', system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['description'] = '시안에 없던 줄까지 한 절차에 모아 정렬을 잽니다.'
        tool = {'mode': 'tool', 'result_block': 'values', 'human_confirmation': False, 'inputs': [],
            'tool_reference': {'tool_id': READ, 'function': 'read', 'revision': 1, 'content_hash': 'a' * 64, 'schema_hash': 'b' * 64}}
        stages = (
            ('s1', '입력과 조회', (
                ('a', '대상 서버 입력', {'mode': 'human', 'result_block': 'human_confirm', 'instructions': '확인할 서버를 적습니다.',
                    'inputs': [{'id': 'server', 'name': '서버 이름', 'type': 'text', 'scope': 'run', 'required': True}, {'id': 'count', 'name': '대수', 'type': 'number', 'scope': 'run'}]}),
                ('b', '서버 IP 조회', {**tool, 'instructions': '자산 목록에서 서버 IP를 가져옵니다.'}),
                ('c', '측정값 조회', {**tool, 'result_block': 'human_confirm', 'human_confirmation': True, 'instructions': '결과를 사람이 보고 판정합니다.'}))),
            ('s2', '확인과 판정', (
                ('d', '현장 확인 목록', {'mode': 'human', 'result_block': 'checklist', 'inputs': [], 'instructions': '항목을 하나씩 확인합니다.',
                    'confirmation_items': [{'id': 'k1', 'name': '전원 확인'}, {'id': 'k2', 'name': '케이블 확인'}, {'id': 'k3', 'name': '라벨 확인'}]}),
                ('e', '최종 승인', {'mode': 'human', 'result_block': 'human_confirm', 'inputs': [], 'judgments': JUDGMENTS, 'instructions': '승인 여부를 정합니다.'}),
                ('f', 'OA망 ping 실행', {**tool, 'instructions': '서버에서 OA망으로 ping을 보냅니다.'}))),
            ('s3', '이름이 아주 긴 단계: 서버에서 OA망으로 통신이 되는지 구간별로 나누어 차례로 확인하는 마무리 단계', (
                ('g', '이름이 아주 긴 작업: 구간별 응답 시간을 표로 정리해 담당자에게 넘기기 전에 한 번 더 읽어 보는 확인', {'mode': 'human', 'result_block': 'human_confirm', 'inputs': [],
                    'instructions': '설명도 길게 적은 경우입니다. 줄이 넘어가도 오른쪽 세 자리가 제자리에 있는지 봅니다.'}),
                ('h', '결과 정리 조회', {**tool, 'instructions': ''}))),
        )
        definition['nodes'][root]['children'] = [stage for stage, _, _ in stages]
        for stage, label, jobs in stages:
            definition['nodes'][stage] = {'id': stage, 'type': 't', 'name': label, 'parent': root, 'children': [job for job, _, _ in jobs], 'deps': []}
            for job, title, more in jobs:
                definition['nodes'][job] = {'id': job, 'type': 'j', 'name': title, 'parent': stage, 'children': [], 'deps': [], **more}
        saved = self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        return key

    def run_tool(self, run, job, failed=False):
        self.bridge.result = {'status': 'failed' if failed else 'succeeded', 'completeness': 'complete', 'items': [], 'data': {'summary': '합성 조회 근거'}}
        asyncio.run(self.server.workflow.operations.command(self.server.user, {'action': 'execute_job', 'run_id': run['id'], 'job_id': job,
            'expected_revision': run['revision'], 'request_id': str(uuid4())}))
        return self.state(run_id=run['id'])['run']

    def size(self, width, height):
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
        self.viewport_applied()
        self.browser.evaluate('new Promise(done=>setTimeout(()=>done(true),450))')

    def picture(self, label):
        self.browser.evaluate('document.fonts.ready.then(()=>true)')
        data = self.browser.call('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False})['data']
        (OUTPUT / (label + '.png')).write_bytes(base64.b64decode(data))

    def measure(self, state, taken, scroll_to=''):
        for width, height in SIZES:
            self.size(width, height)
            self.wait("document.querySelector('#ees-work-panel')?.getAttribute('aria-busy') === 'false'")
            self.browser.call('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 0, 'y': 0})
            self.browser.evaluate("document.querySelector('#ees-work-content').scrollTop=0")
            taken[state + '/' + str(width)] = self.browser.evaluate(MEASURE)
            self.picture(state + '-' + str(width))
            if scroll_to:
                self.browser.evaluate("document.querySelector(" + json.dumps(scroll_to) + ")?.scrollIntoView({block:'center'})")
                self.picture(state + '-' + str(width) + '-lower')
        self.size(1920, 1080)

    def press(self, selector, expanded_of=''):
        self.browser.evaluate("document.querySelector(" + json.dumps(selector) + ")?.scrollIntoView({block:'center'})")
        self.click(selector)
        if expanded_of:
            self.wait("document.querySelector(" + json.dumps(expanded_of) + ")")

    def test_alignment(self):
        OUTPUT.mkdir(parents=True, exist_ok=True)
        key = self.procedure(); taken = {}
        self.refresh(); self.size(1920, 1080); self.open_sidebar()
        self.click('[data-action=mode][data-mode=work]')
        workflow = '#sidebar [data-action=workflow][data-workflow-id="%s"]' % key
        self.wait('document.querySelector(' + json.dumps(workflow) + ')'); self.click(workflow)
        self.wait("document.querySelector('#ees-work-panel .ew-run-tree [data-stage=s3]') && document.querySelector('[data-action=overview_start]')")
        # before a round: every stage folded, then every stage unfolded (rows without buttons)
        self.measure('before-folded', taken)
        for stage in ('s1', 's2', 's3'):
            self.press('[data-stage=%s] .ew-run-stage-toggle' % stage, '[data-stage=%s][data-open=true]' % stage)
        self.measure('before-unfolded', taken, '[data-stage=s3]')
        # a round under way, in a mixed state
        run = self.start(key)
        run = self.run_tool(run, 'b'); run = self.run_tool(run, 'c'); run = self.run_tool(run, 'f', failed=True)
        run = self.command('human_confirm', run_id=run['id'], job_id='d', item_id='k1', verdict='completed', expected_revision=run['revision'])['run']
        run = self.command('human_confirm', run_id=run['id'], job_id='e', item_id='job', verdict='completed', judgment_id='conditional',
            note='조건을 적어 둔 사유입니다.', expected_revision=run['revision'])['run']
        self.browser.evaluate('location.reload()')
        self.wait("document.querySelector('[data-action=mode][data-mode=work]')")
        self.size(1920, 1080); self.open_sidebar(); self.click('[data-action=mode][data-mode=work]')
        self.wait('document.querySelector(' + json.dumps(workflow) + ')'); self.click(workflow)
        self.wait("document.querySelector('#ees-work-panel .ew-run-stage[data-open=true] .ew-run-job')")
        self.measure('round-as-opened', taken)
        for stage in ('s2', 's3'):
            self.press('[data-stage=%s] .ew-run-stage-toggle' % stage, '[data-stage=%s][data-open=true]' % stage)
        self.wait("document.querySelector('[data-stage=s1]')?.dataset.open === 'true'")
        self.measure('round-unfolded', taken, '[data-stage=s3]')
        # the rows opened: values to type, a tool that ran, a tool that waits for a verdict, a decided job, a failed run
        for job in ('a', 'b', 'c', 'e', 'f'):
            self.press('[data-stage-job=%s] .ew-run-job-toggle' % job, '#stage-under-%s' % job)
        self.measure('rows-opened', taken, '[data-stage-job=e]')
        # their records shown below the line
        for job in ('b', 'e'):
            self.press('#stage-under-%s [data-action=stage_evidence]' % job, '#stage-under-%s #stage-evidence-%s' % (job, job))
        self.measure('records-shown', taken, '[data-stage-job=e]')
        for tab in ('log', 'rules'):
            self.press('#ees-work-panel [data-action=stage_tab][data-tab=%s]' % tab, '#ees-work-panel [data-action=stage_tab][data-tab=%s][aria-pressed=true]' % tab)
            self.measure('tab-' + tab, taken)
        (OUTPUT / 'measured.json').write_text(json.dumps(taken, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        print('measured', len(taken), 'screens ->', OUTPUT / 'measured.json')


if __name__ == '__main__':
    unittest.main(argv=[sys.argv[0], '-v'])
