"""Compares the real program with design mock 24 revision 4, element by element.

The built frontend and the workflow service are real (the browser test fixture); the session and the tool
transport are synthetic. The same procedures as the mock's samples (three stages of two jobs, the long one of
eight stages, and the one with every kind of job) are authored, published and worked through by pressing the
screen's own buttons. At each of the mock's screens SL1 to SL9 the middle screen (#ees-work-content) of the
program and of the mock is read with one function and the two are compared.

2026-12-06: revision 4 (two places on every row, one button in the heading row). The half second in which a
button that took the place of the one just pressed does nothing is let pass before the next press.

usage, from the repository root with the built program in dist/branding:
  EES_TEST_BRANDING_DIR=dist/branding EES_TEST_CHROME=/path/to/chrome \
      python evals/artifacts/stage-list-20261130/product_compare.py OUTPUT_DIR
"""
import asyncio
import base64
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT), str(ROOT / 'tests')]
from ees_work_integrated_fixture import IntegratedNativeCase  # noqa: E402

MOCK = ROOT / 'docs/mockups/ees-work/design-mock-24-stage-list.html'
OUTPUT = Path(sys.argv.pop(1)) if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else ROOT / 'dist/stage-list-compare'
SIZES = ((1920, 1080), (1366, 768))
H, T = 'human', 'tool'
SETUP = (
    ('u1', '사전 준비', (('u1a', '대상 설비 목록 확인', H, ''), ('u1b', '작업 일정 확인', H, ''))),
    ('u2', '네트워크 연결', (('u2a', '스위치 포트 조회', T, ''), ('u2b', '포트 배정 확인', H, ''), ('u2c', 'IP 배정 조회', T, ''))),
    ('u3', '계정·권한', (('u3a', '공용 계정 조회', T, ''), ('u3b', '권한 그룹 확인', H, ''))),
    ('u4', '설비 등록', (('u4a', '설비 정보 조회', T, ''), ('u4b', '설비 등록 확인', H, ''), ('u4c', '태그 목록 조회', T, ''), ('u4d', '태그 매핑 확인', H, ''), ('u4e', '알람 기준 조회', T, ''))),
    ('u5', '통신 점검', (('u5a', '통신 상태 조회', T, ''), ('u5b', '응답 시간 확인', H, ''), ('u5c', '끊김 이력 조회', T, ''))),
    ('u6', '데이터 수집 확인', (('u6a', '수집 주기 확인', H, ''), ('u6b', '수집 결과 조회', T, ''), ('u6c', '누락 확인', H, ''))),
    ('u7', '화면 확인', (('u7a', '모니터링 화면 확인', H, ''), ('u7b', '알람 발생 확인', H, ''))),
    ('u8', '인수인계', (('u8a', '운영 담당자 확인', H, ''), ('u8b', '점검 결과 정리', H, ''))),
)
# the round under way that the mock shows on the long procedure: job -> how it ended
SETUP_ROUND = (('u1a', 'ok'), ('u1b', 'ok'), ('u2a', 'done'), ('u2b', 'ok'), ('u2c', 'done'), ('u3a', 'done'), ('u3b', 'ok'),
    ('u4a', 'done'), ('u4b', 'ok'), ('u5a', 'failed'))
STAGES = (
    ('s1', '서버 IP 확인', (('a', '대상 서버 확인', H, '이번에 확인할 서버를 정합니다.'), ('b', '서버 IP 조회', T, '자산 목록에서 서버 IP를 가져옵니다.'))),
    ('s2', 'OA망 IP 확인', (('c', 'OA망 IP 조회', T, 'OA망 대역을 가져옵니다.'), ('d', 'OA망 대역 확인', H, '조회한 IP가 OA망 대역인지 봅니다.'))),
    ('s3', '서버 → OA망 ping 테스트', (('e', 'ping 실행', T, '서버에서 OA망으로 ping을 보냅니다.'), ('f', '응답 확인', H, '응답이 왔는지 봅니다.'))),
)
# The procedure with every kind of job (the mock's SL8 and SL9). who answers/what runs is the product's own data.
APPROVAL = [{'id': 'yes', 'label': '승인', 'status': 'completed'}, {'id': 'cond', 'label': '조건부 승인', 'status': 'completed'},
    {'id': 'no', 'label': '미승인', 'status': 'failed'}]
REFERENCE = {'tool_id': 'synthetic-read', 'function': 'read', 'revision': 1, 'content_hash': 'a' * 64, 'schema_hash': 'b' * 64}
MIX = (
    ('m1', '자료 준비', (
        ('ma', '대상 서버 입력', '확인할 서버를 적습니다.', {'mode': H, 'result_block': 'human_confirm', 'human_confirmation': True,
            'inputs': [{'id': 'server', 'name': '서버 이름', 'type': 'text', 'scope': 'run', 'required': True},
                       {'id': 'count', 'name': '대수', 'type': 'number', 'scope': 'run'}]}),
        ('mb', '서버 IP 조회', '자산 목록에서 서버 IP를 가져옵니다.', {'mode': T, 'result_block': 'values', 'human_confirmation': False, 'tool_reference': REFERENCE}),
        ('mc', '측정값 조회', '결과를 사람이 보고 판정합니다.', {'mode': T, 'result_block': 'values', 'human_confirmation': True, 'tool_reference': REFERENCE}))),
    ('m2', '현장 확인', (
        ('md', '현장 확인 목록', '항목을 하나씩 확인합니다.', {'mode': H, 'result_block': 'checklist', 'human_confirmation': True,
            'confirmation_items': [{'id': 'k1', 'name': '전원 확인'}, {'id': 'k2', 'name': '케이블 확인'}, {'id': 'k3', 'name': '라벨 확인'}]}),
        ('me', '최종 승인', '승인 여부를 정합니다.', {'mode': H, 'result_block': 'human_confirm', 'human_confirmation': True, 'judgments': APPROVAL}),
        ('mf', 'OA망 ping 실행', '서버에서 OA망으로 ping을 보냅니다.', {'mode': T, 'result_block': 'values', 'human_confirmation': False, 'tool_reference': REFERENCE}))),
    ('m3', '마무리', (
        ('mg', '대상 목록 조회', '조회한 목록을 확인해 확정합니다.', {'mode': T, 'result_block': 'list_confirm', 'human_confirmation': True, 'tool_reference': REFERENCE}),
        ('mh', '보고서 초안', 'AI가 쓴 초안을 작업 화면에서 검토합니다.', {'mode': 'ai', 'result_block': 'ai_review', 'human_confirmation': True, 'completion': {'kind': 'review'}}),
        ('mi', 'EES 변경 요청', '작업 화면에서 요청 내용을 확인해 보냅니다.', {'mode': H, 'result_block': 'list_confirm', 'human_confirmation': True}))),
)
# What is read of each element under the middle screen: where it is (from the screen's own corner), its size,
# its own text and the styles a person sees.
SNAP = r"""(()=>{
  const root=document.querySelector('#ees-work-content'),base=root.getBoundingClientRect(),out=[];
  const walk=el=>{
    const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return;
    const r=el.getBoundingClientRect();
    const own=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).filter(Boolean).join(' ');
    out.push({sig:el.tagName.toLowerCase()+'.'+[...el.classList].sort().join('.'),text:own,x:Math.round(r.left-base.left),y:Math.round(r.top-base.top+root.scrollTop),w:Math.round(r.width),h:Math.round(r.height),
      color:cs.color,bg:cs.backgroundColor,font:cs.fontWeight+' '+cs.fontSize+'/'+cs.lineHeight,border:cs.borderTopWidth==='0px'?'none':cs.borderTopWidth+' '+cs.borderTopColor,radius:cs.borderTopLeftRadius,opacity:cs.opacity,disabled:el.disabled===true});
    for(const child of el.children)walk(child);
  };
  walk(root);return {width:Math.round(base.width),height:Math.round(base.height),window:[innerWidth,innerHeight],elements:out};
})()"""
# Differences that come from the sample data, not from the screen: the time of a record, who gave an answer,
# the name of the system, and the width a text of another length takes.
DATA_TEXT = ('2026.', 'EES', 'EMS', '공용 계정', 'user', 'User', '계정')


class StageListCompare(IntegratedNativeCase):
    def procedure(self, name, purpose, with_jobs=True, stages=STAGES):
        created = self.command('create_workflow', name=name, system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['description'] = purpose; definition['execution_scope'] = 'factory'
        definition['nodes'][root]['children'] = [stage for stage, _, _ in stages]
        for stage, label, jobs in stages:
            definition['nodes'][stage] = {'id': stage, 'type': 't', 'name': label, 'parent': root,
                'children': [job for job, _, _, _ in jobs] if with_jobs else [], 'deps': []}
            for job, title, kind, line in (jobs if with_jobs else ()):
                node = {'id': job, 'type': 'j', 'name': title, 'parent': stage, 'children': [], 'deps': [], 'inputs': [], 'instructions': line}
                if isinstance(line, dict):
                    # a job of the procedure with every kind: (id, name, line, what the product stores of it)
                    node.update(instructions=kind, **deepcopy(line))
                else:
                    node.update(mode=kind, result_block='human_confirm' if kind == H else 'values', human_confirmation=kind == H)
                    if kind == T:
                        node['tool_reference'] = deepcopy(REFERENCE)
                definition['nodes'][job] = node
        saved = self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        if with_jobs:
            # the procedure without jobs is published as it is (the mock's SL6: a stage with no job)
            checked = self.command('validate_workflow', workflow_id=key, expected_revision=saved['revision'])
            self.assertEqual(checked['validation']['errors'], [], checked)
        self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        return key

    def pause(self):
        """The half second in which a button that took the place of the one just pressed does nothing."""
        self.browser.evaluate('new Promise(done=>setTimeout(()=>done(true),600))')

    def size(self, width, height):
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
        self.viewport_applied()
        self.browser.evaluate('new Promise(done=>setTimeout(()=>done(true),450))')

    def picture(self, label):
        self.browser.evaluate('document.fonts.ready.then(()=>true)')
        data = self.browser.call('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False})['data']
        (OUTPUT / (label + '.png')).write_bytes(base64.b64decode(data))

    def read_mock(self, product):
        """Every compared state of the mock, read after the program, with the middle screen as wide and as tall as
        the program's was. The mock's frame around the middle screen is a drawing of the product's and is not
        compared; the middle screen is compared at the size the real frame gives it."""
        taken = {}
        for width, height in SIZES:
            for state, screen, presses in self.states():
                wanted = product[(state, width)]
                # a new document each time: the mock reads the screen to show only when it loads. The window size is
                # set on the loaded document (a size set before the load is not kept across it).
                self.browser.navigate('about:blank')
                self.browser.navigate(MOCK.as_uri() + '#screen=' + screen)
                self.wait("document.querySelector('#ees-work-content .ew-run-tree')")
                self.size(width, height)
                first = self.browser.evaluate(SNAP)
                if (first['width'], first['height']) != (wanted['width'], wanted['height']):
                    self.size(width + wanted['width'] - first['width'], height + wanted['height'] - first['height'])
                self.browser.evaluate('document.fonts.ready.then(()=>true)')
                for job in presses:
                    self.click('[data-stage-job="' + job + '"] .ew-run-state')
                    self.wait('document.querySelector(\'[data-stage-job="' + job + '"]\').dataset.expanded === "true"')
                self.browser.call('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 0, 'y': 0})
                taken[(state, width)] = self.browser.evaluate(SNAP)
                taken[(state, width)]['first_window'] = first['window']; taken[(state, width)]['first_width'] = first['width']
                self.picture('mock-' + state + '-' + str(width))
        return taken

    @staticmethod
    def states():
        # (name, the mock's screen, the jobs whose rows are opened by a press)
        return (('SL1', 'SL1', ()), ('SL2', 'SL2', ()), ('SL4', 'SL4', ()), ('SL4-open', 'SL4', ('c',)),
                ('SL3', 'SL3', ()), ('SL3-open', 'SL3', ('c', 'd')), ('SL5', 'SL5', ()), ('SL6', 'SL6', ()), ('SL7', 'SL7', ()),
                ('SL8', 'SL8', ()), ('SL9', 'SL9', ()))

    def take(self, state, taken):
        for width, height in SIZES:
            self.size(width, height)
            self.wait("document.querySelector('#ees-work-panel')?.getAttribute('aria-busy') === 'false'")
            # The product's own line for a command that failed stays above the screen until the next command succeeds.
            # The mock did not draw it: it is noted, then taken out so that the rest is compared where the mock has it.
            self.browser.call('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': 0, 'y': 0})
            line = self.browser.evaluate("(()=>{const e=document.querySelector('#ees-work-content>.ew-error');if(!e)return '';const t=e.innerText;e.remove();return t;})()")
            if line:
                self.error_lines[state + '/' + str(width)] = line
            # A procedure with an AI job has the product's own line for choosing the model above the list (here: no model
            # in the synthetic environment). The mock says it did not draw it: noted and taken out in the same way.
            line = self.browser.evaluate("(()=>{const e=document.querySelector('#ees-work-content>.ew-stage-runtime');if(!e)return '';const t=e.innerText;e.remove();return t;})()")
            if line:
                self.model_lines[state + '/' + str(width)] = line
            # the mock is read from the top of its list: so is the program (the heading row stays in sight when scrolled)
            self.browser.evaluate("document.querySelector('#ees-work-content').scrollTop=0")
            # the pointer has left the control that was pressed: let the colour of its hover go before reading
            self.browser.evaluate('new Promise(done=>setTimeout(()=>done(true),300))')
            taken[(state, width)] = self.browser.evaluate(SNAP)
            self.picture('product-' + state + '-' + str(width))

    def status(self, job, word):
        self.wait('document.querySelector(\'[data-stage-job="' + job + '"] [data-decision-status]\')?.innerText.trim() === ' + json.dumps(word))

    def press_row(self, job, opened):
        self.click('[data-stage-job="' + job + '"] .ew-run-state')
        self.wait('document.querySelector(\'[data-stage-job="' + job + '"]\').dataset.expanded === "' + ('true' if opened else 'false') + '"')

    def test_compare(self):
        OUTPUT.mkdir(parents=True, exist_ok=True)
        self.command('save_factory', factory_id='f1', system_id='EMS', name='1공장')
        key = self.procedure('방화벽 확인', '서버에서 OA망으로 통신이 되는지 확인합니다.')
        empty = self.procedure('방화벽 확인(작업 전)', '서버에서 OA망으로 통신이 되는지 확인합니다.', with_jobs=False)
        self.refresh(); self.size(1920, 1080); self.open_sidebar()
        self.click('[data-action=mode][data-mode=work]')
        self.click('#ees-work-site-trigger'); self.click('[data-action=choose_factory][data-factory-id="f1"]')
        self.wait("document.querySelector('#ees-work-site-trigger')?.innerText.includes('1공장')")
        product = {}; self.error_lines = {}; self.model_lines = {}
        workflow = '#sidebar [data-action=workflow][data-workflow-id="%s"]'
        self.wait('document.querySelector(' + json.dumps(workflow % key) + ')'); self.click(workflow % key)
        self.wait("document.querySelector('#ees-work-panel .ew-run-tree [data-stage=s3]') && document.querySelector('[data-action=overview_start]')")
        self.take('SL1', product)
        self.size(1920, 1080); self.click('#ees-work-panel [data-action=overview_start]')
        self.wait("document.querySelector('[data-stage=s1]')?.dataset.open === 'true' && document.querySelector('[data-stage-job=a] .ew-vd-confirm-main')")
        self.take('SL2', product)
        self.size(1920, 1080)
        self.click('[data-stage-job=a] .ew-vd-confirm-main'); self.status('a', '적합')
        self.click('[data-stage-job=b] [data-action=stage_execute]'); self.status('b', '실행 완료')
        # the stage to go on with is folded: 이어서 하기 is the one button of the heading row; it folds the stage that is
        # done and unfolds the next
        go = '#ees-work-panel .ew-stage-summary [data-action=stage_next]'
        self.wait('document.querySelector(' + json.dumps(go) + ')?.innerText.trim() === "이어서 하기"')
        self.picture('product-go-on-1920')
        self.click(go)
        self.wait("document.querySelector('[data-stage=s2]')?.dataset.open === 'true' && document.querySelector('[data-stage=s1]')?.dataset.open === 'false'")
        self.assertFalse(self.browser.evaluate('!!document.querySelector(' + json.dumps(go) + ')'))
        self.pause()
        self.bridge.result = {'status': 'failed', 'completeness': 'complete', 'items': [], 'data': {'summary': '대상에서 응답이 없습니다'}}
        self.click('[data-stage-job=c] [data-action=stage_execute]'); self.status('c', '실행 실패')
        self.picture('product-SL4-with-the-error-line-1920')
        self.take('SL4', product)
        self.size(1920, 1080); self.press_row('c', True)
        self.take('SL4-open', product)
        self.size(1920, 1080); self.press_row('c', False)
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete', 'items': [], 'data': {'summary': '합성 조회 근거'}}
        self.pause()
        self.click('[data-stage-job=c] [data-action=stage_execute]'); self.status('c', '실행 완료')
        self.take('SL3', product)
        self.size(1920, 1080); self.press_row('c', True); self.press_row('d', True)
        self.take('SL3-open', product)
        self.size(1920, 1080); self.press_row('c', False); self.press_row('d', False)
        self.click('[data-stage-job=d] .ew-vd-confirm-main'); self.status('d', '적합')
        self.click(go)
        self.wait("document.querySelector('[data-stage=s3]')?.dataset.open === 'true' && document.querySelector('[data-stage=s2]')?.dataset.open === 'false'")
        self.pause()
        self.click('[data-stage-job=e] [data-action=stage_execute]'); self.status('e', '실행 완료')
        self.click('[data-stage-job=f] .ew-vd-confirm-main'); self.status('f', '적합')
        self.wait("document.querySelector('#ees-work-panel [data-action=finish_run]')")
        self.click('[data-stage=s3] .ew-run-stage-toggle')
        self.wait("document.querySelector('[data-stage=s3]')?.dataset.open === 'false'")
        self.take('SL5', product)
        # 끝내기: the first screen again with the round that just ended, every stage folded, and the focus on the screen
        # itself (시작 now stands where 끝내기 stood; the same key pressed again must start nothing).
        self.size(1920, 1080); self.click('#ees-work-panel [data-action=finish_run]')
        self.wait("document.querySelector('#ees-work-panel [data-action=overview_start]') && document.querySelector('#ees-work-panel .ew-last-run')")
        self.after_finish = self.browser.evaluate("({focus:document.activeElement?.id||document.activeElement?.tagName,folded:[...document.querySelectorAll('.ew-run-stage')].every(stage=>stage.dataset.open==='false'),rounds:1})")
        self.assertEqual(self.after_finish, {'focus': 'ees-work-content', 'folded': True, 'rounds': 1})
        self.picture('product-after-finish-1920')
        self.click(workflow % empty)
        self.wait("document.querySelector('#ees-work-panel [data-stage-jobs-required]')")
        self.take('SL6', product)
        # The long procedure with a round under way, brought to the mock's state through the service, then opened.
        setup = self.procedure('신규 라인 셋업 점검', '새 라인의 설비가 EES에 붙기까지를 차례로 점검합니다.', stages=SETUP)
        run = self.start(setup, factory_id='f1')
        for job, ended in SETUP_ROUND:
            if ended == 'ok':
                run = self.command('human_confirm', run_id=run['id'], job_id=job, expected_revision=run['revision'])['run']
                continue
            self.bridge.result = {'status': 'failed' if ended == 'failed' else 'succeeded', 'completeness': 'complete', 'items': [], 'data': {'summary': '합성 조회 근거'}}
            asyncio.run(self.server.workflow.operations.command(self.server.user, {'action': 'execute_job', 'run_id': run['id'], 'job_id': job,
                'expected_revision': run['revision'], 'request_id': str(uuid4())}))
            run = self.state(run_id=run['id'])['run']
        self.refresh(); self.size(1920, 1080)
        self.wait('document.querySelector(' + json.dumps(workflow % setup) + ')'); self.click(workflow % setup)
        self.wait("document.querySelector('[data-stage=u4]')?.dataset.open === 'true' && document.querySelector('[data-stage=u8]')")
        self.take('SL7', product)
        # The procedure with every kind of job, brought to the mock's round: values and an answer, a run that is done,
        # a run a person judges, one item ticked, a run that failed; the rest untouched.
        mix = self.procedure('배포 전 점검', '배포 전에 서버와 현장을 차례로 확인합니다.', stages=MIX)
        run = self.start(mix, factory_id='f1')
        run = self.command('save_inputs', run_id=run['id'], expected_revision=run['revision'], inputs={'server': 'ees-app-01', 'count': 2})['run']
        run = self.command('human_confirm', run_id=run['id'], job_id='ma', expected_revision=run['revision'])['run']
        for job, ended in (('mb', 'succeeded'), ('mc', 'succeeded'), ('mf', 'failed')):
            self.bridge.result = {'status': ended, 'completeness': 'complete', 'items': [], 'data': {'summary': '대상에서 응답이 없습니다' if ended == 'failed' else '합성 조회 근거'}}
            asyncio.run(self.server.workflow.operations.command(self.server.user, {'action': 'execute_job', 'run_id': run['id'], 'job_id': job,
                'expected_revision': run['revision'], 'request_id': str(uuid4())}))
            run = self.state(run_id=run['id'])['run']
        self.refresh(); self.size(1920, 1080)
        self.wait('document.querySelector(' + json.dumps(workflow % mix) + ')'); self.click(workflow % mix)
        self.wait("document.querySelector('[data-stage=m1]')?.dataset.open === 'true' && document.querySelector('[data-stage=m3]')")
        for stage in ('m2', 'm3'):
            self.click('[data-stage=' + stage + '] .ew-run-stage-toggle')
            self.wait("document.querySelector('[data-stage=" + stage + "]')?.dataset.open === 'true'")
        self.click('[data-stage-check][data-job-id=md][data-item-id=k1]')
        self.wait("document.querySelector('[data-stage-job=md] .ew-vd-checks li[data-done=true]') && document.querySelector('#ees-work-panel')?.getAttribute('aria-busy') === 'false'")
        self.take('SL8', product)
        self.size(1920, 1080)
        for stage in ('m2', 'm3'):
            self.click('[data-stage=' + stage + '] .ew-run-stage-toggle')
            self.wait("document.querySelector('[data-stage=" + stage + "]')?.dataset.open === 'false'")
        self.press_row('ma', True); self.press_row('mc', True)
        self.click('#stage-under-ma .ew-vd-evidence-toggle[data-action=stage_evidence]')
        self.wait("document.querySelector('#stage-under-ma #stage-evidence-ma')")
        self.take('SL9', product)
        mock = self.read_mock(product)
        report = [{'note': 'the line of a failed command above the screen (not in the mock), taken out before reading', 'where': self.error_lines,
            'model_line': {'note': 'the line for choosing the AI model above the list (not in the mock), taken out before reading', 'where': self.model_lines},
            'after_finish': self.after_finish}]
        for (state, width), drawn in mock.items():
            made = product[(state, width)]; a, b = drawn['elements'], made['elements']; rows = []
            if len(a) != len(b):
                rows.append({'kind': 'count', 'mock': len(a), 'product': len(b)})
            for index in range(min(len(a), len(b))):
                keys = [name for name in a[index] if a[index][name] != b[index][name]]
                if not keys:
                    continue
                data = any(word in a[index]['text'] + b[index]['text'] for word in DATA_TEXT)
                near = set(keys) <= {'x', 'w'} and all(abs(a[index][name] - b[index][name]) <= 1 for name in keys)
                rows.append({'kind': 'data' if data and set(keys) <= {'text', 'w', 'x'} else 'one pixel' if near else 'screen', 'at': index, 'element': a[index]['sig'],
                    'text': a[index]['text'][:30], 'differs': {name: [a[index][name], b[index][name]] for name in keys}})
            report.append({'state': state, 'window': width, 'mock_window': drawn['window'], 'mock_first': [drawn['first_window'], drawn['first_width']],
                'middle': {'mock': [drawn['width'], drawn['height']], 'product': [made['width'], made['height']]},
                'elements': {'mock': len(a), 'product': len(b)}, 'differences': rows})
        (OUTPUT / 'compare.json').write_text(json.dumps(report, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        for item in report[1:]:
            screen = [row for row in item['differences'] if row['kind'] not in ('data', 'one pixel')]
            print(item['state'], item['window'], 'mock window', item['mock_window'], 'first', item['mock_first'], 'middle', item['middle'], 'elements', item['elements'],
                  'differences', len(screen), 'from data', len([row for row in item['differences'] if row['kind'] == 'data']),
                  'one pixel', len([row for row in item['differences'] if row['kind'] == 'one pixel']))
            for row in screen[:8]:
                print('   ', json.dumps(row, ensure_ascii=False)[:420])


if __name__ == '__main__':
    unittest.main(argv=[sys.argv[0], '-v'])
