"""Reconstructed runtime contracts after workspace loss; rerun evidence is separate.

The built Native frontend and production workflow service are real. Session,
external read results, and model responses are synthetic fixtures.
"""
import asyncio
from copy import deepcopy
import importlib
import json
from pathlib import Path
import time
from uuid import uuid4

from ees_work_integrated_fixture import IntegratedNativeCase
from ees_frontend_native_baseline import reload_page


class SyntheticReviewModel:
    async def available(self, actor):
        return [{'id': 'synthetic-review', 'name': '합성 검토 모델'}]

    async def resolve(self, actor, model_id):
        if model_id != 'synthetic-review':
            raise AssertionError('The test never uses an in-house model')
        return {'id': model_id, 'name': '합성 검토 모델'}

    async def propose(self, actor, model_id, context, instruction):
        return {'ok': True, 'context': {key: context[key] for key in ('context_id', 'target_id', 'revision', 'kind')},
                'proposal': '합성 AI 원문: 아직 사람 확정과 송부가 없습니다.'}


class FigmaRuntimeNativeTests(IntegratedNativeCase):
    def phase3_workflow(self, fixture, tool_id, record, *, factory='phase3-factory'):
        self.command('save_factory', factory_id=factory, system_id='EMS', name='합성 공동 공장')
        self.command('save_access', principal_kind='user', principal_id='other-user',
                     system_id='EMS', factory_id='*', roles=['participant'])
        key = self.author(name=fixture['workflow']['name'], jobs=2)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        definition['execution_scope'] = 'factory'
        definition['nodes']['stage']['name'] = fixture['workflow']['stage']
        schema = deepcopy(record['check']['input_schema']['properties']['doc_types'])
        ui = fixture['draft']['input_ui']['doc_types']
        field = {'id': 'doc_types', 'name': ui['label'], 'question': ui['question'],
            'type': 'multi', 'scope': 'run', 'required': True, 'default': [],
            'authored_schema': schema, 'source': {'shared_tool_id': tool_id},
            'options': [{'value': value, 'label': label} for value, label in ui['option_labels'].items()]}
        job = definition['nodes']['job-0']
        job.update(name=fixture['workflow']['job'], mode='tool', shared_tool_id=tool_id,
            result_block='human_confirm', human_confirmation=True, inputs=[field],
            argument_bindings={'doc_types': {'input': 'doc_types'}},
            completion={'rule': fixture['workflow']['criteria']}, judgments=[
                {'id': 'approved', 'label': '승인', 'status': 'completed'},
                {'id': 'conditional', 'label': '조건부 승인', 'status': 'completed'},
                {'id': 'rejected', 'label': '미승인', 'status': 'failed'}])
        definition['nodes']['job-1']['deps'] = ['job-0']
        self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=definition)
        checked = self.command('validate_workflow', workflow_id=key, expected_revision=workflow['revision'] + 1)
        self.assertEqual(checked['validation']['errors'], [], checked)
        self.command('publish_workflow', workflow_id=key, expected_revision=workflow['revision'] + 1)
        return key

    def phase3_stage(self, key, run):
        # 2026-12-01 (design mock 24 revision 2): the card of a written tool is under its stage on the procedure screen.
        self.open_run(key, run, job='')
        self.unfold_stage('stage')
        self.wait("document.querySelector('[data-authored-stage][data-stage-job=job-0]')")

    def wait_for_work_layout(self, width):
        # A viewport resize can finish before the sidebar and dock spacer do.
        if width <= 480:
            self.wait("""document.querySelector('[data-ees-source-sidebar]')?.dataset.compact === 'true' &&
                document.querySelector('[data-ees-source-shell]')?.dataset.eesChatState === 'closed'""")
        self.wait("""!document.querySelector('[data-ees-source-shell]').getAnimations({subtree:true})
            .some(animation => animation.effect?.target?.matches('#sidebar,.ees-chat-space,[data-ees-work-surface]'))""")
        if width <= 480:
            bounds = self.browser.evaluate("""(() => {
                const rect = selector => document.querySelector(selector).getBoundingClientRect();
                const rail = rect('[data-ees-source-sidebar]'), panel = rect('#ees-work-panel');
                const center = rect('[data-ees-work-surface]');
                return {rail:rail.width, left:center.left, right:center.right, panel:panel.width};
            })()""")
            self.assertAlmostEqual(bounds['rail'], 56, delta=1, msg=bounds)
            self.assertAlmostEqual(bounds['left'], 56, delta=1, msg=bounds)
            self.assertAlmostEqual(bounds['right'], width, delta=1, msg=bounds)
            self.assertAlmostEqual(bounds['panel'], width - 56, delta=1, msg=bounds)

    def phase3_capture(self, label):
        observations = []
        for width, height in ((1920, 1080), (1366, 768), (360, 768)):
            self.browser.call('Emulation.setDeviceMetricsOverride', {
                'width': width, 'height': height, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === ' + str(width) + ' && innerHeight === ' + str(height))
            self.wait_for_work_layout(width)
            geometry = self.browser.evaluate("""(()=>{const e=document.querySelector('#ees-work-panel'),r=e.getBoundingClientRect(),row=e.querySelector('[data-authored-stage]');return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,overflow:e.scrollWidth-e.clientWidth,rowOverflow:row.scrollWidth-row.clientWidth,documents:row.querySelectorAll('.ew-authored-document').length,checkboxes:row.querySelectorAll('[data-list-include],[data-item-verdict],[data-action=confirm_list]').length};})()""")
            self.assertGreaterEqual(geometry['left'], -1, geometry)
            self.assertLessEqual(geometry['right'], width + 1, geometry)
            self.assertLessEqual(geometry['overflow'], 1, geometry)
            self.assertLessEqual(geometry['rowOverflow'], 1, geometry)
            self.assertEqual(geometry['checkboxes'], 0, geometry)
            observations.append({'width': width, 'height': height, **geometry})
            directory = self.screenshot(label + '-' + str(width))
            (directory / (label + '-geometry.json')).write_text(json.dumps(observations, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === 1920')

    def phase3_failure_code(self, body, *, user=None):
        try:
            result = asyncio.run(self.server.workflow.operations.command(user or self.server.user, body))
        except self.backend.WorkflowError as error:
            return error.code
        self.assertFalse(result['ok'], result)
        return result['error']['code']

    def test_tools_phase3_shared_start_execution_whole_job_judgment_and_history(self):
        fixture, tool_id, active = self.phase3_authored_tool()
        key = self.phase3_workflow(fixture, tool_id, active)
        # Native session fields are required even when the service actor only
        # needs id/role; keep this account's identity and participant grants.
        member = deepcopy(self.server.user)
        member.update(self.users['other-user'], email='other-user@example.invalid')
        self.users[member['id']] = member
        self.server.user = member
        for chat in self.server.chats.values():
            chat['user_id'] = member['id']
        self.navigate('/c/existing-chat')
        self.wait("document.querySelector('#ees-work-system-trigger')")
        self.open_sidebar(); self.refresh()
        self.click('#ees-work-site-trigger')
        self.click('[data-action=choose_factory][data-factory-id=phase3-factory]')
        self.open_procedure(key, fixture['workflow']['name'])
        # A published tool card stays visible under the initially open first stage.
        self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
        self.unfold_stage('stage')
        self.wait("document.querySelector('[data-authored-stage]')")
        self.phase3_capture('tools-phase3-o15a-before-execution')
        self.click('[data-action=stage_start][data-job-id=job-0]')
        self.wait("document.querySelector('#ees-work-dialog #ees-job-arguments')")
        self.assertIn('어떤 문서를 찾을까요?', self.text('#ees-work-dialog'))
        select = '#ees-work-dialog [data-work-input][name=doc_types]'
        self.click(select); self.key('Home', 36); self.key('ArrowDown', 40, 8)
        self.assertEqual(self.browser.evaluate("[...document.querySelector(" + json.dumps(select) + ").selectedOptions].map(e=>JSON.parse(e.value))"), fixture['inputs']['doc_types'])
        self.screenshot('tools-phase3-o15-job-inputs-1920')
        self.click('#ees-work-dialog [data-dialog-confirm]')
        self.wait("!document.querySelector('#ees-work-dialog') && window.__eesNativeWorkV1.captureReference()?.run_id")
        run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
        # 2026-11-19: 실행 on a row does what it says. With the start form answered the round starts with those
        # values and that job runs, once; it used to stop after starting the round and wait for a second press.
        self.wait("document.querySelector('[data-authored-result]')?.textContent.includes('EMS 인터페이스 설계서')")
        queried = self.state(run_id=run_id)['run']
        self.assertEqual(queried['inputs'], fixture['inputs'])
        self.assertEqual(len(queried['attempts']), 1)
        self.assertEqual(len(self.authored_native.execution_calls), 1)
        first = deepcopy(queried['attempts'][0])
        self.assertEqual(queried['jobs']['job-0']['status'], 'waiting_confirmation')
        self.assertEqual(queried['jobs']['job-0']['decisions'], [])
        self.assertEqual(first['snapshot']['shared_tool']['version'], 1)
        self.assertEqual(first['snapshot']['shared_tool']['source'], 'authored')
        self.assertEqual(first['result']['source'], 'authored')
        self.assertEqual([item['id'] for item in first['result']['items']], ['row-1', 'row-2', 'row-3'])
        self.assertEqual([item['row'] for item in first['result']['items']], fixture['result']['documents'])
        self.assertEqual(self.authored_native.execution_calls[0]['actor'], 'other-user')
        self.assertEqual(self.authored_native.execution_calls[0]['inputs'], fixture['inputs'])
        self.assertNotIn('fixture-phase3-other-personal-token', json.dumps(queried))
        self.phase3_capture('tools-phase3-o15b-human-judgment')
        self.click('[data-action=stage_verdict][data-job-id=job-0]')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-stage-verdict-menu b')].map(e=>e.textContent)"), ['승인', '조건부 승인', '미승인'])
        self.click('[data-action=stage_decide][data-judgment-id=approved]')
        self.wait("document.querySelector('[data-authored-stage] .ew-authored-approved')?.textContent.includes('승인')")
        confirmed = self.state(run_id=run_id)['run']
        self.assertEqual(confirmed['jobs']['job-0']['status'], 'completed')
        self.assertEqual(next(item for item in confirmed['attempts'] if item['id'] == first['id']), first)
        decision = deepcopy(confirmed['jobs']['job-0']['decisions'][0])
        self.phase3_capture('tools-phase3-o15c-approved-evidence')
        # A new explicit execution keeps the earlier attempt and its judgment.
        replayed = self.phase3_command('execute_job', confirmed['revision'], run_id=run_id, job_id='job-0')
        self.assertNotEqual(replayed['attempt']['id'], first['id'])
        saved = self.state(run_id=run_id)['run']
        self.assertEqual(next(item for item in saved['attempts'] if item['id'] == first['id']), first)
        self.assertIn(decision, saved['jobs']['job-0']['decisions'])
        self.assertEqual(len(self.authored_native.execution_calls), 2)
        self.refresh()
        self.wait("document.querySelector('[data-stage-attempt][data-job-id=job-0]')")
        self.choose('[data-stage-attempt][data-job-id=job-0]', first['id'])
        self.wait("document.querySelector('[data-authored-stage]')?.textContent.includes('이전 실행')")
        self.assertIn('EMS 셋업 설계서', self.text('[data-authored-stage]'))
        self.screenshot('tools-phase3-old-attempt-keeps-evidence-1920')
        self.assertEqual(self.server.completions, [])

    def test_tools_phase3_pin_upgrade_disable_and_completed_evidence_preserved(self):
        fixture, tool_id, active = self.phase3_authored_tool()
        key = self.phase3_workflow(fixture, tool_id, active)
        run = self.start(key, factory_id='phase3-factory', inputs=fixture['inputs'])
        first = self.phase3_command('execute_job', run['revision'], run_id=run['id'], job_id='job-0')['attempt']
        current = self.state(run_id=run['id'])['run']
        first = deepcopy(next(item for item in current['attempts'] if item['id'] == first['id']))
        changed = deepcopy(fixture['draft'])
        changed['input_ui']['doc_types']['question'] += ' (새 사용본)'
        self.phase3_command('tool_draft_save', active['revision'], tool_id=tool_id, draft=changed)
        self.assertEqual(self.phase3_command('tool_draft_get', tool_id=tool_id)['tool_draft']['active_version'], 1)
        self.assertEqual(self.state(run_id=run['id'])['run']['shared_tools'][0]['version'], 1)
        second = self.phase3_activate(fixture, tool_id)
        self.assertEqual(second['active_version'], 2)
        body = {'action': 'execute_job', 'request_id': str(uuid4()), 'expected_revision': current['revision'],
                'run_id': run['id'], 'job_id': 'job-0'}
        self.assertEqual(self.phase3_failure_code(body), 'shared_tool_version_changed')
        self.assertEqual(len(self.authored_native.execution_calls), 1)
        self.phase3_stage(key, current)
        # The detailed job retains the existing explicit pin-acceptance control.
        self.click('[data-action=job][data-job-id=job-0]')
        self.wait("document.querySelector('[data-action=shared_accept_version]')")
        self.assertIn('v2', self.text('[data-action=shared_accept_version]'))
        self.screenshot('tools-phase3-old-pin-needs-acceptance-1920')
        self.click('[data-action=shared_accept_version]'); self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-shared-runtime')?.textContent.includes('회차 v2')")
        accepted = self.state(run_id=run['id'])['run']
        self.assertEqual(accepted['shared_tools'][0]['version'], 2)
        self.assertEqual(next(item for item in accepted['attempts'] if item['id'] == first['id']), first)
        newer = self.phase3_command('execute_job', accepted['revision'], run_id=run['id'], job_id='job-0')['attempt']
        self.assertEqual(newer['snapshot']['shared_tool']['version'], 2)
        self.command('save_factory', factory_id='phase3-new-version', system_id='EMS', name='새 사용본 공장')
        new_run = self.start(key, factory_id='phase3-new-version', inputs=fixture['inputs'])
        self.assertEqual(new_run['shared_tools'][0]['version'], 2)
        prior = deepcopy(self.state(run_id=run['id'])['run']['attempts'])
        disabled = self.phase3_command('tool_draft_use_disable', tool_id=tool_id,
            expected_use_revision=second['use']['revision'])['use']
        self.assertEqual(disabled['state'], 'disabled')
        now = self.state(run_id=run['id'])['run']
        self.assertEqual(now['attempts'], prior)
        blocked = {**body, 'request_id': str(uuid4()), 'expected_revision': now['revision']}
        self.assertEqual(self.phase3_failure_code(blocked), 'shared_tool_disabled')
        self.assertEqual(len(self.authored_native.execution_calls), 2)
        self.assertEqual(self.state(run_id=run['id'])['run']['attempts'], prior)
        self.refresh(); self.screenshot('tools-phase3-disabled-next-call-preserves-history-1920')

    def test_tools_phase3_duplicate_and_unknown_do_not_redispatch(self):
        fixture, tool_id, active = self.phase3_authored_tool()
        key = self.phase3_workflow(fixture, tool_id, active)
        run = self.start(key, factory_id='phase3-factory', inputs=fixture['inputs'])
        self.phase3_stage(key, run)
        self.authored_native.result = {'status': 'unknown', 'raw_result': None, 'duration_ms': 25,
                                      'error_code': 'tool_trial_timeout'}
        self.authored_native.hold.clear(); self.authored_native.started.clear()
        self.click('[data-action=stage_execute][data-job-id=job-0]')
        self.assertTrue(self.authored_native.started.wait(3))
        request = deepcopy(next(body for body in reversed(self.server.workspace_commands) if body['action'] == 'execute_job'))
        replay = asyncio.run(self.server.workflow.operations.command(self.server.user, request))
        self.assertTrue(replay['ok'], replay)
        self.assertEqual(len(self.authored_native.execution_calls), 1)
        self.authored_native.hold.set()
        self.wait("document.querySelector('[data-authored-stage]')?.textContent.includes('확인') && !document.querySelector('#ees-work-panel[aria-busy=true]')")
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            saved = self.state(run_id=run['id'])['run']
            if saved['attempts'] and saved['attempts'][0]['status'] != 'running':
                break
            time.sleep(.025)
        self.assertEqual(saved['attempts'][0]['status'], 'unknown')
        self.assertEqual(saved['inputs'], fixture['inputs'])
        after = asyncio.run(self.server.workflow.operations.command(self.server.user, request))
        self.assertEqual(after['attempt']['id'], saved['attempts'][0]['id'])
        self.assertEqual(len(self.authored_native.execution_calls), 1)
        self.refresh()
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-authored-stage] [data-action=stage_verdict]')"))
        self.screenshot('tools-phase3-unknown-single-dispatch-1920')
        self.assertEqual(self.server.completions, [])

    def test_tools_phase3_empty_partial_and_revocation_keep_real_result_boundaries(self):
        fixture, tool_id, active = self.phase3_authored_tool()
        key = self.phase3_workflow(fixture, tool_id, active)
        for label, raw, completeness in (
                ('empty', {'documents': []}, 'empty'),
                ('partial', {**fixture['result'], 'has_more': True}, 'partial')):
            with self.subTest(result=label):
                factory = 'phase3-' + label
                self.command('save_factory', factory_id=factory, system_id='EMS', name=label)
                run = self.start(key, factory_id=factory, inputs=fixture['inputs'])
                self.authored_native.result = {'status': 'succeeded', 'raw_result': raw, 'duration_ms': 25}
                result = self.phase3_command('execute_job', run['revision'], run_id=run['id'], job_id='job-0')
                current = self.state(run_id=run['id'])['run']
                original = deepcopy(next(item for item in current['attempts'] if item['id'] == result['attempt']['id']))
                self.assertEqual(original['result']['completeness'], completeness)
                self.phase3_stage(key, current)
                self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-authored-stage] [data-action=confirm_list]')"))
                self.click('[data-action=stage_verdict][data-job-id=job-0]')
                self.click('[data-action=stage_decide][data-judgment-id=conditional]')
                self.wait("document.querySelector('[data-authored-stage] .ew-authored-approved')?.textContent.includes('조건부 승인')")
                confirmed = self.state(run_id=run['id'])['run']
                self.assertEqual(next(item for item in confirmed['attempts'] if item['id'] == original['id']), original)
                if label == 'partial':
                    self.assertEqual(confirmed['jobs']['job-0']['status'], 'partial')
                    self.assertTrue(confirmed['jobs']['job-0']['partial_confirmed'])
                else:
                    self.assertEqual(confirmed['jobs']['job-0']['status'], 'completed')
                self.screenshot('tools-phase3-' + label + '-whole-job-confirmed-1920')
        # Current Native ACL is checked before dispatch and after asynchronous work.
        run = self.start(key, factory_id='phase3-factory', inputs=fixture['inputs'])
        self.authored_native.denied_users.add(self.server.user['id'])
        body = {'action': 'execute_job', 'request_id': str(uuid4()), 'expected_revision': run['revision'],
                'run_id': run['id'], 'job_id': 'job-0'}
        calls = len(self.authored_native.execution_calls)
        self.phase3_failure_code(body)
        self.assertEqual(len(self.authored_native.execution_calls), calls)
        self.authored_native.denied_users.clear()
        self.authored_native.result = {'status': 'succeeded', 'raw_result': fixture['result'], 'duration_ms': 25}
        self.phase3_stage(key, run)
        self.authored_native.hold.clear(); self.authored_native.started.clear()
        self.click('[data-action=stage_execute][data-job-id=job-0]')
        self.assertTrue(self.authored_native.started.wait(3))
        self.authored_native.denied_users.add(self.server.user['id'])
        self.authored_native.hold.set()
        deadline = time.monotonic() + 3
        while time.monotonic() < deadline:
            with self.server.workflow._db() as db:
                row = db.execute('SELECT status FROM work_attempts WHERE run_id=? ORDER BY number DESC LIMIT 1', (run['id'],)).fetchone()
            if row and row['status'] != 'running':
                break
            time.sleep(.025)
        self.assertEqual(row['status'], 'unknown')
        self.refresh()
        self.wait("!document.querySelector('#ees-work-panel[aria-busy=true]')")
        self.assertNotIn('EMS 셋업 설계서', self.text('[data-authored-stage]'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-authored-stage] [data-action=stage_verdict]')"))
        self.screenshot('tools-phase3-revoked-late-result-hidden-1920')

    def open_procedure(self, key, name=None):
        """Open a published procedure from the left list: one screen with its stages (design mock 24 revision 2)."""
        control = '[data-action=workflow][data-workflow-id="' + key + '"]'
        self.wait('document.querySelector(' + json.dumps(control) + ')')
        self.click(control)
        self.wait("document.querySelector('#ees-work-panel.ew-vd #ees-work-content.ew-procedure-run .ew-vd-head h2')" +
            ("?.textContent === " + json.dumps(name) if name else ''))
        return control

    def back_to_procedure(self):
        """From a job's own screen back to the procedure screen; the folds are as they were left."""
        self.click('[data-action=overview]')
        self.wait("document.querySelector('#ees-work-content.ew-procedure-run .ew-run-stage')")

    def reveal_active_run(self, run):
        control = '#current-runs [data-action=open_run][data-run-id="' + run['id'] + '"]'
        self.assertFalse(self.browser.evaluate("!!window.__eesNativeWorkV1.captureReference()?.run_id"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#current-runs')"))
        self.click('[data-action=active_runs]')
        self.wait('document.querySelector(' + json.dumps(control) + ')')
        self.assertFalse(self.browser.evaluate("!!window.__eesNativeWorkV1.captureReference()?.run_id"))
        self.assertIn('게시 v' + str(run['version']), self.text(control))
        self.assertIn(f"작업 {run['progress']['completed']}/{run['progress']['total']} 완료", self.text(control))
        return control

    def open_run_details(self):
        """The run's details behind ⋯ appear only after opening a round."""
        self.wait("document.querySelector('#ees-work-content.ew-procedure-run .ew-vd-head [data-action=stage_details]')?.disabled === false")
        self.click('.ew-vd-head [data-action=stage_details]')
        self.wait("document.querySelector('.ew-phase-overview')")

    def operations_stage(self, *, start=True):
        """Approved layout data authored only in this test's temporary database."""
        async def assets(actor):
            return {'available': True, 'tools': [], 'skills': [{'id': 'synthetic-document-guide'}],
                'skill_bodies': {'synthetic-document-guide': '합성 지침: 반환된 문서 목록과 접근 결과를 기록합니다.'},
                'skill_versions': {'synthetic-document-guide': 1}}
        self.server.workflow._assets = assets
        created = self.command('create_workflow', name='배포 산출물 점검', system_id='EMS')
        key, definition = created['workflow_id'], created['workflow']['draft']
        root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['stage']
        # One value used by nine jobs is asked of the whole procedure, once, when the round starts. A value that
        # only a job names is asked under that job's row (2026-11-19).
        definition['nodes'][root]['inputs'] = [{'id': 'query', 'name': '조회 조건', 'type': 'text', 'scope': 'run'}]
        names = ['로그인 화면 문구 수정', '알람 기준값 조정', '보고서 출력 양식 변경', '대시보드 필터 추가',
            '설비 목록 정렬 수정', '데이터 보관 기간 변경', '배치 주기 조정', '메일 발송 대상 추가',
            '화면 응답 속도 개선', '권한 그룹 정리', '이력 조회 기간 확대', '오류 메시지 정리']
        definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '1차 점검', 'parent': root,
            'children': ['job-' + str(index) for index in range(len(names))], 'deps': []}
        judgments = [{'id': 'approved', 'label': '승인', 'status': 'completed'},
            {'id': 'conditional', 'label': '조건부 승인', 'status': 'completed'},
            {'id': 'rejected', 'label': '미승인', 'status': 'failed'}]
        for index, name in enumerate(names):
            human = index in (2, 6, 9)
            job_id = 'job-' + str(index)
            node = {'id': job_id, 'type': 'j', 'name': name, 'parent': 'stage', 'children': [], 'deps': [],
                'mode': 'human' if human else 'tool', 'result_block': 'human_confirm' if human else 'values',
                'human_confirmation': human, 'inputs': [], 'instructions': '반환된 자료를 확인한 실행 기록입니다.'}
            if human:
                # The conditional meaning is explicit in this synthetic definition,
                # never a new product-wide approval/completion policy.
                node['judgments'] = deepcopy(judgments)
            else:
                node.update(inputs=[{'id': 'query', 'name': '조회 조건', 'type': 'text', 'scope': 'run'}],
                    argument_bindings={'query': {'input': 'query'}}, skills=['synthetic-document-guide'],
                    tool_reference={'tool_id': 'synthetic-read', 'function': 'read', 'revision': 1,
                        'content_hash': 'a' * 64, 'schema_hash': 'b' * 64})
            definition['nodes'][job_id] = node
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        checked = self.command('validate_workflow', workflow_id=key, expected_revision=2)
        self.assertEqual(checked['validation']['errors'], [], checked)
        self.command('publish_workflow', workflow_id=key, expected_revision=2)
        if not start:
            return key, None
        run = self.start(key, inputs={'query': '이번 배포 문서'})
        for index in (0, 1, 3, 4, 5, 7, 8):
            self.bridge.result = {'status': 'failed' if index == 3 else 'succeeded', 'completeness': 'complete',
                'items': [{'id': 'internal-one', 'name': '작업 결과 내부 문서 1'},
                    {'id': 'internal-two', 'name': '작업 결과 내부 문서 2'}],
                'data': {'summary': '합성 원본 실행 ' + str(index)}}
            result = asyncio.run(self.server.workflow.operations.command(self.server.user, {
                'action': 'execute_job', 'run_id': run['id'], 'job_id': 'job-' + str(index),
                'expected_revision': run['revision'], 'request_id': str(uuid4())}))
            self.assertEqual(result['ok'], index != 3, result)
            self.assertEqual(result['attempt']['status'], 'failed' if index == 3 else 'succeeded')
            run = self.state(run_id=run['id'])['run']
        return key, run

    def stage_capture(self, label):
        """Mock 40 keeps the procedure control and visible row actions aligned at the right.

        An empty action no longer reserves a captioned column. Collapsed rows stay compact on desktop.
        """
        self.wait_for_work_layout(self.browser.evaluate('innerWidth'))
        self.wait("!document.querySelector('[data-ees-motion=opening],[data-ees-motion=closing]')")
        observed = self.browser.evaluate("""(() => {
            const panel=document.querySelector('#ees-work-panel'), rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
            const styled=e=>{const s=getComputedStyle(e);return {...rect(e),fontSize:s.fontSize,lineHeight:s.lineHeight,background:s.backgroundColor,border:s.borderWidth};};
            const shown=e=>e.getClientRects().length>0;
            const button=panel.querySelector('.ew-stage-summary .ew-stage-run-button');
            const page=panel.querySelector('#ees-work-content.ew-procedure-run'), style=getComputedStyle(page);
            const jobActions=[...panel.querySelectorAll('.ew-run-job-row')].map(row=>{
                const buttons=[...row.querySelectorAll('.ew-run-act button')].filter(shown);
                return {row:rect(row),buttons:buttons.map(rect)};
            });
            return {viewport:{width:innerWidth,height:innerHeight},panel:rect(panel),overflow:panel.scrollWidth-panel.clientWidth,
                page:{width:page.offsetWidth,left:parseFloat(style.paddingLeft),right:parseFloat(style.paddingRight)},
                button:button?rect(button):null,jobActions,
                columns:panel.querySelectorAll('.ew-run-columns').length,
                header:styled(document.querySelector('[data-ees-work-toolbar]')),title:styled(panel.querySelector('.ew-procedure-run .ew-vd-head h2')),
                tree:panel.querySelector('#ees-run-tree')?{...rect(panel.querySelector('#ees-run-tree')),inner:panel.querySelector('#ees-run-tree').clientWidth}:null,
                stages:[...panel.querySelectorAll('.ew-run-tree .ew-run-stage')].map(e=>({stage:e.dataset.stage,open:e.dataset.open,...rect(e.querySelector('.ew-run-stage-row'))})),
                rows:[...panel.querySelectorAll('.ew-run-tree .ew-run-job')].map(e=>{const job=e.matches('[data-stage-job]')?e:e.querySelector('[data-stage-job]');return {job:job.dataset.stageJob,expanded:job.dataset.expanded || '',...rect(e)};}),
                menu:panel.querySelector('#ees-stage-verdict-menu')?styled(panel.querySelector('#ees-stage-verdict-menu')):null,
                menuItems:panel.querySelectorAll('#ees-stage-verdict-menu [role=menuitemradio]').length,
                acts:[...panel.querySelectorAll('.ew-run-tree .ew-run-act')].filter(e=>shown(e)&&e.querySelector('button')).map(e=>({buttons:[...e.querySelectorAll('button')].filter(shown).map(b=>b.innerText.trim()),...rect(e)})),
                controls:[...panel.querySelectorAll('.ew-stage-run-button,.ew-vd-confirm-main,.ew-vd-confirm-more,.ew-vd-pick,.ew-vd-run,.ew-vd-evidence-toggle')].filter(shown).map(e=>({text:e.innerText,...styled(e)}))};
        })()""")
        self.assertLessEqual(observed['overflow'], 1, observed)
        # Mock 45 sizes the procedure and its log against the remaining pane, including the scrollbar gutter.
        page = observed['page']
        inset = 16 if observed['viewport']['width'] <= 700 else max(32, (page['width'] - 1280) / 2)
        for edge in ('left', 'right'):
            self.assertAlmostEqual(page[edge], inset, delta=1, msg=observed)
        self.assertAlmostEqual(observed['header']['height'], 48, delta=1, msg=observed)
        self.assertEqual(observed['title']['fontSize'], '24px', observed)
        # The title step is 24px/32px since design mock 22 revision 1 (2026-11-26).
        self.assertEqual(observed['title']['lineHeight'], '32px', observed)
        if observed['button']:
            button, tree = observed['button'], observed['tree']
            self.assertAlmostEqual(button['x'] + button['width'], tree['x'] + tree['width'], delta=1)
        self.assertEqual(observed['columns'], 0, observed)
        for job in observed['jobActions']:
            row = job['row']
            self.assertGreaterEqual(row['height'], 43 - .5, job)
            for button in job['buttons']:
                self.assertGreater(button['width'], 0, job)
                self.assertGreaterEqual(button['x'], row['x'] - 1, job)
                self.assertLessEqual(button['x'] + button['width'], row['x'] + row['width'] + 1, job)
            if job['buttons'] and observed['viewport']['width'] >= 1366:
                end = max(b['x'] + b['width'] for b in job['buttons'])
                # Right padding, disclosure icon and the two grid gaps leave 52px.
                self.assertAlmostEqual(end, row['x'] + row['width'] - 52, delta=2, msg=job)
        # Stage and job rows fill the tree and stay within the panel.
        left, right = observed['panel']['x'], observed['panel']['x'] + observed['panel']['width']
        for row in observed['stages'] + observed['rows']:
            self.assertGreaterEqual(row['x'], left - 1, (row, observed['panel']))
            self.assertLessEqual(row['x'] + row['width'], right + 1, (row, observed['panel']))
            self.assertAlmostEqual(row['x'], observed['tree']['x'], delta=1, msg=row)
            self.assertAlmostEqual(row['width'], observed['tree']['inner'], delta=1, msg=row)
        for stage in observed['stages']:
            self.assertGreaterEqual(stage['height'], 43 - .5, stage)
        # Each of the two places of a row (what the tool does, what the person does) holds one button (a person's
        # usual answer is one button in two parts).
        for act in observed['acts']:
            self.assertIn(len(act['buttons']), (1, 2), act)
            self.assertGreaterEqual(act['x'], left - 1, (act, observed['panel']))
            self.assertLessEqual(act['x'] + act['width'], right + 1, (act, observed['panel']))
        if observed['menu']:
            self.assertAlmostEqual(observed['menu']['width'], 180, delta=1, msg=observed)
            # 32px rows with a 2px gap inside 4px padding and a 1px border: 110px for three words.
            # An undecided human check lists only the words other than its one-click answer.
            self.assertAlmostEqual(observed['menu']['height'], 34 * observed['menuItems'] + 8, delta=1, msg=observed)
            self.assertGreaterEqual(observed['menu']['x'], observed['panel']['x'] + 7, observed)
            self.assertLessEqual(observed['menu']['x'] + observed['menu']['width'], observed['panel']['x'] + observed['panel']['width'] - 7, observed)
        directory = self.screenshot(label)
        (directory / (label + '.json')).write_text(json.dumps(observed, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_operations_stage_actual_jobs_header_and_judgment_menu_at_two_widths(self):
        key, run = self.operations_stage()
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.open_run(key, run, job='')
        # 2026-12-01 (design mock 24 revision 2): the head is the procedure's (its name was the breadcrumb before) and
        # the stage is a row of the list under it, with its jobs under that row.
        stage = '.ew-run-stage[data-stage=stage]'
        self.wait("document.querySelector('#ees-work-panel.ew-vd h2')?.textContent === '배포 산출물 점검'")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel :is(.ew-center-breadcrumb,[data-action=stage_back],[data-action=stage_approved])')"))
        self.assertIn('전체 공장 · EMS', self.text('.ew-center-scope'))
        self.assertEqual(self.text('.ew-stage-heading h2'), '배포 산출물 점검')
        self.assertEqual(self.text(stage + ' .ew-run-stage-toggle strong'), '1차 점검')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-tabs [data-action=stage_tab]')].map(e=>e.textContent.trim())"), ['업무 내용','실행 기록'])
        # The round is under way: its stage shows its jobs, and says first what needs seeing to (the failed run).
        self.assertEqual([self.read(stage, 'dataset.open'), self.read(stage, 'dataset.stageState'), self.text(stage + ' [data-stage-status]')],
            ['true', 'attention', '실행 실패 1'])
        self.assertEqual(self.text('.ew-stage-summary h3'), '단계 1개')
        self.assertEqual(self.text('.ew-stage-summary .ew-stage-completed'), '작업 6 / 12 완료')
        self.assertEqual(self.text('.ew-stage-summary [data-action=stage_next]'), '진행 위치로')
        self.assertEqual(self.text('.ew-stage-summary [data-action=stage_fold_all]'), '모두 접기')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-job=internal-one],[data-stage-job=internal-two]')"))
        order=run['definition']['nodes']['stage']['children']
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('" + stage + " .ew-run-job[data-stage-job]')].map(e=>e.dataset.stageJob)"),
                         [job for job in order if job in run['jobs']])
        self.assertEqual(self.text('[data-stage-job=job-3] [data-decision-status]'), '실행 실패')
        self.assertEqual(self.text('[data-stage-job=job-0] [data-decision-status]'), '실행 완료')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-job=job-0] [data-action=stage_verdict]')"))
        # Only populated tool and person slots take space on desktop. A job that ran keeps 다시 실행,
        # quietly (True) unless it failed. A person's usual answer has the other answers behind its arrow. 실행 for a job
        # that has not run. The stage has 모두 실행 for its two jobs that have not run.
        acts = self.browser.evaluate("Object.fromEntries([...document.querySelectorAll('" + stage + " .ew-run-job[data-stage-job]')].map(e=>[e.dataset.stageJob,['run','person'].map(slot=>[...e.querySelectorAll('.ew-run-job-row .ew-run-act[data-slot='+slot+'] button')].map(b=>[b.dataset.action || '',b.innerText.trim(),b.hasAttribute('data-quiet')]))]))")
        self.assertEqual(acts, {**{'job-' + str(index): [[['stage_execute', '다시 실행', True]], []] for index in (0, 1, 4, 5, 7, 8)},
            'job-3': [[['stage_execute', '다시 실행', False]], []],
            **{'job-' + str(index): [[], [['stage_decide', '승인', False], ['stage_verdict', '', False]]] for index in (2, 6, 9)},
            **{'job-' + str(index): [[['stage_execute', '실행', False]], []] for index in (10, 11)}})
        self.assertEqual(self.browser.evaluate("['run','person'].map(slot=>[...document.querySelectorAll('" + stage + " .ew-run-stage-row .ew-run-act[data-slot='+slot+'] button')].map(b=>[b.dataset.action,b.dataset.nodeId,b.innerText.trim()]))"),
            [[['execute_scope', 'stage', '모두 실행']], []])
        # Shared frame and fill for pending actions. Tool actions also use heavier type until settled.
        # A person's answer is in two parts with a single frame around them.
        looks = self.browser.evaluate("""(() => {
            const look=(selector,words=selector)=>{const s=getComputedStyle(document.querySelector(selector)),w=getComputedStyle(document.querySelector(words));return [s.borderTopWidth,s.borderTopLeftRadius,s.height,w.fontWeight,s.backgroundColor,s.borderTopColor];};
            return {todo:look('[data-stage-job=job-10] .ew-run-act[data-slot=run]>.ew-vd-run'),retry:look('[data-stage-job=job-3] .ew-run-act[data-slot=run]>.ew-vd-run'),quiet:look('[data-stage-job=job-0] .ew-run-act[data-slot=run]>.ew-vd-run'),
                answer:look('[data-stage-job=job-2] .ew-run-act[data-slot=person]>.ew-vd-confirm','[data-stage-job=job-2] .ew-run-act[data-slot=person] .ew-vd-confirm-main'),all:look('""" + stage + """ .ew-run-stage-row .ew-run-act[data-slot=run]>.ew-vd-run'),
                places:[...document.querySelectorAll('.ew-run-job-row .ew-run-act:not(:empty)')].map(e=>Math.round(e.getBoundingClientRect().right))};
        })()""")
        self.assertEqual({tuple(look[:3]) for name, look in looks.items() if name != 'places'}, {('1px', '6px', '34px')}, looks)
        self.assertEqual([looks[name][3] for name in ('todo', 'retry', 'all', 'quiet', 'answer')],
                         ['600', '600', '600', '500', '500'], looks)
        self.assertEqual(looks['todo'][4:], looks['retry'][4:], looks); self.assertEqual(looks['todo'][4:], looks['answer'][4:], looks); self.assertEqual(looks['todo'][4:], looks['all'][4:], looks)
        self.assertNotEqual(looks['quiet'][4], looks['todo'][4], looks)
        self.assertEqual(len(looks['places']), 12, looks)
        self.assertLessEqual(max(looks['places']) - min(looks['places']), 1, looks)
        self.stage_capture('operations-stage-default-1920')
        # The fold of finished rows is gone; a stage folds as a whole and comes back as it was.
        self.click(stage + ' .ew-run-stage-toggle')
        self.wait("document.querySelector(" + json.dumps(stage) + ")?.dataset.open === 'false'")
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-stage-job]').length"), 0)
        self.assertEqual(self.text(stage + ' [data-stage-status]'), '실행 실패 1')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('" + stage + " .ew-run-act button')"))
        self.stage_capture('operations-stage-folded-1920')
        self.click(stage + ' .ew-run-stage-toggle')
        self.wait("document.querySelector(" + json.dumps(stage) + ")?.dataset.open === 'true'")
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-stage-job]')].map(e=>e.dataset.stageJob).sort()"), sorted(run['jobs']))
        for width in (1920, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === ' + str(width))
            self.click('[data-action=stage_verdict][data-job-id=job-2]')
            self.wait("document.querySelector('#ees-stage-verdict-menu [role=menuitemradio]')")
            # 승인 is the one-click answer on the row; the arrow lists the other answers.
            self.assertEqual(self.read('[data-action=stage_decide][data-job-id=job-2]', 'textContent'), '승인')
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-stage-verdict-menu b')].map(e=>e.textContent)"), ['조건부 승인', '미승인'])
            self.stage_capture('operations-stage-menu-' + str(width))
            self.key('Escape', 27)
            self.wait("!document.querySelector('#ees-stage-verdict-menu')")
            self.assertEqual(self.browser.evaluate('document.activeElement.dataset.action'), 'stage_verdict')
        self.click('[data-action=stage_decide][data-job-id=job-2][data-judgment-id=approved]')
        # An answered job says its answer where it says how it stands, and where 승인 was it now has 판정 바꾸기,
        # quietly (2026-12-06, design mock 24 revision 4; under the row in revision 2).
        change = '[data-stage-job=job-2] .ew-run-job-row .ew-run-act[data-slot=person] [data-action=stage_verdict][data-job-id=job-2]'
        self.wait("document.querySelector('[data-stage-job=job-2] [data-decision-status]')?.innerText.trim() === '승인' && document.querySelector(" + json.dumps(change) + ")?.innerText.trim() === '판정 바꾸기'")
        self.assertTrue(self.read(change, "hasAttribute('data-quiet')"))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-job=job-2] [data-action=stage_decide]')"))
        first = deepcopy(self.state(run_id=run['id'])['run'])
        first_decision = first['jobs']['job-2']['decisions'][0]
        self.assertEqual(first_decision['verdict'], 'completed')
        self.assertTrue(first_decision['note'].endswith('선택한 판정: 승인 (approved)'))
        # Under the row there is the record line of the answer and nothing that decides.
        self.unfold_job('job-2')
        self.assertTrue(self.text('#stage-under-job-2 [data-job-record]').startswith('승인 · '))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-under-job-2 :is([data-action=stage_verdict],[data-action=stage_decide],[data-action=stage_execute])')"))
        # 판정 바꾸기 stands where 승인 was pressed, so it waits half a second (the wait itself is checked with a
        # held clock in test_ees_work_figma_runtime_ui.cjs; here the test only lets it pass).
        self.after_press()
        self.click(change)
        self.wait("document.querySelector('#ees-stage-verdict-menu [role=menuitemradio]')")
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-stage-verdict-menu b')].map(e=>e.textContent)"), ['승인', '조건부 승인', '미승인'])
        self.assertEqual(self.read('#ees-stage-verdict-menu [data-action=stage_decide][data-judgment-id=approved]', "getAttribute('aria-checked')"), 'true')
        self.stage_capture('operations-stage-selected-menu-480')
        self.key('ArrowDown', 40); self.key('Enter', 13)
        self.wait("document.querySelector('[data-stage-job=job-2] [data-decision-status]')?.innerText.trim() === '조건부 승인'")
        second = self.state(run_id=run['id'])['run']
        self.assertEqual([d for d in second['jobs']['job-2']['decisions'] if d['id'] == first_decision['id']], [first_decision])
        self.assertEqual(len([a for a in second['attempts'] if a['job_id'] == 'job-2']), 2)
        self.assertEqual(len(second['jobs']['job-2']['decisions']), 2)
        # The changed answer folded nothing: the job is still open, and 기록 under it shows both answers.
        self.assertEqual(self.read('[data-stage-job=job-2]', 'dataset.expanded'), 'true')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-evidence-job-2')"))
        self.click('#stage-under-job-2 [data-action=stage_evidence][data-job-id=job-2]')
        self.wait("document.querySelector('#stage-under-job-2 #stage-evidence-job-2')")
        self.assertIn('조건부 승인', self.text('#stage-evidence-job-2'))
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#stage-evidence-job-2 [data-human-selection] b')].map(e=>e.textContent)"), ['조건부 승인 선택', '승인 선택'])
        self.stage_capture('operations-stage-human-record-480')
        self.click('[data-action=stage_tab][data-tab=log]')
        self.wait("document.querySelector('[data-action=stage_tab][data-tab=log][aria-pressed=true]')")
        self.stage_capture('operations-stage-log-480')
        self.assertIn('1.3 보고서 출력 양식 변경', self.text('.ew-vd-log'))
        self.assertIn('조건부 승인', self.text('.ew-vd-log'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-tab=rules],.ew-vd-rules')"))

    def test_operations31_preexecution_navigation_creates_no_run_or_attempt(self):
        self.command('save_factory', factory_id='figma-factory-a', system_id='EMS', name='공장 A', attributes={})
        key, _ = self.operations_stage(start=False)
        published = deepcopy(self.state(workflow_id=key)['workflow'])
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.refresh()
        # 2026-12-01 (design mock 24 revision 2): the overview and the stage screen are one procedure screen. What this
        # test protects is as before: looking around before a round (stages, jobs, tabs, a job's record, the start
        # form and its cancel, another factory) writes nothing but the remembered selection.
        control = self.open_procedure(key, '배포 산출물 점검')
        stage, start = '.ew-run-stage[data-stage=stage]', '#ees-work-panel .ew-stage-run-button[data-action=overview_start]'
        writes = len(self.server.workspace_commands)
        for width in (1920, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth===' + str(width))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-start')"))
            self.assertEqual(self.text('#ees-work-panel.ew-vd h2'), '배포 산출물 점검')
            # On first entry the first nonempty stage is open; the explicit fold at the end of this
            # iteration survives a resize. Neither opening nor folding starts a round.
            initial = width == 1920
            self.assertEqual([self.read(stage, 'dataset.open'), self.read(stage, 'dataset.stageState')], ['true' if initial else 'false', 'idle'])
            self.assertEqual(self.text(stage + ' .ew-run-stage-toggle strong'), '1차 점검')
            self.assertEqual(self.text(stage + ' [data-stage-status]'), '작업 12개')
            self.assertEqual(self.text('.ew-stage-summary h3'), '단계 1개')
            self.assertEqual(self.text('.ew-stage-summary .ew-run-count'), '작업 12개')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-vd-head [data-action=stage_details]')"))
            self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-stage-job]').length"), 12 if initial else 0)
            fold = '.ew-stage-summary [data-action=stage_fold_all]'
            if initial:
                self.assertEqual(self.text(fold), '모두 접기')
                self.click(fold)
                self.wait("!document.querySelector('[data-stage-job]')")
            self.assertEqual(self.text(fold), '모두 펼치기')
            self.screenshot('operations31-overview-before-' + str(width))
            self.click(fold)
            self.wait("document.querySelectorAll('[data-stage-job]').length === 12")
            self.assertEqual(self.text('#ees-work-panel.ew-vd h2'), '배포 산출물 점검')
            self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-stage-job]').length"), 12)
            # No row has a button before the round: 시작 is the one way to begin, and nothing can be run or answered.
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-run-tree .ew-run-act button')"))
            self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel :is([data-action=stage_execute],[data-action=execute_scope],[data-action=stage_decide],[data-action=stage_verdict],[data-action=stage_confirm_list],[data-action=finish_run])')"))
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-work-panel .ew-stage-run-button')].map(e=>e.innerText.trim())"), ['시작'])
            self.assertFalse(self.browser.evaluate("!!window.__eesNativeWorkV1.captureReference()?.run_id"))
            self.stage_capture('operations31-stage-before-' + str(width))
            for tab in ('log', 'work'):
                self.click('[data-action=stage_tab][data-tab=' + tab + ']')
                self.wait("document.querySelector('[data-action=stage_tab][data-tab=" + tab + "][aria-pressed=true]')")
            # The tabs fold nothing: the stage still shows its jobs. A person's job shows its (empty) record read only.
            self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-stage-job]').length"), 12)
            self.unfold_job('job-2')
            self.assertEqual(self.text('#stage-under-job-2 [data-job-record]'), '아직 기록이 없습니다.')
            self.click('#stage-under-job-2 [data-action=stage_evidence][data-job-id=job-2]')
            self.wait("document.querySelector('#stage-under-job-2 #stage-evidence-job-2 [data-stage-note]')")
            self.assertTrue(self.read('#stage-evidence-job-2 [data-stage-note]', 'readOnly'))
            # Where 단계 → 개요 went back before, the rows fold: the job, then its stage.
            self.click('[data-stage-job=job-2] .ew-run-job-toggle')
            self.wait("document.querySelector('[data-stage-job=job-2]')?.dataset.expanded === 'false' && !document.querySelector('#stage-under-job-2')")
            self.click(stage + ' .ew-run-stage-toggle')
            self.wait("document.querySelector(" + json.dumps(stage) + ")?.dataset.open === 'false' && !document.querySelector('[data-stage-job]')")
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth===1920')
        # Responsive expansion is asynchronous. Otherwise open_sidebar can
        # toggle the already-expanding sidebar closed while its width > 200.
        self.wait("document.querySelector('[data-ees-source-sidebar]')?.dataset.compact === 'false'")
        self.wait("!document.querySelector('#sidebar').getAnimations().length")
        self.open_sidebar()
        self.click('#ees-work-site-trigger')
        self.click('[data-action=choose_factory][data-factory-id=figma-factory-a]')
        self.wait("document.querySelector('#ees-work-site-trigger')?.textContent.includes('공장 A')")
        self.click(control)
        self.wait("document.querySelector('#ees-work-content.ew-procedure-run .ew-center-scope')?.textContent.includes('공장 A · EMS')")
        # Another factory is another place to work in. Its first stage opens afresh.
        self.assertEqual(self.read(stage, 'dataset.open'), 'true')
        self.screenshot('operations31-overview-factory-a-1920')
        self.unfold_stage('stage')
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('[data-stage-job]').length"), 12)
        self.stage_capture('operations31-stage-factory-a-1920')
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.state(workflow_id=key)['workflow'], published)
        with self.server.workflow._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_runs WHERE workflow_id=?', (key,)).fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_attempts').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_decisions').fetchone()[0], 0)
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_unpublished_operations_use_empty_overview_without_start_or_draft_execution(self):
        # Keep the regression ID; operations now exclude drafts entirely. The
        # empty overview remains only a defensive renderer fallback (Node test).
        created = self.command('create_workflow', name='미게시 수시 점검', system_id='EMS')
        key, draft = created['workflow_id'], created['workflow']['draft']
        root = next(iter(draft['nodes']))
        draft['nodes'][root]['children'] = ['private-stage']
        draft['nodes']['private-stage'] = {'id': 'private-stage', 'type': 't', 'name': '미게시 단계 원문',
            'parent': root, 'children': ['private-job'], 'deps': []}
        draft['nodes']['private-job'] = {'id': 'private-job', 'type': 'j', 'name': '미게시 작업 원문',
            'parent': 'private-stage', 'children': [], 'deps': [], 'mode': 'human',
            'inputs': [], 'result_block': 'human_confirm', 'instructions': '초안은 실행하지 않습니다.'}
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=draft)
        periodic = self.command('create_workflow', name='미게시 주기 점검', system_id='EMS',
            template_id='delivery_review')['workflow_id']
        blank = self.command('create_workflow', name='미게시 빈 절차', system_id='EMS')['workflow_id']
        published = self.author(name='게시된 운영 점검')
        self.command('initialize_procedures', system_id='EMS')
        workflows = {item: deepcopy(self.state(workflow_id=item)['workflow']) for item in (key, periodic, blank)}
        saved_ui = self.state()['ui_state']
        self.command('save_ui', expected_revision=saved_ui['revision'], state={'selection': {
            'mode': 'work', 'system_id': 'EMS', 'workflow_id': key, 'run_id': '', 'job_id': '',
            'tab': 'start', 'stage_id': 'private-stage', 'panel_open': True}})
        writes = len(self.server.workspace_commands)
        reload_page(self.browser)
        self.wait("document.querySelector('#ees-work-panel .ew-work-home')")
        for width in (1920, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1080,
                'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth===' + str(width))
            self.assertIn('업무 절차를 선택해 주세요', self.text('#ees-work-panel'))
            if width == 480:
                self.wait_for_work_layout(width)
            self.open_sidebar()
            self.wait('document.querySelector(\'[data-action=workflow][data-workflow-id="' + published + '"]\')')
            visible = self.browser.evaluate("[...document.querySelectorAll('#sidebar [data-action=workflow]')].map(node=>node.dataset.workflowId)")
            self.assertIn(published, visible)
            for item in workflows:
                self.assertNotIn(item, visible)
            self.assertNotIn('게시되지', self.text('#ees-work-panel'))
            self.assertFalse(self.browser.evaluate("!!window.__eesNativeWorkV1.captureReference()?.workflow_id"))
            self.screenshot('operations-published-only-' + str(width))
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080,
            'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth===1920')
        self.open_sidebar()
        self.click('[data-action=mode][data-mode=author]')
        self.wait("document.querySelector('#ees-work-designer')")
        for label, item in (('on-demand', key), ('periodic', periodic), ('root-only', blank)):
            control = '#sidebar [data-action=workflow][data-workflow-id="' + item + '"]'
            self.wait('document.querySelector(' + json.dumps(control) + ')')
            self.click(control)
            self.wait("document.querySelector('#ees-work-designer')?.textContent.includes(" + json.dumps(workflows[item]['name']) + ") && document.querySelector('[data-author-action=add_stage],#ew-stage-editor [name=name]')")
            self.screenshot('authoring-unpublished-kept-' + label)
            self.assertEqual(self.state(workflow_id=item)['workflow'], workflows[item])
        self.click('[data-action=mode][data-mode=work]')
        self.wait("document.querySelector('#ees-work-panel .ew-work-home')")
        self.wait("!window.__eesNativeWorkV1.captureReference()?.workflow_id")
        self.assert_only_selection_remembered(writes)
        with self.server.workflow._db() as db:
            for table in ('work_runs', 'work_attempts', 'work_decisions'):
                self.assertEqual(db.execute('SELECT COUNT(*) FROM ' + table).fetchone()[0], 0)
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_operations_keep_published_definition_when_a_new_draft_differs(self):
        key = self.author(name='게시된 운영 절차')
        workflow = self.state(workflow_id=key)['workflow']
        draft = deepcopy(workflow['draft'])
        draft['name'] = '아직 게시하지 않은 새 제목'
        draft['nodes']['stage']['name'] = '아직 게시하지 않은 새 단계'
        draft['nodes']['job-0']['name'] = '아직 게시하지 않은 새 작업'
        self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=draft)
        saved = deepcopy(self.state(workflow_id=key)['workflow'])
        writes = len(self.server.workspace_commands)
        self.open_sidebar()
        self.refresh()
        self.open_procedure(key, '게시된 운영 절차')
        self.assertEqual(self.text('.ew-run-stage[data-stage=stage] .ew-run-stage-toggle strong'), '검증 단계')
        self.assertNotIn('아직 게시하지 않은', self.text('#ees-work-panel'))
        self.unfold_stage('stage')
        self.assertEqual(self.text('#ees-work-panel.ew-vd h2'), '게시된 운영 절차')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-run-job .ew-run-job-toggle strong')].map(e=>e.textContent)"),
            ['합성 작업 0', '합성 작업 1'])
        self.assertNotIn('아직 게시하지 않은', self.text('#ees-work-panel'))
        self.screenshot('operations-published-before-draft')
        self.assertEqual(self.state(workflow_id=key)['workflow'], saved)
        self.assert_only_selection_remembered(writes)
        with self.server.workflow._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_runs').fetchone()[0], 0)
        self.assertEqual(self.bridge.calls, [])

    def test_procedure_with_legacy_start_questions_starts_directly_without_executing_jobs(self):
        async def native_groups():
            return [{'id': 'synthetic-review-team', 'name': '합성 점검팀'}]
        self.server.workflow._native_groups = native_groups
        for reduced in (False, True):
            with self.subTest(reduced_motion=reduced):
                self.browser.call('Emulation.setEmulatedMedia', {'features': [
                    {'name': 'prefers-reduced-motion', 'value': 'reduce' if reduced else 'no-preference'}]})
                # Reopen a published definition that previously required a procedure-level answer.
                key = self.author(name='실행 준비 검증 ' + str(reduced), jobs=1,
                    start_fields=[{'id': 'query', 'name': '조회 조건', 'type': 'text', 'scope': 'run', 'required': True}])
                self.open_sidebar()
                self.refresh()
                name = '실행 준비 검증 ' + str(reduced)
                self.open_procedure(key, name)
                # 2026-12-01 (design mock 24 revision 2): 시작 of the procedure screen is the one start control. Before the
                # round the first stage is open and its rows have no button of their own.
                start = '#ees-work-panel .ew-stage-run-button[data-action=overview_start]'
                self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
                self.unfold_stage('stage')
                self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-run-tree [data-stage-job]').length"), 1)
                self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-run-tree .ew-run-act button')"))
                writes = len(self.server.workspace_commands)
                self.click(start)
                self.wait("window.__eesNativeWorkV1.captureReference()?.run_id")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog[open]')"))
                # The round has started: the same screen, with the stage to go on with showing its job and no 시작.
                self.wait("document.querySelector('#ees-work-panel.ew-vd h2')?.textContent===" + json.dumps(name) +
                    " && document.querySelector('.ew-run-stage[data-stage=stage]')?.dataset.open==='true' && !document.querySelector(" + json.dumps(start) + ")")
                commands = [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
                self.assertEqual([body['action'] for body in commands], ['start_run'], commands)
                self.assertEqual(commands[0]['inputs'], {})
                self.assertNotIn('sharing', commands[0])
                run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
                run = self.state(run_id=run_id)['run']
                self.assertEqual(run['inputs'], {})
                self.assertEqual(run['sharing'], {'group_ids': []})
                self.assertEqual(run['attempts'], [])
                self.assertNotIn('새로 시작', self.text('#ees-work-panel'))
                self.screenshot('operations-started-stage-' + ('reduced' if reduced else 'normal'))
        with self.server.workflow._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_runs').fetchone()[0], 2)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_attempts').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_decisions').fetchone()[0], 0)
        self.assertEqual(self.bridge.calls, [])
        self.assertEqual(self.server.completions, [])

    def test_a_persons_job_asks_for_its_values_under_its_row(self):
        """Design mock 19 revision 3 (SQ6): no start window; the values are typed under the row and go with the answer.

        2026-12-01 (design mock 24 revision 2): the row is a row of the procedure screen. It unfolds by a press on it,
        시작 of the procedure opens the job that asks, and its record and the way to its screen are under it.
        """
        created = self.command('create_workflow', name='주간 설비 점검', system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['stage']
        definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '현장 점검', 'parent': root, 'children': ['pump', 'look'], 'deps': []}
        definition['nodes']['pump'] = {'id': 'pump', 'type': 'j', 'name': '펌프 상태 기록', 'parent': 'stage', 'children': [], 'deps': [],
            'mode': 'human', 'result_block': 'human_confirm', 'instructions': '펌프 압력계의 값을 읽어 적습니다.',
            'inputs': [{'id': 'pressure', 'name': '압력', 'type': 'number', 'scope': 'run', 'required': True, 'unit': 'bar', 'example': '3.2'},
                       {'id': 'memo', 'name': '비고', 'type': 'text', 'scope': 'run'}]}
        definition['nodes']['look'] = {'id': 'look', 'type': 'j', 'name': '외관 확인', 'parent': 'stage', 'children': [], 'deps': [],
            'mode': 'human', 'result_block': 'human_confirm', 'instructions': '누수나 파손이 없는지 봅니다.', 'inputs': []}
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        self.assertEqual(self.command('validate_workflow', workflow_id=key, expected_revision=2)['validation']['errors'], [])
        self.command('publish_workflow', workflow_id=key, expected_revision=2)
        self.open_sidebar(); self.refresh()
        self.open_procedure(key, '주간 설비 점검')
        pressure = '#stage-values-pump [data-work-input][name=pressure]'
        memo = '#stage-values-pump [data-work-input][name=memo]'
        record = '#stage-under-pump .ew-vd-evidence-toggle[data-action=stage_evidence]'
        folds = lambda: self.browser.evaluate("[...document.querySelectorAll('.ew-run-stage[data-stage=stage] [data-stage-job]')].map(e=>[e.dataset.stageJob,e.dataset.expanded,e.querySelector('.ew-run-job-toggle').dataset.action])")
        sent = lambda: [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
        def assert_manual_job(job_id, instructions):
            # The guide and controls occupy separate areas. Check their visible text independently of DOM order.
            under = f'#stage-under-{job_id}'
            self.assertEqual(self.text(under + ' .ew-flow-manual').split(), ('담당자가 할 일 ' + instructions).split())
            self.assertEqual(self.text(under + ' [data-job-record]').strip(), '아직 기록이 없습니다.')
            self.assertEqual(self.text(under + ' [data-action=stage_evidence]').strip(), '기록')
            self.assertEqual(self.text(under + ' [data-action=job]').strip(), '작업 화면 열기')

        # Before the round the stage shows the instructions. Opening the job reveals fields that wait for 시작.
        self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
        self.unfold_stage('stage')
        self.assertEqual(folds(), [['pump', 'false', 'stage_job'], ['look', 'false', 'stage_job']])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-run-tree .ew-run-act button')"))
        self.unfold_job('pump')
        self.assertEqual([self.read(pressure, 'disabled'), self.read(pressure, 'placeholder'), self.read(memo, 'disabled')], [True, '예: 3.2', True])
        # The area holds the values, one line of what is on record and the ways on; the record of answers itself
        # stays behind its own control.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-evidence-pump')"))
        assert_manual_job('pump', '펌프 압력계의 값을 읽어 적습니다.')
        self.assertEqual(self.text('#stage-values-pump').split(), '입력 압력 bar 비고'.split())
        self.assertEqual(self.read(record, 'ariaExpanded'), 'false')
        # Folded again, so that what shows after 시작 is what 시작 opened.
        self.click('[data-stage-job=pump] .ew-run-job-toggle')
        self.wait("document.querySelector('[data-stage-job=pump]')?.dataset.expanded === 'false' && !document.querySelector('#stage-under-pump')")
        self.click('.ew-run-stage[data-stage=stage] .ew-run-stage-toggle')
        self.wait("document.querySelector('.ew-run-stage[data-stage=stage]')?.dataset.open === 'false' && !document.querySelector('[data-stage-job]')")
        writes = len(self.server.workspace_commands)
        self.click('#ees-work-panel .ew-stage-run-button[data-action=overview_start]')
        self.wait('document.activeElement?.matches(' + json.dumps(pressure) + ')')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog[open]')"))
        self.assertEqual([(body['action'], body['inputs']) for body in sent()], [('start_run', {})])
        # 시작 opened the stage to go on with and, in it, the job that asks for a value; the other job is as it was.
        self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
        self.assertEqual(folds(), [['pump', 'true', 'stage_job'], ['look', 'false', 'stage_job']])
        self.assertFalse(self.read(pressure, 'disabled'))
        # Browser-only values do not change the HTML. A redraw must reconcile
        # the unfocused field while retaining focus on the number being typed.
        self.browser.evaluate("document.querySelector(" + json.dumps(memo) + ").value = '미저장 값'")
        self.refresh()
        self.assertEqual(self.read(memo, 'value'), '')
        self.assertTrue(self.browser.evaluate('document.activeElement?.matches(' + json.dumps(pressure) + ')'))
        # A job that asks for nothing unfolds in the same way: its record line, 기록 and 작업 화면 열기, the way to
        # its screen (자세히 until design mock 24 revision 4).
        self.unfold_job('look')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-values-look,#stage-evidence-look')"))
        assert_manual_job('look', '누수나 파손이 없는지 봅니다.')
        self.assertEqual(self.read('#stage-under-look [data-action=job]', 'dataset.jobId'), 'look')
        self.click('[data-stage-job=look] .ew-run-job-toggle')
        self.wait("document.querySelector('[data-stage-job=look]')?.dataset.expanded === 'false'")
        # Folding one job folded no other, and the field kept the place to type.
        self.assertEqual(folds(), [['pump', 'true', 'stage_job'], ['look', 'false', 'stage_job']])
        self.click(pressure)
        writes = len(self.server.workspace_commands)
        # 적합 without the required value answers nothing and says so at the field.
        self.click('[data-stage-job=pump] .ew-vd-confirm-main')
        self.wait("document.querySelector('#stage-under-pump .ew-vd-ask-error')?.textContent === '값을 넣어 주세요'")
        self.assertEqual([self.read(pressure, 'ariaInvalid'), self.read(memo, 'ariaInvalid')], ['true', None])
        self.assertTrue(self.browser.evaluate('document.activeElement?.matches(' + json.dumps(pressure) + ')'))
        self.assertEqual(sent(), [])
        self.screenshot('stage-values-person-missing')
        # A number is typed across a redraw of the screen, and Enter moves to the next field.
        self.browser.call('Input.insertText', {'text': '3.'})
        self.refresh()
        self.browser.call('Input.insertText', {'text': '1'})
        self.assertEqual(self.read(pressure, 'value'), '3.1')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-under-pump .ew-vd-ask-error')"))
        self.key('Enter', 13)
        self.wait('document.activeElement?.matches(' + json.dumps(memo) + ')')
        # Korean typed with an IME: a redraw in the middle of a syllable keeps the text and the caret, and the
        # Enter that ends the composition does not answer the job.
        for text in ('ㅇ', '이', '잇', '이사', '이상'):
            self.browser.call('Input.imeSetComposition', {'text': text, 'selectionStart': len(text), 'selectionEnd': len(text)})
        self.refresh()
        self.assertEqual(self.read(memo, 'value'), '이상')
        for text in ('이상 ㅇ', '이상 어', '이상 없', '이상 없으', '이상 없음'):
            self.browser.call('Input.imeSetComposition', {'text': text, 'selectionStart': len(text), 'selectionEnd': len(text)})
        self.browser.call('Input.dispatchKeyEvent', {'type': 'keyDown', 'key': 'Process', 'code': 'Enter', 'windowsVirtualKeyCode': 229, 'nativeVirtualKeyCode': 229})
        self.browser.call('Input.insertText', {'text': '이상 없음'})
        self.browser.call('Input.dispatchKeyEvent', {'type': 'keyUp', 'key': 'Enter', 'code': 'Enter', 'windowsVirtualKeyCode': 13, 'nativeVirtualKeyCode': 13})
        self.assertEqual(self.read(memo, 'value'), '이상 없음')
        self.assertTrue(self.browser.evaluate('document.activeElement?.matches(' + json.dumps(memo) + ')'))
        self.assertEqual(sent(), [])
        self.screenshot('stage-values-person-typed')
        # Enter in the last field does what the row's 적합 does: the values are saved, then the answer.
        self.key('Enter', 13)
        self.wait("document.querySelector('[data-stage-job=pump]')?.dataset.expanded === 'false'")
        self.assertEqual([(body['action'], body.get('inputs'), body.get('verdict')) for body in sent()],
            [('save_inputs', {'pressure': 3.1, 'memo': '이상 없음'}, None), ('human_confirm', None, 'completed')])
        run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
        run = self.state(run_id=run_id)['run']
        self.assertEqual(run['inputs'], {'pressure': 3.1, 'memo': '이상 없음'})
        self.assertEqual({job: saved['status'] for job, saved in run['jobs'].items()}, {'pump': 'completed', 'look': 'pending'})
        # The answered job says its answer on its row and, where 적합 was, has 판정 바꾸기, quietly (2026-12-06, design
        # mock 24 revision 4). The values stay under it with the line of the answer; 기록 shows and hides the record,
        # and the area stays open (nothing folds by itself).
        change = '[data-stage-job=pump] .ew-run-job-row .ew-run-act[data-slot=person] [data-action=stage_verdict][data-job-id=pump]'
        self.assertEqual(self.text('[data-stage-job=pump] [data-decision-status]'), '적합')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-stage-job=pump] .ew-run-job-row .ew-run-act button')].map(b=>[b.innerText.trim(),b.hasAttribute('data-quiet')])"), [['판정 바꾸기', True]])
        self.unfold_job('pump')
        self.wait("document.querySelector(" + json.dumps(pressure) + ")?.value === '3.1'")
        self.assertEqual(self.read(memo, 'value'), '이상 없음')
        self.assertTrue(self.text('#stage-under-pump [data-job-record]').startswith('적합 · '))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-evidence-pump')"))
        self.click(record)
        self.wait("document.querySelector('#stage-under-pump #stage-evidence-pump')")
        self.assertEqual(self.read(record, 'ariaExpanded'), 'true')
        self.click(record)
        self.wait("!document.querySelector('#stage-evidence-pump') && document.querySelector(" + json.dumps(record) + ")?.ariaExpanded === 'false'")
        self.assertEqual(self.read('[data-stage-job=pump]', 'dataset.expanded'), 'true')
        self.assertEqual(self.read(pressure, 'value'), '3.1')
        # A value changed under an answered job, then the same answer: the value is saved and the job is answered
        # again. It used to be left waiting for a review that the same answer could not give (review, 2026-11-19).
        # The answer of an answered job is changed, or given again, from its row (판정 바꾸기), and nothing under the
        # row decides.
        writes = len(self.server.workspace_commands)
        self.click(pressure); self.key('a', 65, 2); self.browser.call('Input.insertText', {'text': '3.4'})
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-under-pump :is([data-action=stage_verdict],[data-action=stage_decide])')"))
        self.after_press()
        self.click(change)
        self.click('#ees-stage-verdict-menu [data-action=stage_decide][data-verdict=completed]')
        self.wait("document.querySelector('[data-stage-job=pump]')?.dataset.expanded === 'false'")
        self.assertEqual([(body['action'], body.get('inputs'), body.get('verdict')) for body in sent()],
            [('save_inputs', {'pressure': 3.4, 'memo': '이상 없음'}, None), ('human_confirm', None, 'completed')])
        again = self.state(run_id=run_id)['run']
        self.assertEqual(again['inputs'], {'pressure': 3.4, 'memo': '이상 없음'})
        self.assertEqual(again['jobs']['pump']['status'], 'completed')
        # 작업 화면 열기 at the end of the area is the way to the job screen, and from there the way back leaves the folds
        # as they were.
        self.unfold_job('pump')
        self.click('#stage-under-pump [data-action=job][data-job-id=pump]')
        self.wait("document.querySelector('#ees-work-panel h2')?.textContent === '펌프 상태 기록'")
        self.back_to_procedure()
        self.assertEqual(self.text('#ees-work-panel.ew-vd h2'), '주간 설비 점검')
        self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
        self.assertEqual(folds(), [['pump', 'true', 'stage_job'], ['look', 'false', 'stage_job']])
        self.assertEqual(self.read(pressure, 'value'), '3.4')
        self.assertEqual(self.state(run_id=run_id)['run'], again)

    def test_a_value_two_open_jobs_ask_together_is_the_same_under_both_rows(self):
        """2026-12-07 (automated review of PR #162): a value two jobs ask together has a field under each open row.

        Since several rows can be open at once (design mock 24 revision 2), the field under the other row kept the old
        value while one was typed in. Answering or running that other job then read the old value back over the new
        one: nothing was saved and the typed text was gone.
        """
        created = self.command('create_workflow', name='공동 값 점검', system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['stage']
        definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '현장 점검', 'parent': root, 'children': ['pump', 'look'], 'deps': []}
        # The server takes one input ID in two jobs when the two definitions are the same.
        for job, name in (('pump', '펌프 상태 기록'), ('look', '외관 확인')):
            definition['nodes'][job] = {'id': job, 'type': 'j', 'name': name, 'parent': 'stage', 'children': [], 'deps': [],
                'mode': 'human', 'result_block': 'human_confirm', 'instructions': '본 것을 적습니다.',
                'inputs': [{'id': 'memo', 'name': '비고', 'type': 'text', 'scope': 'run'}]}
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        self.assertEqual(self.command('validate_workflow', workflow_id=key, expected_revision=2)['validation']['errors'], [])
        self.command('publish_workflow', workflow_id=key, expected_revision=2)
        self.open_sidebar(); self.refresh()
        self.open_procedure(key, '공동 값 점검')
        first = '#stage-values-pump [data-work-input][name=memo]'
        second = '#stage-values-look [data-work-input][name=memo]'
        self.click('#ees-work-panel .ew-stage-run-button[data-action=overview_start]')
        self.wait('document.activeElement?.matches(' + json.dumps(first) + ')')
        self.unfold_job('look')
        self.assertEqual([self.read(first, 'value'), self.read(second, 'value')], ['', ''])
        # Typed under the row that was opened first: the field under the other row shows the same text at once.
        self.click(first)
        self.browser.call('Input.insertText', {'text': '이상 없음'})
        self.assertEqual([self.read(first, 'value'), self.read(second, 'value')], ['이상 없음', '이상 없음'])
        writes = len(self.server.workspace_commands)
        # The answer of the job that was not typed under saves the typed value; it does not put the old one back.
        self.after_press()
        self.click('[data-stage-job=look] .ew-vd-confirm-main')
        # The answered row stays open here: the other job that asks is still open and still to do.
        self.wait("document.querySelector('[data-stage-job=look] [data-decision-status]')?.innerText.trim() === '적합'")
        sent = [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
        self.assertEqual([(body['action'], body.get('inputs'), body.get('verdict')) for body in sent],
            [('save_inputs', {'memo': '이상 없음'}, None), ('human_confirm', None, 'completed')])
        run_id = self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id')
        self.assertEqual(self.state(run_id=run_id)['run']['inputs'], {'memo': '이상 없음'})
        self.assertEqual(self.read(first, 'value'), '이상 없음')

    def test_going_on_shows_the_stage_under_the_heading_row_and_a_narrow_list_keeps_both_places_inside(self):
        """2026-12-06 (design mock 24 revision 4): two defects found on the built program, outside what the mock drew.

        The heading row of the list stays in sight while the list scrolls, and 이어서 하기 is in it. Pressed with the
        list scrolled down, the stage it opened came to the very top of the list, behind that row (53px of the
        stage's row was hidden; the mock does the same). And in a window narrower than about 420px the product keeps
        its rail of icons, so its list is narrower than any list the mock drew: the person place reached 26px past it.
        """
        created = self.command('create_workflow', name='긴 절차 이어서 하기', system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        stages = ['s' + str(index) for index in range(1, 7)]
        definition['nodes'][root]['children'] = stages
        for stage in stages:
            definition['nodes'][stage] = {'id': stage, 'type': 't', 'name': stage + ' 단계', 'parent': root,
                'children': [stage + 'a', stage + 'b'], 'deps': []}
            for job in (stage + 'a', stage + 'b'):
                definition['nodes'][job] = {'id': job, 'type': 'j', 'name': job + ' 확인', 'parent': stage, 'children': [], 'deps': [],
                    'mode': 'human', 'result_block': 'human_confirm', 'inputs': [], 'instructions': '합성 자료로 확인합니다.'}
        self.command('save_draft', workflow_id=key, expected_revision=1, definition=definition)
        self.assertEqual(self.command('validate_workflow', workflow_id=key, expected_revision=2)['validation']['errors'], [])
        self.command('publish_workflow', workflow_id=key, expected_revision=2)
        run = self.start(key)
        for job in ('s1a', 's1b'):
            run = self.command('human_confirm', run_id=run['id'], job_id=job, expected_revision=run['revision'])['run']
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 600, 'deviceScaleFactor': 1, 'mobile': False})
        self.open_run(key, run, job='')
        opened = lambda stage, value: self.wait("document.querySelector('.ew-run-stage[data-stage=" + stage + "]')?.dataset.open === '" + value + "'")
        opened('s2', 'true')
        go = '#ees-work-panel .ew-stage-summary [data-action=stage_next]'
        # The shortcut stays visible in either state, and changes from locating to reopening.
        self.assertEqual(self.text(go), '진행 위치로')
        self.click('.ew-run-stage[data-stage=s2] .ew-run-stage-toggle'); opened('s2', 'false')
        self.wait('document.querySelector(' + json.dumps(go) + ')?.innerText.trim() === "이어서 하기"')
        # Expand enough rows to scroll the folded stage completely out of sight.
        for stage in ('s3', 's4', 's5', 's6'):
            self.click('.ew-run-stage[data-stage=' + stage + '] .ew-run-stage-toggle'); opened(stage, 'true')
        measure = """(() => {
            const content=document.querySelector('#ees-work-content'),rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};};
            return {scroll:content.scrollTop,content:rect(content),heading:rect(content.querySelector('.ew-stage-summary')),
                row:rect(content.querySelector('.ew-run-stage[data-stage=s2] .ew-run-stage-row')),
                open:[...content.querySelectorAll('.ew-run-stage[data-open=true]')].map(e=>e.dataset.stage)};
        })()"""
        self.browser.evaluate("(()=>{const content=document.querySelector('#ees-work-content');content.scrollTop=content.scrollHeight;return true;})()")
        self.wait("document.querySelector('#ees-work-content').scrollTop > 200")
        before = self.browser.evaluate(measure)
        # At the end of the list the heading row is still at the top of the screen, and the folded stage is far above.
        self.assertAlmostEqual(before['heading']['top'], before['content']['top'], delta=1, msg=before)
        self.assertLess(before['row']['bottom'], before['content']['top'], before)
        self.screenshot('stage-go-on-before')
        # Pressed where it stands. (The fixture's click first brings a control to the middle of the screen; for a
        # control that stays in sight that scrolls the list back to its top, which is not what a person does.)
        point = self.browser.evaluate('(()=>{const r=document.querySelector(' + json.dumps(go) + ').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()')
        for kind in ('mousePressed', 'mouseReleased'):
            self.browser.call('Input.dispatchMouseEvent', {'type': kind, 'x': point['x'], 'y': point['y'],
                'button': 'left', 'buttons': int(kind == 'mousePressed'), 'clickCount': 1})
        opened('s2', 'true')
        self.wait('document.querySelector(' + json.dumps(go) + ')?.innerText.trim() === "진행 위치로"')
        after = self.browser.evaluate(measure)
        # The stage it opened is in sight under the heading row, whole. The stages that were open and are not done
        # stay open (only a stage that is done folds).
        self.assertGreaterEqual(after['row']['top'], after['heading']['bottom'] - .5, after)
        self.assertLessEqual(after['row']['bottom'], after['content']['bottom'], after)
        self.assertAlmostEqual(after['heading']['top'], after['content']['top'], delta=1, msg=after)
        self.assertEqual(after['open'], ['s2', 's3', 's4', 's5', 's6'], after)
        self.assertTrue(self.browser.evaluate("document.activeElement?.matches('.ew-run-stage[data-stage=s2] [data-stage-job=s2a] .ew-run-job-toggle')"))
        self.screenshot('stage-go-on-after')
        # The two places of every row stay inside the list and on their own lines, down to a window of 360px.
        places = """(() => {
            const content=document.querySelector('#ees-work-content'),tree=content.querySelector('#ees-run-tree').getBoundingClientRect();
            const rect=e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.width)];};
            return {overflow:content.scrollWidth-content.clientWidth,tree:[Math.round(tree.left),Math.round(tree.right)],
                rows:[...content.querySelectorAll(':is(.ew-run-stage-row,.ew-run-job-row)[data-places=keep]')].map(row=>({id:row.dataset.nodeId || row.dataset.jobId,
                    run:rect(row.querySelector('[data-slot=run]')),person:rect(row.querySelector('[data-slot=person]')),
                    buttons:[...row.querySelectorAll('.ew-run-act button')].map(rect)}))};
        })()"""
        for width in (480, 360):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 740, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === ' + str(width))
            self.wait_for_work_layout(width)
            self.browser.evaluate("document.querySelector('#ees-work-content').scrollTop=0")
            got = self.browser.evaluate(places)
            self.assertLessEqual(got['overflow'], 1, got)
            self.assertGreaterEqual(len(got['rows']), 10, got)
            self.assertEqual({(row['run'][0], row['run'][2], row['person'][0], row['person'][2]) for row in got['rows']},
                {(got['rows'][0]['run'][0], 108, got['rows'][0]['person'][0], 108)}, got)
            for row in got['rows']:
                self.assertLess(row['run'][1], row['person'][0], (width, row))
                self.assertLessEqual(row['person'][1], got['tree'][1], (width, row, got['tree']))
                for button in row['buttons']:
                    self.assertGreaterEqual(button[0], got['tree'][0], (width, row, got['tree']))
                    self.assertLessEqual(button[1], got['tree'][1], (width, row, got['tree']))
            self.screenshot('stage-places-' + str(width))

    def test_workflow_entry_opens_another_users_two_completed_stages(self):
        self.command('save_factory', factory_id='shared-factory', system_id='EMS', name='공장 A')
        self.command('save_access', principal_kind='user', principal_id='other-user', system_id='EMS', factory_id='shared-factory', roles=['participant'])
        key = self.author(name='배포', jobs=3)
        workflow = self.state(workflow_id=key)['workflow']; definition = deepcopy(workflow['draft'])
        definition['execution_scope'] = 'factory'; root = definition['nodes']['stage']['parent']
        definition['nodes'][root]['children'] = ['stage', 'deploy', 'followup']
        for stage, name, job, deps in (('stage', '준비', 'job-0', []), ('deploy', '배포', 'job-1', ['stage']), ('followup', '후속 점검', 'job-2', ['deploy'])):
            definition['nodes'][stage] = dict(id=stage, name=name, type='t', parent=root, children=[job], deps=deps)
            definition['nodes'][job]['parent'] = stage
            definition['nodes'][job]['judgments'] = [{'id': 'done', 'label': '완료', 'status': 'completed'}]
        revision = workflow['revision']
        self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        published = self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = self.command('start_run', user=self.users['other-user'], workflow_id=key, factory_id='shared-factory', expected_revision=published['revision'])['run']
        for job in ('job-0', 'job-1'):
            run = self.command('human_confirm', user=self.users['other-user'], run_id=run['id'], job_id=job, expected_revision=run['revision'])['run']
        self.assertEqual(run['progress']['completed'], 2)
        writes = len(self.server.workspace_commands)
        self.refresh(); self.open_sidebar()
        self.click('#ees-work-site-trigger')
        self.click('[data-action=choose_factory][data-factory-id=shared-factory]')
        self.wait("document.querySelector('#ees-work-site-trigger')?.textContent.includes('공장 A')")
        self.open_procedure(key, '배포')
        # Even when versions match, viewing a procedure does not enter a colleague's round.
        self.assertEqual(self.text('.ew-center-scope .version'), '최신 게시본 v2')
        self.click(self.reveal_active_run(run))
        self.wait('window.__eesNativeWorkV1.captureReference()?.run_id === ' + json.dumps(run['id']))
        self.wait("document.querySelector('.ew-run-stage[data-stage=followup] .ew-run-stage-toggle strong')?.textContent === '후속 점검'")
        self.assertIn('공장 A · EMS', self.text('.ew-center-scope'))
        # 2026-12-01 (design mock 24 revision 2): each stage says on its row where it stands, and the stage to go
        # on with is the one that shows its jobs. The two stages the other person finished stay folded.
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-run-tree .ew-run-stage')].map(e=>[e.dataset.stage,e.dataset.stageState,e.querySelector('[data-stage-status]').innerText.trim(),e.dataset.open])"),
            [['stage', 'done', '완료', 'false'], ['deploy', 'done', '완료', 'false'], ['followup', 'todo', '0 / 1 완료', 'true']])
        self.assertEqual(self.text('.ew-stage-summary .ew-stage-completed'), '작업 2 / 3 완료')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-run-tree [data-stage-job]')].map(e=>e.dataset.stageJob)"), ['job-2'])
        self.assert_only_selection_remembered(writes)
        self.screenshot('operations34-shared-two-stages-complete')
        self.open_run_details()
        self.wait("document.querySelector('[data-action=job][data-job-id=job-2]')")
        self.click('[data-action=job][data-job-id=job-2]')
        self.wait("document.querySelector('[data-action=confirm]:not(:disabled)')")
        self.click('[data-action=confirm]'); self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('#ees-work-panel .ew-work-heading .ew-status')?.dataset.status === 'completed'")
        self.assertEqual(self.state(run_id=run['id'])['run']['progress']['completed'], 3)

    def test_operations_existing_run_keeps_its_version_after_a_new_publication(self):
        key = self.author(name='첫 게시 운영 절차')
        run = self.start(key)
        original = deepcopy(self.state(run_id=run['id'])['run'])
        workflow = self.state(workflow_id=key)['workflow']
        draft = deepcopy(workflow['draft'])
        draft['name'] = '다음 게시 운영 절차'
        draft['nodes']['stage']['name'] = '다음 게시 단계'
        draft['nodes']['job-0']['name'] = '다음 게시 작업'
        self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'], definition=draft)
        revision = self.state(workflow_id=key)['workflow']['revision']
        checked = self.command('validate_workflow', workflow_id=key, expected_revision=revision)
        self.assertEqual(checked['validation']['errors'], [], checked)
        self.command('publish_workflow', workflow_id=key, expected_revision=revision)
        saved = deepcopy(self.state(workflow_id=key)['workflow'])
        self.assertEqual(saved['published_version'], 2)
        writes = len(self.server.workspace_commands)
        self.open_sidebar()
        self.refresh()
        self.click('[data-action=records]')
        control = '[data-action=open_run][data-run-id="' + run['id'] + '"]'
        self.wait('document.querySelector(' + json.dumps(control) + ')')
        self.click(control)
        self.wait("document.querySelector('#ees-work-panel.ew-vd h2')?.textContent==='첫 게시 운영 절차'")
        self.assertEqual(self.text('.ew-run-stage[data-stage=stage] .ew-run-stage-toggle strong'), '검증 단계')
        # The round is under way, so its stage shows its jobs: the names are the ones the round started with.
        self.assertEqual(self.read('.ew-run-stage[data-stage=stage]', 'dataset.open'), 'true')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-run-job .ew-run-job-toggle strong')].map(e=>e.textContent)"),
            ['합성 작업 0', '합성 작업 1'])
        self.assertNotIn('다음 게시', self.text('#ees-work-panel'))
        self.assertEqual(self.browser.evaluate('window.__eesNativeWorkV1.captureReference().run_id'), run['id'])
        self.screenshot('operations-run-pinned-before-publication')
        self.assertEqual(self.state(run_id=run['id'])['run'], original)
        self.assertEqual(self.state(workflow_id=key)['workflow'], saved)
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.bridge.calls, [])

    def test_workflow_entry_keeps_latest_until_explicit_run_selection(self):
        title = 'EES → MES 메시지 전송 확인 (인터락)'
        key = self.author(name=title, jobs=1, start_fields=[{'id': 'line', 'name': '라인', 'type': 'text', 'scope': 'run'}])
        previous = ['점검 대상 확인', '메시지 송수신 확인', '결과 기록']
        latest = ['점검 대상 확인', 'EES 송신 이력 확인', 'MES 수신 이력 확인', '전송 결과 대조', '점검 결과 기록']
        for version in range(2, 7):
            workflow = self.state(workflow_id=key)['workflow']
            draft = deepcopy(workflow['draft'])
            nodes = draft['nodes']
            root = nodes['stage']['parent']
            stages = previous if version == 2 else latest[:version]
            nodes[root]['children'] = []
            for index, name in enumerate(stages):
                stage = 'stage-' + str(index) if index else 'stage'
                job = 'job-' + str(index)
                nodes[root]['children'].append(stage)
                nodes[stage] = dict(id=stage, name=name, type='t', parent=root, children=[job], deps=[])
                nodes[job] = dict(nodes['job-0'], id=job, parent=stage, name=f'{name} 기록', instructions=f'점검 기준 v{version}을 확인합니다.')
            saved = self.command('save_draft', workflow_id=key, expected_revision=workflow['revision'],
                                 definition=draft, publication_state='published')
            self.assertEqual(saved['published_version'], version)
            if version == 2:
                run = self.start(key, inputs={'line': '합성 라인 A'})
                run = self.command('human_confirm', run_id=run['id'], job_id='job-0', expected_revision=run['revision'])['run']
        firewall = self.author(name='방화벽 확인')
        original = deepcopy(self.state(run_id=run['id'])['run'])
        writes = len(self.server.workspace_commands)
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
        self.viewport_applied()
        self.open_sidebar()
        self.refresh()

        def check_procedure(names, version, run_id=None):
            reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
            self.assertEqual(reference['workflow_id'], key)
            self.assertEqual(reference.get('run_id') or None, run_id)
            self.assertEqual(reference['version'], version)
            self.assertEqual(self.text('.ew-center-scope .version'), ('진행 중 · v' if run_id else '최신 게시본 v') + str(version))
            self.assertEqual(self.text('.ew-stage-summary h3'), f'단계 {len(names)}개')
            self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('.ew-run-stage .ew-run-stage-toggle strong')].map(e=>e.textContent)"), names)
            self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=overview_start]')"))
            self.assertEqual(self.browser.evaluate("!!document.querySelector('.ew-vd-head [data-action=stage_details]')"), bool(run_id))

        self.open_procedure(key, title)
        check_procedure(latest, 6)
        self.open_procedure(firewall, '방화벽 확인')
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-action=overview_start]:enabled')"))
        self.open_procedure(key, title)
        check_procedure(latest, 6)
        self.screenshot('operations41-interlock-after-firewall')
        control = self.reveal_active_run(run)
        check_procedure(latest, 6)
        self.screenshot('operations41-interlock-active-list')
        self.click(control)
        self.wait('window.__eesNativeWorkV1.captureReference()?.run_id === ' + json.dumps(run['id']))
        check_procedure(previous, 2, run['id'])
        self.assertEqual(self.text('.ew-stage-summary .ew-stage-completed'), '작업 1 / 3 완료')
        self.assertEqual(self.text('[data-action=latest]'), '최신 게시본 v6 보기')
        self.screenshot('operations41-interlock-explicit-v2')
        self.click('[data-action=latest]')
        self.wait("document.querySelector('.ew-center-scope .version')?.textContent === '최신 게시본 v6'")
        check_procedure(latest, 6)
        self.assertEqual(self.state(run_id=run['id'])['run'], original)
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.bridge.calls, [])

    def test_operations31_reason_draft_is_private_and_saved_with_explicit_verdict(self):
        key, run = self.operations_stage()
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.open_run(key, run, job='')
        self.wait("document.querySelector('#ees-work-panel.ew-vd')")
        # 2026-12-01 (design mock 24 revision 2): the reason is written in the job's record (기록), which is
        # under the job's row; the answer is given on the row (the usual one, the others behind its arrow).
        record, status = '#stage-under-job-2 [data-action=stage_evidence][data-job-id=job-2]', '[data-stage-job=job-2] [data-decision-status]'
        self.unfold_job('job-2')
        self.click(record)
        self.wait("document.querySelector('#stage-under-job-2 #stage-evidence-job-2 [data-stage-note]')")
        self.assertFalse(self.read('#stage-evidence-job-2 [data-stage-note]', 'readOnly'))
        note = '적용 대상 확인을 마친 뒤 배포합니다.\n기존 자료와 이전 판정을 보존합니다.'
        writes = len(self.server.workspace_commands)
        original = deepcopy(self.state(run_id=run['id'])['run'])
        self.fill('#stage-evidence-job-2 [data-stage-note]', note)
        self.browser.evaluate('new Promise(resolve=>setTimeout(resolve,500))')
        self.assertEqual(self.state(run_id=run['id'])['run'], original)
        self.assert_only_selection_remembered(writes)
        self.assertNotIn(note, json.dumps(self.server.workspace_commands[writes:], ensure_ascii=False))
        self.stage_capture('operations31-reason-draft-1920')
        self.click('[data-stage-job=job-2] .ew-run-job-row .ew-vd-confirm-more[data-action=stage_verdict][data-job-id=job-2]')
        self.click('[data-action=stage_decide][data-judgment-id=conditional]')
        self.wait("document.querySelector(" + json.dumps(status) + ")?.innerText.trim() === '조건부 승인'")
        saved = deepcopy(self.state(run_id=run['id'])['run'])
        first = saved['jobs']['job-2']['decisions'][0]
        self.assertEqual(first['note'], note + '\n선택한 판정: 조건부 승인 (conditional)')
        business = [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
        self.assertEqual([body['action'] for body in business], ['human_confirm'])
        self.assertEqual(business[0]['note'], note)
        self.assertEqual(business[0]['judgment_id'], 'conditional')
        self.refresh()
        self.wait("document.querySelector(" + json.dumps(status) + ")?.innerText.trim() === '조건부 승인'")
        # The answer folded nothing: the job is still open with its record, now the saved one.
        self.assertEqual(self.read('[data-stage-job=job-2]', 'dataset.expanded'), 'true')
        change = '[data-stage-job=job-2] .ew-run-job-row .ew-run-act[data-slot=person] [data-action=stage_verdict][data-job-id=job-2]'
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-stage-job=job-2] .ew-run-job-row .ew-run-act button')].map(b=>[b.innerText.trim(),b.hasAttribute('data-quiet')])"), [['판정 바꾸기', True]])
        if not self.browser.evaluate("!!document.querySelector('#stage-evidence-job-2')"):
            self.click(record)
        self.wait("document.querySelector('#stage-under-job-2 #stage-evidence-job-2 [data-stage-note]')")
        self.assertEqual(self.read('#stage-evidence-job-2 [data-stage-note]', 'value'), note)
        self.assertTrue(self.read('#stage-evidence-job-2 [data-stage-note]', 'readOnly'))
        self.assertAlmostEqual(self.read('#stage-evidence-job-2 [data-stage-note]', 'getBoundingClientRect().height'), 66, delta=.5)
        for width in (1920, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth===' + str(width))
            self.click('#stage-evidence-job-2 [data-stage-note]')
            self.stage_capture('operations31-reason-saved-' + str(width))
        # Another answer is given from the row (판정 바꾸기, where the answer was given); the earlier answer and its
        # reason stay on record.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-under-job-2 [data-action=stage_verdict]')"))
        self.click(change)
        self.click('#ees-stage-verdict-menu [data-action=stage_decide][data-judgment-id=approved]')
        self.wait("document.querySelector(" + json.dumps(status) + ")?.innerText.trim()==='승인' && !document.querySelector('#ees-stage-verdict-menu')")
        final = self.state(run_id=run['id'])['run']
        self.assertEqual([item for item in final['jobs']['job-2']['decisions'] if item['id'] == first['id']], [first])
        self.assertEqual(len(final['jobs']['job-2']['decisions']), 2)
        self.assertEqual(len([item for item in final['attempts'] if item['job_id'] == 'job-2']), 2)

    def test_operations_stage_actual_tool_evidence_retry_and_scope_execution(self):
        key, run = self.operations_stage()
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.open_run(key, run, job='')
        self.wait("document.querySelector('#ees-work-panel.ew-vd')")
        original = deepcopy(next(a for a in run['attempts'] if a['job_id'] == 'job-3'))
        # 2026-12-01 (design mock 24 revision 2): what a tool job ran with and brought back (기록; 판정 근거 until
        # revision 4) is under its row, behind the one-line record of its last run. The row has 다시 실행 in the
        # place of what the tool does: the thing to do after a failure, quiet once the job has run.
        record, retry = '#stage-under-job-3 [data-action=stage_evidence][data-job-id=job-3]', '[data-stage-job=job-3] .ew-run-job-row .ew-run-act [data-action=stage_execute][data-job-id=job-3]'
        self.unfold_job('job-3')
        line = self.text('#stage-under-job-3 [data-job-record]')
        self.assertTrue(line.startswith('1차 실행 · '), line)
        self.assertIn(' · 실행 실패', line)
        self.assertEqual(self.text(record), '기록')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-evidence-job-3')"))
        self.click(record)
        self.wait("document.querySelector('#stage-under-job-3 #stage-evidence-job-3 [data-action=stage_tool][data-job-id=job-3]')")
        self.click('[data-action=stage_tool][data-job-id=job-3]')
        self.wait("document.querySelector('#stage-tool-job-3')")
        detail = self.text('#stage-tool-job-3')
        for expected in ('이번 배포 문서', '합성 원본 실행 3', '합성 지침: 반환된 문서 목록과 접근 결과를 기록합니다.', '실행 실패'):
            self.assertIn(expected, detail)
        self.assertNotIn('미승인', detail)
        self.stage_capture('operations-stage-tool-detail-1920')
        writes, calls = len(self.server.workspace_commands), len(self.bridge.calls)
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete', 'data': {'summary': '합성 두 번째 실행 결과'}}
        self.bridge.hold.clear(); self.bridge.started.clear()
        self.assertEqual([self.text(retry), self.read(retry, "hasAttribute('data-quiet')")], ['다시 실행', False])
        self.click(retry)
        self.assertTrue(self.bridge.started.wait(5))
        self.refresh()
        self.wait("document.querySelector('[data-stage-job=job-3] [data-decision-status]')?.innerText.trim() === '실행 중'")
        # While it runs nothing on the row can start it again: the button is off, in its place, and says 실행 중.
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-stage-job=job-3] [data-action=stage_execute]:not(:disabled)')"))
        self.assertEqual([self.text(retry), self.read(retry, 'disabled')], ['실행 중', True])
        self.stage_capture('operations-stage-tool-running-1920')
        self.bridge.hold.set()
        self.wait("document.querySelector('[data-stage-job=job-3] [data-decision-status]')?.innerText.trim() === '실행 완료'")
        business = [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
        self.assertEqual([(b['action'], b.get('job_id')) for b in business], [('execute_job', 'job-3')])
        self.assertEqual([entry['context']['job_id'] for entry in self.bridge.calls[calls:]], ['job-3'])
        after = self.state(run_id=run['id'])['run']
        attempts = [a for a in after['attempts'] if a['job_id'] == 'job-3']
        self.assertEqual(len(attempts), 2)
        self.assertEqual(next(a for a in attempts if a['id'] == original['id']), original)
        # The run folded nothing: the job is open as it was, and 다시 실행 is still in its place, quiet now that the
        # job ran. Nothing under the row runs.
        self.assertEqual(self.read('[data-stage-job=job-3]', 'dataset.expanded'), 'true')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-stage-job=job-3] .ew-run-job-row .ew-run-act button')].map(b=>[b.innerText.trim(),b.hasAttribute('data-quiet'),b.disabled])"), [['다시 실행', True, False]])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#stage-under-job-3 [data-action=stage_execute]')"))
        self.assertTrue(self.text('#stage-under-job-3 [data-job-record]').startswith('2차 실행 · '))
        if not self.browser.evaluate("!!document.querySelector('#stage-evidence-job-3')"):
            self.click(record)
        self.wait("document.querySelector('[data-stage-attempt][data-job-id=job-3]')")
        self.choose('[data-stage-attempt][data-job-id=job-3]', original['id'])
        self.wait("document.querySelector('#stage-evidence-job-3 .ew-attempt-caption')?.innerText.includes('이전 실행 결과')")
        self.click('[data-action=stage_tool][data-job-id=job-3]')
        self.assertIn('합성 원본 실행 3', self.text('#stage-tool-job-3'))
        self.assertNotIn('합성 두 번째 실행 결과', self.text('#stage-tool-job-3'))
        self.stage_capture('operations-stage-prior-tool-1920')
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 480, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === 480')
        self.stage_capture('operations-stage-prior-tool-480')
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait('innerWidth === 1920')
        writes, calls = len(self.server.workspace_commands), len(self.bridge.calls)
        # 모두 실행 in the run place of the stage's row runs the jobs of the stage that have not run (two here).
        scope = '.ew-run-stage[data-stage=stage] .ew-run-stage-row .ew-run-act[data-slot=run] [data-action=execute_scope][data-node-id=stage]'
        self.assertEqual(self.text(scope), '모두 실행')
        self.click(scope)
        self.wait("!document.querySelector('#ees-work-panel[aria-busy=true]')")
        # (found in review, 2026-12-07) once pressed 모두 실행 is gone from its place (the run of the stage stands there,
        # off): the focus is on the name of that stage, not lost to the page.
        self.wait("!document.querySelector('" + scope + "') && document.activeElement?.matches?.('.ew-run-stage[data-stage=stage] .ew-run-stage-toggle')")
        business = [body for body in self.server.workspace_commands[writes:] if body.get('action') != 'save_ui']
        self.assertEqual([(b['action'], b.get('node_id')) for b in business], [('execute_scope', 'stage')])
        for _ in range(3):
            asyncio.run(self.server.workflow.operations.process_once())
        self.assertEqual([entry['context']['job_id'] for entry in self.bridge.calls[calls:]], ['job-10', 'job-11'])
        final = self.state(run_id=run['id'])['run']
        self.assertEqual(len([a for a in final['attempts'] if a['job_id'] == 'job-0']), 1)
        self.assertEqual(final['jobs']['job-2']['decisions'], [])
        self.refresh()
        self.stage_capture('operations-stage-executed-1920')

    def preview_inputs(self, run, values, job='job-0'):
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        payload = {'proposal_kind': 'inputs', 'workflow_id': run['workflow_id'], 'run_id': run['id'], 'job_id': job,
            'base_revision': run['revision'], 'context_id': reference['context_id'], 'proposal': values}
        result = self.browser.evaluate("window.__eesNativeWorkV1.propose('existing-chat'," + json.dumps(payload, ensure_ascii=False) + ")")
        self.assertTrue(result['ok'], result)
        self.wait("document.querySelector('.ew-input-proposal-bar [data-action=apply_input_proposal]')")

    def input_tabs_roundtrip(self):
        self.click('[data-action=tab][data-tab=history]')
        self.wait("document.querySelector('[data-action=tab][data-tab=history][aria-pressed=true]')")
        self.click('[data-action=tab][data-tab=current]')
        self.wait("document.querySelector('[data-action=tab][data-tab=current][aria-pressed=true]')")

    def assert_only_selection_remembered(self, start):
        # Tab changes legitimately persist private navigation after 400 ms.
        # Every business mutation remains forbidden, including input saves.
        for body in self.server.workspace_commands[start:]:
            self.assertEqual(body.get('action'), 'save_ui', body)
            self.assertEqual(set(body), {'action', 'expected_revision', 'request_id', 'state'}, body)
            self.assertEqual(set(body['state']), {'selection'}, body)
            self.assertIsInstance(body['state']['selection'], dict, body)

    def applied_inputs_evidence(self, hint, fields, label):
        self.assertEqual(self.text('.ew-input-proposal-applied'), '저장 전')
        self.assertEqual(self.text('.ew-input-applied-bar > p'), hint)
        self.assertEqual(self.text('.ew-input-applied-bar [data-action=discard_inputs]'), '최신 값으로 돌아가기')
        self.assertEqual(self.text('.ew-input-applied-bar [data-action=save_inputs]'), '입력 저장')
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ees-work-inputs .ew-input-proposal-source')].map(e=>e.textContent)"), ['도우미'] * fields)
        self.browser.evaluate("document.querySelector('.ew-input-proposal-applied').scrollIntoView({block:'center',inline:'nearest'})")
        observed = self.browser.evaluate("""(() => {
            const panel=document.querySelector('#ees-work-panel'),bar=document.querySelector('.ew-input-applied-bar'),badge=document.querySelector('.ew-input-proposal-applied'),hint=bar.querySelector('p'),hintStyle=getComputedStyle(hint);
            const box=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,color:s.color,background:s.backgroundColor};};
            return {width:innerWidth,bar:{...box(bar),gap:getComputedStyle(bar).gap},badge:box(badge),
                hint:{...box(hint),text:hint.textContent,wordBreak:hintStyle.wordBreak,overflowWrap:hintStyle.overflowWrap,fontSize:hintStyle.fontSize,lineHeight:hintStyle.lineHeight},
                buttons:[...bar.querySelectorAll('button')].map(e=>({text:e.textContent,...box(e)})),overflow:panel.scrollWidth-panel.clientWidth};
        })()""")
        self.assertLessEqual(observed['overflow'], 1, observed)
        self.assertEqual(observed['bar']['background'], 'rgb(255, 255, 255)', observed)
        self.assertEqual(observed['bar']['gap'], '10px', observed)
        self.assertEqual(observed['hint']['wordBreak'], 'keep-all', observed)
        self.assertEqual(observed['hint']['overflowWrap'], 'normal', observed)
        self.assertEqual(observed['hint']['color'], 'rgb(94, 101, 115)', observed)
        self.assertEqual(observed['hint']['fontSize'], '12px', observed)
        self.assertEqual(observed['hint']['lineHeight'], '18px', observed)
        self.assertGreater(observed['badge']['height'], 0, observed)
        self.assertGreaterEqual(observed['badge']['top'], 0, observed)
        self.assertLessEqual(observed['badge']['bottom'], observed['bar']['top'], observed)
        self.assertNotIn(observed['badge']['background'], ('rgba(0, 0, 0, 0)', 'transparent'), observed)
        for button in observed['buttons']:
            self.assertAlmostEqual(button['height'], 34, delta=1, msg=observed)
            self.assertGreaterEqual(button['left'], observed['bar']['left'] - 1, observed)
            self.assertLessEqual(button['right'], observed['bar']['right'] + 1, observed)
            self.assertGreaterEqual(button['top'], observed['bar']['top'] - 1, observed)
            self.assertLessEqual(button['bottom'], observed['bar']['bottom'] + 1, observed)
        self.wait("!document.querySelector('[data-ees-motion=opening],[data-ees-motion=closing]')")
        directory = self.screenshot(label)
        (directory / (label + '.json')).write_text(json.dumps(observed, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    def test_e2_input_proposal_tabs_discard_scope_and_a4a_at_480_and_1366(self):
        fields = [{'id': 'note', 'name': '자료 메모', 'type': 'text', 'scope': 'run'}]
        for mode, hint in (('human', '저장해야 확인할 수 있습니다'), ('tool', '저장해야 실행할 수 있습니다')):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            key = self.author(name='입력 제안 보존 ' + mode, fields=fields, mode=mode,
                block='human_confirm' if mode == 'human' else 'values', jobs=2)
            run = self.start(key, inputs={'note': '서버에 저장된 값'}); self.open_run(key, run)
            before = deepcopy(self.state(run_id=run['id'])['run'])
            for width in (1366, 480):
                self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
                self.wait('innerWidth === ' + str(width))
                writes = len(self.server.workspace_commands)
                self.preview_inputs(run, {'note': '도우미가 제안한 값'})
                self.input_tabs_roundtrip()
                self.assertTrue(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-bar [data-action=apply_input_proposal]')"))
                self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '서버에 저장된 값')
                self.click('[data-action=apply_input_proposal]')
                self.wait("document.querySelector('[data-work-input][name=note]')?.value === '도우미가 제안한 값'")
                self.input_tabs_roundtrip()
                self.applied_inputs_evidence(hint, 1, 'e2-a4a-' + mode + '-' + str(width))
                self.click('.ew-input-applied-bar [data-action=discard_inputs]')
                self.wait("document.querySelector('[data-work-input][name=note]')?.value === '서버에 저장된 값'")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
                self.assert_only_selection_remembered(writes)
                self.assertEqual(self.state(run_id=run['id'])['run'], before)
            if mode == 'human':
                writes = len(self.server.workspace_commands)
                self.preview_inputs(run, {'note': '서버에 저장된 값'})
                self.click('[data-action=apply_input_proposal]')
                self.wait("!document.querySelector('.ew-input-proposal-bar')")
                self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '서버에 저장된 값')
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
                self.preview_inputs(run, {'note': '먼저 반영한 제안 A'})
                self.click('[data-action=apply_input_proposal]')
                self.wait("document.querySelector('[data-work-input][name=note]')?.value === '먼저 반영한 제안 A'")
                self.preview_inputs(run, {'note': '나중에 받은 제안 B'})
                self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '먼저 반영한 제안 A')
                self.assertEqual(self.text('.ew-input-proposal-source'), '도우미')
                self.click('[data-action=discard_input_proposal]')
                self.wait("!document.querySelector('.ew-input-proposal-bar')")
                self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '먼저 반영한 제안 A')
                self.assertEqual(self.text('.ew-input-proposal-source'), '도우미')
                self.assertEqual(self.text('.ew-input-proposal-applied'), '저장 전')
                self.assertEqual(self.text('.ew-input-applied-bar > p'), hint)
                self.assertEqual(self.text('.ew-input-applied-bar [data-action=save_inputs]'), '입력 저장')
                self.click('.ew-input-applied-bar [data-action=discard_inputs]')
                self.wait("document.querySelector('[data-work-input][name=note]')?.value === '서버에 저장된 값'")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
                self.assert_only_selection_remembered(writes)
                self.assertEqual(self.state(run_id=run['id'])['run'], before)
            # Scope changes clear both pending proposals and applied provenance.
            for applied in (False, True):
                self.preview_inputs(run, {'note': '다른 작업으로 가기 전 제안'})
                if applied:
                    self.click('[data-action=apply_input_proposal]')
                self.back_to_procedure(); self.open_stage_job('job-1')
                self.wait("document.querySelector('#ees-work-panel h2')?.textContent === '합성 작업 1'")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
                self.back_to_procedure(); self.open_stage_job('job-0')
                self.wait("document.querySelector('#ees-work-panel h2')?.textContent === '합성 작업 0'")
                self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
            self.assertEqual(self.state(run_id=run['id'])['run'], before)

            self.preview_inputs(run, {'note': '명시적으로 저장할 제안'})
            self.click('[data-action=apply_input_proposal]')
            self.wait("document.querySelector('.ew-input-applied-bar [data-action=save_inputs]')")
            writes = len(self.server.workspace_commands)
            self.click('.ew-input-applied-bar [data-action=save_inputs]')
            self.wait("document.querySelector('#ees-work-inputs[data-settings=false]')?.dataset.revision === " + json.dumps(str(before['revision'] + 1)))
            saved = deepcopy(self.state(run_id=run['id'])['run'])
            self.assertEqual(saved['inputs']['note'], '명시적으로 저장할 제안')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
            commands = self.server.workspace_commands[writes:]
            business = [body for body in commands if body.get('action') != 'save_ui']
            self.assertEqual([body.get('action') for body in business], ['save_inputs'], commands)
            self.assertEqual(business[0]['inputs'], {'note': '명시적으로 저장할 제안'})
            self.assertEqual(business[0]['expected_revision'], before['revision'])
            writes = len(self.server.workspace_commands)
            self.fill('[data-work-input][name=note]', '저장 뒤 직접 작성한 개인 초안')
            self.input_tabs_roundtrip()
            self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '저장 뒤 직접 작성한 개인 초안')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
            self.assertEqual(self.text('#ees-work-inputs [data-action=save_inputs]'), '입력 저장')
            self.assert_only_selection_remembered(writes)
            self.assertEqual(self.state(run_id=run['id'])['run'], saved)

    def test_e2_settings_tab_proposal_uses_run_draft_and_allows_separate_settings_save(self):
        key = self.author(name='업무 설정과 진행 건 제안 분리', jobs=1, fields=[
            {'id': 'note', 'name': '이번 메모', 'type': 'text', 'scope': 'run'},
            {'id': 'kept', 'name': '보존할 메모', 'type': 'text', 'scope': 'run'},
            {'id': 'setting', 'name': '공통 설정', 'type': 'text', 'scope': 'workflow'}])
        self.command('save_settings', workflow_id=key, values={'setting': '저장된 업무 설정'})
        run = self.start(key, inputs={'note': '저장된 진행 건 입력', 'kept': '저장된 보존 값'})
        self.open_run(key, run)
        before = deepcopy(self.state(run_id=run['id'])['run'])
        self.fill('[data-work-input][name=note]', '직접 작성한 진행 건 초안')
        self.fill('[data-work-input][name=kept]', '제안이 바꾸지 않을 개인 초안')
        self.click('[data-action=tab][data-tab=settings]')
        self.wait("document.querySelector('[data-work-input][name=setting]')?.value === '저장된 업무 설정'")

        def propose_on_settings(value):
            reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
            payload = {'proposal_kind': 'inputs', 'workflow_id': key, 'run_id': run['id'], 'job_id': 'job-0',
                'base_revision': run['revision'], 'context_id': reference['context_id'], 'proposal': {'note': value}}
            result = self.browser.evaluate("window.__eesNativeWorkV1.propose('existing-chat'," + json.dumps(payload, ensure_ascii=False) + ")")
            self.assertTrue(result['ok'], result)
            self.assertFalse(result['saved'], result)
            self.assertEqual(self.read('[data-work-input][name=setting]', 'value'), '저장된 업무 설정')

        writes = len(self.server.workspace_commands)
        propose_on_settings('업무 설정에서 받은 진행 건 제안')
        self.click('[data-action=tab][data-tab=current]')
        self.wait("document.querySelector('.ew-input-proposal-bar [data-action=apply_input_proposal]')")
        self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '직접 작성한 진행 건 초안')
        self.click('[data-action=apply_input_proposal]')
        self.wait("document.querySelector('[data-work-input][name=note]')?.value === '업무 설정에서 받은 진행 건 제안'")
        self.assertEqual(self.read('[data-work-input][name=kept]', 'value'), '제안이 바꾸지 않을 개인 초안')
        self.assertEqual(self.text('.ew-input-proposal-applied'), '저장 전')
        self.assertEqual(self.state(run_id=run['id'])['run'], before)
        self.assert_only_selection_remembered(writes)
        self.click('.ew-input-applied-bar [data-action=discard_inputs]')
        self.wait("document.querySelector('[data-work-input][name=note]')?.value === '저장된 진행 건 입력'")

        writes = len(self.server.workspace_commands)
        self.preview_inputs(run, {'note': '첫 번째 입력 제안', 'kept': '두 번째 입력 제안'})
        self.click('[data-action=apply_input_proposal]')
        self.wait("document.querySelectorAll('.ew-input-proposal-source').length === 2")
        self.click('[data-work-input][name=note]'); self.key('a', 65, 2)
        edited = '첫 값을 직접 고침'
        self.browser.call('Input.insertText', {'text': edited})
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-work-input][name=note]').closest('.ew-input-row').querySelector('.ew-input-proposal-source')"))
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-work-input][name=kept]').closest('.ew-input-row').querySelector('.ew-input-proposal-source')"))
        self.assertEqual(self.read('[data-work-input][name=kept]', 'value'), '두 번째 입력 제안')
        self.assertEqual(self.browser.evaluate("({name:document.activeElement.name,value:document.activeElement.value,start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd})"),
            {'name': 'note', 'value': edited, 'start': len(edited), 'end': len(edited)})
        self.assertEqual(self.text('.ew-input-proposal-applied'), '저장 전')
        self.assertEqual(self.text('.ew-input-applied-bar > p'), '저장해야 확인할 수 있습니다')
        self.fill('[data-work-input][name=note]', '첫 번째 입력 제안')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-work-input][name=note]').closest('.ew-input-row').querySelector('.ew-input-proposal-source')"))
        self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '첫 번째 입력 제안')
        self.assertTrue(self.browser.evaluate("!!document.querySelector('[data-work-input][name=kept]').closest('.ew-input-row').querySelector('.ew-input-proposal-source')"))
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.state(run_id=run['id'])['run'], before)
        self.click('.ew-input-applied-bar [data-action=discard_inputs]')
        self.wait("document.querySelector('[data-work-input][name=note]')?.value === '저장된 진행 건 입력'")

        self.preview_inputs(run, {'note': '첫 번째 입력 제안', 'kept': '두 번째 입력 제안'})
        self.click('[data-action=apply_input_proposal]')
        self.wait("document.querySelectorAll('.ew-input-proposal-source').length === 2")
        self.fill('[data-work-input][name=note]', '저장된 진행 건 입력')
        self.fill('[data-work-input][name=kept]', '저장된 보존 값')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-source,.ew-input-proposal-applied,.ew-input-applied-bar')"))
        self.fill('[data-work-input][name=note]', '모든 제안을 지운 뒤 직접 작성')
        self.assertEqual(self.read('[data-work-input][name=note]', 'value'), '모든 제안을 지운 뒤 직접 작성')
        self.assertEqual(self.read('[data-work-input][name=kept]', 'value'), '저장된 보존 값')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-source,.ew-input-proposal-applied,.ew-input-applied-bar')"))
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.state(run_id=run['id'])['run'], before)
        self.fill('[data-work-input][name=note]', '저장된 진행 건 입력')

        self.click('[data-action=tab][data-tab=settings]')
        self.wait("document.querySelector('[data-work-input][name=setting]')?.value === '저장된 업무 설정'")
        writes = len(self.server.workspace_commands)
        propose_on_settings('아직 반영하지 않은 다음 제안')
        self.fill('[data-work-input][name=setting]', '별도로 저장한 업무 설정')
        self.assertEqual(self.text('[data-action=save_inputs]'), '설정 저장')
        self.click('[data-action=save_inputs]')
        self.wait("document.querySelector('#ees-work-inputs[data-settings=true]')?.dataset.revision === '2'")
        saved = self.state(workflow_id=key, run_id=run['id'])
        # workspace_state returns raw scope rows under workflow.settings;
        # the launcher's top-level settings object is a client normalization.
        setting = next(item for item in saved['workflow']['settings'] if item['factory_id'] == '')
        self.assertEqual(setting['values']['setting'], '별도로 저장한 업무 설정')
        self.assertEqual(setting['revision'], 2)
        self.assertEqual(saved['run']['inputs'], before['inputs'])
        self.assertEqual(saved['run']['attempts'], before['attempts'])
        # The real server invalidates the effective work snapshot when a shared
        # input changes. Do not bypass that revision's existing stale protection.
        self.assertEqual(saved['run']['revision'], before['revision'] + 1)
        commands = self.server.workspace_commands[writes:]
        business = [body for body in commands if body.get('action') != 'save_ui']
        self.assertEqual([body.get('action') for body in business], ['save_settings'], commands)
        self.assertEqual(business[0]['values'], {'setting': '별도로 저장한 업무 설정'})
        self.assertEqual(business[0]['expected_revision'], 1)
        self.assertNotIn('inputs', business[0])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-error[role=alert]')"))

    def test_e2_pending_input_proposal_reports_blocked_result_confirmation_without_call(self):
        self.shared_fixture()
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete',
            'items': [{'id': 'DOC-1', 'title': '합성 운영 문서', 'url': 'https://example.invalid/doc-1'}]}
        key = self.shared_workflow(jobs=1)
        run = self.execute(self.start(key, inputs={'query': '원래 찾을 말'})); self.open_run(key, run)
        self.wait("document.querySelector('[data-action=confirm_list]')")
        self.preview_inputs(run, {'query': '새로 제안한 찾을 말'})
        before = deepcopy(self.state(run_id=run['id'])['run'])
        writes = len(self.server.workspace_commands); calls = len(self.bridge.calls)
        self.click('[data-action=confirm_list]')
        self.wait("document.querySelector('#ees-work-panel [role=alert]')?.textContent.includes('업무 도우미 입력 제안을 먼저 반영하거나 버려 주세요.')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog')"))
        self.assert_only_selection_remembered(writes)
        self.assertEqual(len(self.bridge.calls), calls)
        self.assertEqual(self.state(run_id=run['id'])['run'], before)
        self.screenshot('e2-pending-proposal-blocked-confirmation')

    def execute(self, run, job='job-0'):
        result = asyncio.run(self.server.workflow.operations.command(self.server.user,
            {'action': 'execute_job', 'run_id': run['id'], 'job_id': job,
             'expected_revision': run['revision'], 'request_id': str(uuid4())}))
        self.assertTrue(result['ok'], result)
        return self.state(run_id=run['id'])['run']

    def shared_fixture(self):
        """Synthetic installed metadata/transport; real approvals, registry and runs."""
        native = importlib.import_module(self.backend.__package__ + '.ees_workflow_native')
        source = (Path(__file__).resolve().parents[1] / 'agent-pack/skills/confluence-read/scripts/confluence_tool.py').read_text(encoding='utf-8')
        self.shared_reference = {'tool_id': 'synthetic-installed-confluence', 'revision': 0,
            'content_hash': native.MANAGED_READ_SOURCE_HASHES['confluence'], 'schema_hash': 'b' * 64,
            'config_hash': 'c' * 64, 'environment': 'd' * 64}
        self.shared_member = True
        self.shared_group = {'id': 'shared-readers', 'name': '조회 팀'}
        self.server.workflow.group_lookup = lambda _: [self.shared_group] if self.shared_member else []
        self.server.workflow.group_list_lookup = lambda: [self.shared_group]
        schemas = {
            'search_pages': {'type': 'object', 'properties': {'query': {'type': 'string'},
                'space_key': {'type': 'string', 'default': ''}, 'limit': {'type': 'integer', 'default': 5}}, 'required': ['query']},
            'get_page': {'type': 'object', 'properties': {'page_id': {'type': 'string'}}, 'required': ['page_id']}}

        async def managed():
            return [{'id': self.shared_reference['tool_id'], 'content': source}]

        async def inspect(actor, tool_id, function):
            reference = {**self.shared_reference, 'function': function}
            with self.server.workflow._db() as db:
                approval = db.execute('SELECT reference,state,revision FROM native_approvals WHERE tool_id=? AND function=?', (tool_id, function)).fetchone()
            reference['revision'] = approval['revision'] if approval else 0
            allowed = bool(approval and approval['state'] == 'allowed' and json.loads(approval['reference']) == reference)
            return {'reference': reference, 'schema': deepcopy(schemas[function]), 'state': 'allowed' if allowed else 'approval_required'}

        self.bridge.managed_tools, self.bridge.inspect = managed, inspect
        self.bridge.store_approval = lambda db, actor, reference, evidence: native.NativeBridge.store_approval(self.bridge, db, actor, reference, evidence)
        self.review_shared()

    def review_shared(self):
        registry = self.server.workflow.shared_tools
        item = next(item for item in asyncio.run(registry.list(self.server.user)) if item['id'] == 'managed-search_pages')
        result = asyncio.run(registry.command(self.server.user, {
            'action': 'shared_tool_review', 'expected_revision': item['revision'], 'request_id': str(uuid4()),
            'shared_tool_id': item['id'], 'reference': item['observed_reference'],
            'group_ids': ['shared-readers'], 'responsible_user_id': self.server.user['id'],
            'evidence': '합성 설치 원본의 입력과 결과 및 연결 설정을 확인했습니다.'}))
        self.assertTrue(result['ok'], result)

    def shared_workflow(self, *, jobs=2, shared=True):
        key = self.author(name='공용 찾기 실행 명세 검증' if shared else '이전 방식 부분 결과 검증', jobs=jobs)
        workflow = self.state(workflow_id=key)['workflow']
        definition = deepcopy(workflow['draft'])
        job = definition['nodes']['job-0']
        job.update(mode='tool', result_block='list_confirm', human_confirmation=True,
            assignee={'kind': 'user', 'id': self.server.user['id']},
            inputs=[{'id': 'query', 'name': '찾을 말', 'type': 'text', 'scope': 'run', 'required': True}],
            argument_bindings={'query': {'input': 'query'}})
        if shared:
            job['shared_tool_id'] = 'managed-search_pages'
        else:
            job['tool_reference'] = {'tool_id': 'synthetic-read', 'function': 'jira_dashboard', 'revision': 1,
                'content_hash': 'a' * 64, 'schema_hash': 'b' * 64}
        if jobs > 1:
            definition['nodes']['job-1']['deps'] = ['job-0']
        revision = workflow['revision']
        self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition)
        checked = self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        self.assertEqual(checked['validation']['errors'], [], checked)
        self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1)
        return key

    def test_shared_runtime_normal_partial_confirmation_next_job_and_close_evidence(self):
        self.shared_fixture()
        # One flow proves the same explicit-human boundary for both read paths.
        for shared in (True, False):
            with self.subTest(shared=shared):
                self.bridge.result = {'status': 'succeeded', 'completeness': 'partial', 'scope': 'single_page',
                    'items': [{'id': 'DOC-1', 'title': '합성 운영 안내', 'url': 'https://example.invalid/doc-1'}]}
                key = self.shared_workflow(shared=shared)
                run = self.start(key, inputs={'query': '운영 안내'}); self.open_run(key, run)
                if shared:
                    self.assertIn('Confluence 페이지 찾기 · 회차 v1', self.text('.ew-shared-runtime'))
                    self.assertNotIn('개인 PAT', self.text('.ew-shared-runtime'))
                    self.assertFalse(self.read('[data-action=execute]', 'disabled'))
                    self.screenshot('shared-runtime-normal')
                self.click('[data-action=execute]')
                self.wait("document.querySelector('.ew-list-confirm')?.innerText.includes('DOC-1')")
                before = self.state(run_id=run['id'])['run']
                self.assertEqual(before['jobs']['job-0']['status'], 'partial')
                self.assertFalse(before['jobs']['job-0'].get('partial_confirmed'))
                if shared:
                    self.assertIn('찾은 문서 앞쪽 1건', self.text('#ees-work-panel'))
                    self.assertIn('더 있을 수 있습니다. 필요한 문서를 골라 확정하면 다음 작업으로 넘어갑니다.', self.text('#ees-work-panel'))
                    self.screenshot('shared-runtime-partial-before-confirm')
                denied = asyncio.run(self.server.workflow.workspace_command(self.server.user, {
                    'action': 'human_confirm', 'run_id': run['id'], 'job_id': 'job-1',
                    'expected_revision': before['revision'], 'request_id': str(uuid4())}))
                self.assertFalse(denied['ok'], denied)
                self.assertEqual(self.state(run_id=run['id'])['run']['revision'], before['revision'])
                self.click('[data-action=confirm_list]')
                self.fill('#ees-list-confirm-reason', '받은 범위의 문서를 직접 확인했습니다.')
                self.click('[data-dialog-confirm]')
                self.wait("document.querySelector('.ew-list-confirm')?.innerText.includes('사람 확정 기록 있음')")
                confirmed = self.state(run_id=run['id'])['run']
                self.assertEqual(confirmed['jobs']['job-0']['status'], 'partial')
                self.assertTrue(confirmed['jobs']['job-0']['partial_confirmed'])
                self.back_to_procedure(); self.open_stage_job('job-1')
                self.wait("document.querySelector('#ees-work-panel h2')?.textContent === '합성 작업 1'")
                self.assertIn('부분 결과에서 시작함', self.text('#ees-work-panel'))
                self.click('[data-action=confirm]'); self.click('[data-dialog-confirm]')
                self.wait("document.querySelector('#ees-work-panel .ew-work-heading .ew-status')?.dataset.status === 'completed'")
                self.click('[data-action=tab][data-tab=history]')
                self.click('.ew-history summary')
                self.assertIn('부분 결과에서 시작함', self.text('.ew-history'))
                if shared:
                    self.screenshot('shared-runtime-partial-next-history')
                self.back_to_procedure(); self.open_run_details(); self.click('[data-action=close_run]')
                self.click('[data-dialog-confirm]')
                self.wait("document.querySelector('#ees-work-panel')?.innerText.includes('읽기 전용')")
                closed = self.state(run_id=run['id'])['run']
                self.assertEqual(closed['status'], 'completed')
                self.assertEqual([item['job_id'] for item in closed['closure_summary']['partial_jobs']], ['job-0'])
                self.assertIn('부분 결과', self.text('#ees-work-panel'))
                if shared:
                    self.screenshot('shared-runtime-partial-closed')

    def test_shared_search_zero_rows_and_zero_selection_each_complete_once(self):
        self.shared_fixture()
        for empty in (True, False):
            with self.subTest(empty=empty):
                self.bridge.result = {'status': 'succeeded', 'completeness': 'empty' if empty else 'partial',
                    'scope': 'single_page', 'items': [] if empty else [
                        {'id': 'DOC-1', 'title': '조건과 다른 합성 문서', 'url': 'https://example.invalid/doc-1'}]}
                key = self.shared_workflow(jobs=1)
                run = self.execute(self.start(key, inputs={'query': '운영 안내'})); self.open_run(key, run)
                if empty:
                    self.assertIn('결과 없음', self.text('#ees-work-panel'))
                    self.assertIn('찾은 문서가 없습니다.', self.text('#ees-work-panel'))
                    self.assertNotIn('완결성 · 한 쪽', self.text('#ees-work-panel'))
                    self.assertNotIn('이번 검색에서 받은 페이지 목록입니다.', self.text('#ees-work-panel'))
                    self.assertEqual(self.text('[data-action=confirm_list]'), '찾은 문서 없음 확인')
                    self.screenshot('shared-runtime-zero-rows')
                else:
                    self.click('[data-list-include][data-item-id=DOC-1]')
                self.assertFalse(self.read('[data-action=confirm_list]', 'disabled'))
                original = deepcopy(self.state(run_id=run['id'])['run']['attempts'][0]['result'])
                self.click('[data-action=confirm_list]')
                if not empty:
                    self.assertIn('맞는 문서가 없는 것으로 확정할까요?', self.text('#ees-work-dialog'))
                    self.assertEqual(self.browser.evaluate('document.querySelectorAll("#ees-work-dialog [data-dialog-confirm]").length'), 1)
                    self.assertFalse(self.browser.evaluate('!!document.querySelector("#ees-list-confirm-reason")'))
                    self.screenshot('shared-runtime-zero-selection-question')
                    self.click('[data-dialog-confirm]')
                self.wait("document.querySelector('#ees-work-panel .ew-work-heading .ew-status')?.dataset.status === 'completed'")
                # Acceptance is immediate; the C3 exit may finish after the
                # service has already returned its completed business state.
                self.wait('!document.querySelector("#ees-work-dialog")')
                saved = self.state(run_id=run['id'])['run']
                self.assertEqual(saved['jobs']['job-0']['status'], 'completed')
                self.assertEqual(saved['attempts'][0]['result'], original)
                note = '0건 확인' if empty else '맞는 문서 없음 · 0개 선택'
                self.assertIn(note, json.dumps(saved['jobs']['job-0'], ensure_ascii=False))
                sent = [body for body in self.server.workspace_commands if body.get('action') == 'confirm_list' and body.get('run_id') == run['id']]
                self.assertEqual(len(sent), 1)
                self.screenshot('shared-runtime-zero-confirmed' if empty else 'shared-runtime-zero-selection-confirmed')

    def test_upgraded_shared_run_accepts_new_version_and_executes_from_stage(self):
        self.shared_fixture()
        key = self.shared_workflow(jobs=1)
        run = self.start(key, inputs={'query': '운영 안내'})
        self.shared_reference['config_hash'] = 'e' * 64
        self.review_shared()
        self.server.workflow.install_confluence_guide()
        operations = asyncio.run(self.server.workflow.operations.state(self.server.user, 'EMS', run['id']))
        self.assertEqual(operations['shared_tools'], [])

        self.open_run(key, run)
        self.wait("document.querySelector('[data-action=shared_accept_version]')?.dataset.version === '2'")
        self.assertTrue(self.read('[data-action=execute]', 'disabled'))
        self.click('[data-action=shared_accept_version]')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-shared-runtime')?.innerText.includes('회차 v2')")

        self.open_run(key, run, job='')
        self.unfold_stage('stage')
        # 2026-12-01 (design mock 24 revision 2): a stage with one job to run has no 모두 실행 of its own (that is for
        # two or more jobs that have not run); the job's row has 실행, and the accepted version leaves it on.
        job = '.ew-run-stage[data-stage=stage] [data-stage-job=job-0] .ew-run-act .ew-vd-run[data-action=stage_execute][data-job-id=job-0]'
        self.wait("document.querySelector(" + json.dumps(job) + ")?.disabled === false")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel [data-action=execute_scope]')"))
        self.assertEqual(self.text(job), '실행')
        self.click(job)
        self.assertTrue(self.bridge.started.wait(5))
        self.assertEqual([call['context']['job_id'] for call in self.bridge.calls], ['job-0'])

    def test_shared_runtime_group_review_version_and_running_gates(self):
        self.shared_fixture()
        key = self.shared_workflow(jobs=1)
        run = self.start(key, inputs={'query': '운영 안내'}); self.open_run(key, run)
        self.shared_member = False
        self.refresh()
        self.wait("document.querySelector('.ew-shared-runtime')?.innerText.includes('보기 전용')")
        self.assertIn('이 도구로 실행할 수 있는 사람 · 조회 팀', self.text('#ees-work-panel'))
        self.assertIn('지금 담당 · ' + self.server.user['name'], self.text('#ees-work-panel'))
        self.assertFalse(self.browser.evaluate('!!document.querySelector("[data-action=execute]")'))
        self.assertTrue(self.read('[data-work-input][name=query]', 'disabled'))
        self.screenshot('shared-runtime-outside-group')
        self.shared_member = True
        self.shared_reference['config_hash'] = 'e' * 64
        self.refresh()
        self.wait("document.querySelector('.ew-shared-runtime')?.innerText.includes('관리자에게 입력·결과와 연결 설정 확인을 요청하세요.')")
        self.assertTrue(self.read('[data-action=execute]', 'disabled'))
        self.assertFalse(self.browser.evaluate('!!document.querySelector("[data-action=shared_accept_version]")'))
        self.screenshot('shared-runtime-review-required')
        self.review_shared(); self.refresh()
        self.wait("document.querySelector('[data-action=shared_accept_version]')?.innerText === 'v2 버전으로 계속하기'")
        self.assertIn('회차 시작 뒤 도구가 v1에서 v2 버전으로 바뀌었습니다. 이 회차를 새 버전으로 계속할지 고르세요.', self.text('.ew-shared-runtime'))
        self.assertTrue(self.read('[data-action=execute]', 'disabled'))
        self.screenshot('shared-runtime-version-changed')
        # Queue the production coordinator without starting its worker. A queued
        # automatic round is not stopped, even though no J is running yet.
        current = self.state(run_id=run['id'])['run']
        queued = asyncio.run(self.server.workflow.operations.command(self.server.user, {
            'action': 'execute_scope', 'run_id': run['id'], 'node_id': 'stage',
            'expected_revision': current['revision'], 'request_id': str(uuid4())}))
        self.assertTrue(queued['ok'], queued)
        self.refresh()
        self.wait("!document.querySelector('[data-action=shared_accept_version]')")
        self.screenshot('shared-runtime-automatic-version-hidden')
        # The real worker stops on the version conflict; no read is dispatched.
        asyncio.run(self.server.workflow.operations.process_once())
        with self.server.workflow._db() as db:
            stopped = db.execute('SELECT status FROM work_scope_runs WHERE id=?', (queued['scope']['id'],)).fetchone()[0]
        self.assertEqual(stopped, 'blocked')
        self.assertEqual(self.bridge.calls, [])
        self.refresh()
        self.wait("document.querySelector('[data-action=shared_accept_version]')?.innerText === 'v2 버전으로 계속하기'")
        self.click('[data-action=shared_accept_version]'); self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-shared-runtime')?.innerText.includes('회차 v2')")
        self.bridge.hold.clear(); self.bridge.started.clear()
        self.click('[data-action=execute]')
        self.assertTrue(self.bridge.started.wait(5))
        self.shared_reference['config_hash'] = 'f' * 64
        self.review_shared(); self.refresh()
        self.wait("document.querySelector('#ees-work-panel .ew-work-heading .ew-status')?.dataset.status === 'running'")
        self.assertFalse(self.browser.evaluate('!!document.querySelector("[data-action=shared_accept_version]")'))
        self.screenshot('shared-runtime-running-version-hidden')
        self.bridge.hold.set()
        self.wait("document.querySelector('#ees-work-panel .ew-work-heading .ew-status')?.dataset.status !== 'running'")

    def test_pending_item_choices_survive_reload_before_atomic_confirmation(self):
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete', 'items': [
            {'id': 'ONE', 'name': '합성 항목 1', 'ai_suggestion': 'completed'},
            {'id': 'TWO', 'name': '합성 항목 2', 'required': False}]}
        key = self.author(mode='tool', block='item_verdict', jobs=1)
        run = self.execute(self.start(key)); self.open_run(key, run)
        self.assertTrue(self.read('[data-action=confirm_verdicts]', 'disabled'))
        self.choose('[data-item-verdict][data-item-id=ONE]', 'completed')
        self.assertTrue(self.read('[data-action=confirm_verdicts]', 'disabled'))
        self.choose('[data-item-verdict][data-item-id=TWO]', 'unknown')
        self.wait("!document.querySelector('[data-action=confirm_verdicts]')?.disabled")
        import time
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            drafts = self.state()['ui_state']['state'].get('selection', {}).get('verdict_drafts', {})
            if any(value.get('TWO', {}).get('verdict') == 'unknown' for value in drafts.values()):
                break
            time.sleep(.025)
        else:
            self.fail('Pending choices were not persisted before reload')
        self.assertEqual(self.state(run_id=run['id'])['run']['jobs']['job-0']['decisions'], [])
        self.navigate('/c/existing-chat'); self.wait("document.querySelector('[data-item-verdict][data-item-id=TWO]')?.value==='unknown'")
        self.assertEqual(self.read('[data-item-verdict][data-item-id=ONE]', 'value'), 'completed')
        self.click('[data-action=confirm_verdicts]'); self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-result-items')?.innerText.includes('모든 항목의 판정이 확정')")
        saved = self.state(run_id=run['id'])['run']['jobs']['job-0']
        self.assertEqual({d['item_id']: d['verdict'] for d in saved['decisions']}, {'ONE': 'completed', 'TWO': 'unknown'})
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-confirmed-verdict').length"), 2)
        self.screenshot('figma-r3-pending-and-final-verdicts')

    def test_checklist_criterion_and_tool_evidence_are_distinct_in_native_panel(self):
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete', 'items': [
            {'id': 'QUEUE', 'name': '대기열 감소', 'status': 'failed', 'criterion': '조회한 대기열이 감소함',
             'evidence': [{'name': '합성 대기열 조회', 'tool_id': 'synthetic-read', 'status': 'succeeded',
                           'action': '현재 대기열 조회', 'success_criterion': '응답에 건수 포함', 'result': '100 → 120'}]}]}
        key = self.author(mode='tool', block='checklist', jobs=1)
        run = self.execute(self.start(key)); self.open_run(key, run)
        self.assertEqual(self.read('.ew-check-item > .ew-status', 'dataset.status'), 'failed')
        self.assertEqual(self.read('.ew-check-evidence .ew-status', 'dataset.status'), 'succeeded')
        self.click('.ew-check-evidence summary')
        self.assertIn('통과 기준 · 조회한 대기열이 감소함', self.text('.ew-check-item'))
        self.assertIn('정상 실행 기준 · 응답에 건수 포함', self.text('.ew-check-evidence'))
        self.assertIn('100 → 120', self.text('.ew-check-evidence'))
        self.assertEqual(self.state(run_id=run['id'])['run']['jobs']['job-0']['decisions'], [])
        self.screenshot('figma-s3-checklist-criterion-versus-tool')

    def test_ees_schema_typed_values_and_reason_stay_separate_before_blocked_dispatch(self):
        reference = {'tool_id': 'synthetic-ees', 'function': 'restart', 'revision': 1, 'content_hash': 'a' * 64, 'schema_hash': 'b' * 64}
        schema = {'type': 'object', 'properties': {'target': {'type': 'string', 'title': '대상 서버'},
            'stop': {'type': 'string', 'title': '종료 방식', 'enum': ['graceful', 'force']},
            'wait': {'type': 'integer', 'title': '종료 대기', 'minimum': 0, 'maximum': 300}}, 'required': ['target', 'stop', 'wait']}
        async def inspect(actor, tool_id, function):
            return {'reference': {**reference, 'function': function}, 'schema': deepcopy(schema)}
        self.bridge.inspect_registered = inspect
        self.users['other-user']['role'] = 'admin'
        def operation(action, revision=0, user=None, **kwargs):
            result = asyncio.run(self.server.workflow.operations.command(user or self.server.user,
                dict(action=action, expected_revision=revision, request_id=str(uuid4()), **kwargs)))
            self.assertTrue(result['ok'], result); return result
        tool = operation('tool_save', tool={'system_id': 'EMS', 'kind': 'request', 'name': '합성 재시작',
            'reference': reference, 'guide_url': 'https://example.invalid/guide', 'responsible_user_id': 'other-user',
            'status_function': 'status', 'output_schema': {'type': 'object'}})['tool']
        tool = operation('tool_submit', tool['revision'], tool_contract_id=tool['id'])['tool']
        tool = operation('tool_review', tool['revision'], user=self.users['other-user'], tool_contract_id=tool['id'], decision='approve')['tool']
        key = self.author(jobs=2, fields=[{'id': 'target', 'name': '대상', 'type': 'text', 'scope': 'run'},
            {'id': 'stop', 'type': 'single', 'scope': 'run', 'options': ['graceful', 'force']},
            {'id': 'wait', 'type': 'number', 'scope': 'run'},
            {'id': 'unbound', 'name': '요청에 연결하지 않은 값', 'type': 'text', 'scope': 'run'}])
        draft = deepcopy(self.state(workflow_id=key)['workflow']['draft'])
        for job_id in ('job-0', 'job-1'):
            draft['nodes'][job_id].update(result_block='change_request', tool_contract_id=tool['id'],
                tool_contract_revision=tool['revision'], approval_count=0, effect_criterion={'check': 'registered-status'})
        self.command('save_draft', workflow_id=key, expected_revision=3, definition=draft)
        self.command('validate_workflow', workflow_id=key, expected_revision=4)
        self.command('publish_workflow', workflow_id=key, expected_revision=4)
        run = self.start(key, inputs={'target': 'SYNTHETIC-AP', 'stop': 'graceful', 'wait': 60}); self.open_run(key, run)
        self.assertEqual(self.read('[data-work-input][name=wait]', 'type'), 'number')
        self.assertEqual(self.read('[data-work-input][name=wait]', 'max'), '300')
        self.assertEqual(self.read('[data-work-input][name=stop]', 'tagName'), 'SELECT')
        # Request rows follow the persisted tool schema's property order;
        # canonical JSON storage orders these keys as stop, target, wait.
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('[data-work-input]')].map(field=>field.name)"), list(tool['input_schema']['properties']))
        before = deepcopy(self.state(run_id=run['id'])['run'])
        writes = len(self.server.workspace_commands)
        reference_context = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        payload = {'proposal_kind': 'inputs', 'workflow_id': key, 'run_id': run['id'], 'job_id': 'job-0',
            'base_revision': run['revision'], 'context_id': reference_context['context_id'],
            'proposal': {'target': '함께 거부할 대상', 'unbound': '보이지 않는 입력 제안'}}
        rejected = self.browser.evaluate("(() => {try{return window.__eesNativeWorkV1.propose('existing-chat'," + json.dumps(payload, ensure_ascii=False) + ");}catch(error){return {error:error.message};}})()")
        self.assertEqual(rejected, {'error': '현재 진행 건·작업·저장 버전과 다른 입력 제안입니다.'})
        self.assertEqual(self.read('[data-work-input][name=target]', 'value'), 'SYNTHETIC-AP')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-work-input][name=unbound],.ew-input-proposal-bar,.ew-input-applied-bar,.ew-input-proposal-applied,.ew-input-proposal-source')"))
        self.assert_only_selection_remembered(writes)
        self.assertEqual(self.state(run_id=run['id'])['run'], before)
        for width in (1366, 480):
            self.browser.call('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
            self.wait('innerWidth === ' + str(width))
            writes = len(self.server.workspace_commands)
            self.preview_inputs(run, {'target': 'SYNTHETIC-AP-02', 'stop': 'force', 'wait': 30})
            self.click('[data-action=apply_input_proposal]')
            self.wait("document.querySelector('[data-work-input][name=target]')?.value === 'SYNTHETIC-AP-02'")
            self.input_tabs_roundtrip()
            self.applied_inputs_evidence('저장해야 요청할 수 있습니다', 3, 'e2-a4a-request-' + str(width))
            self.click('.ew-input-applied-bar [data-action=discard_inputs]')
            self.wait("document.querySelector('[data-work-input][name=target]')?.value === 'SYNTHETIC-AP'")
            self.assertEqual(json.loads(self.read('[data-work-input][name=stop]', 'value')), 'graceful')
            self.assertEqual(self.read('[data-work-input][name=wait]', 'value'), '60')
            self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-input-proposal-applied,.ew-input-proposal-source')"))
            self.assert_only_selection_remembered(writes)
            self.assertEqual(self.state(run_id=run['id'])['run']['inputs'], {'target': 'SYNTHETIC-AP', 'stop': 'graceful', 'wait': 60})
        self.browser.call('Emulation.setDeviceMetricsOverride', {'width': 1366, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
        self.fill('#ees-request-reason', '합성 확인 사유')
        self.click('[data-action=request_intent]')
        self.wait("document.querySelector('#ees-work-dialog')?.innerText.includes('합성 확인 사유')")
        self.assertIn('SYNTHETIC-AP', self.text('#ees-work-dialog'))
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('#ees-work-panel')?.innerText.includes('연결')")
        with self.server.workflow._db() as db:
            request = json.loads(db.execute('SELECT data FROM work_external_requests WHERE run_id=?', (run['id'],)).fetchone()[0])
        self.assertEqual(request['inputs'], {'target': 'SYNTHETIC-AP', 'stop': 'graceful', 'wait': 60})
        self.assertEqual(request['request_reason'], '합성 확인 사유')
        self.assertNotEqual(request['state'], 'effect_verified')
        self.assertEqual(self.bridge.calls, [])
        self.screenshot('figma-a4-typed-request-unconnected')

        class AcceptedConnector:
            def __init__(self):
                self.calls = []

            async def request(self, actor, contract, inputs, correlation):
                self.calls.append((contract['id'], deepcopy(inputs), correlation))
                return {'state': 'accepted', 'job_number': 'QA-TRACK-001'}

        connector = AcceptedConnector()
        self.server.workflow.operations.connector = connector
        latest = self.state(run_id=run['id'])['run']
        prepared = operation('request_prepare', latest['revision'], run_id=run['id'], job_id='job-1',
                             tool_contract_id=tool['id'], request_reason='합성 상태 추적')['request']
        intent = operation('request_intent', prepared['revision'], external_request_id=prepared['id'])
        accepted = operation('request_dispatch', prepared['revision'], external_request_id=prepared['id'],
                             intent_token=intent['intent_token'])['request']
        self.assertEqual((accepted['state'], accepted['job_number']), ('accepted', 'QA-TRACK-001'))
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        reload_page(self.browser)
        self.wait("document.querySelector('#ees-work-entry')")
        self.open_run(key, run, job='job-1')
        self.wait("document.querySelector('.ew-request-track[data-tracked=true] .ew-request-heading')?.innerText.includes('QA-TRACK-001')")
        steps = self.browser.evaluate("Array.from(document.querySelectorAll('.ew-request-timeline .ew-request-step'), e=>[e.dataset.state,e.querySelector('[data-status]')?.dataset.status])")
        self.assertEqual([key for key, _ in steps], ['requested', 'accepted', 'running', 'reported_complete', 'effect_verified'])
        self.assertEqual(dict(steps)['effect_verified'], 'waiting')
        self.assertEqual(len(connector.calls), 1)
        self.assertEqual(connector.calls[0][1], {'target': 'SYNTHETIC-AP', 'stop': 'graceful', 'wait': 60})
        self.screenshot('parity-a4-request-tracking-1920')

    def test_list_preview_add_exclude_confirm_and_history_preserve_original(self):
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete',
            'items': [{'id': 'CR-1', 'title': '합성 조회 1', 'status': '검증 완료'},
                      {'id': 'CR-2', 'title': '합성 조회 2', 'status': '대기'}],
            'suggestions': [{'id': 'CR-3', 'title': '합성 후보', 'reason': '담당자 확인 필요'}]}
        key = self.author(mode='tool', block='list_confirm', jobs=1)
        run = self.execute(self.start(key)); original = deepcopy(run['attempts'][0])
        self.open_run(key, run)
        self.back_to_procedure()
        self.open_run_details()
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('.ew-phase-overview').length"), 1)
        self.wait("[...document.querySelectorAll('.ew-job-actor img')].every(image => image.complete && image.naturalWidth > 0)")
        self.screenshot('figma-a5-cycle-overview')
        self.click('[data-action=job][data-job-id=job-0]')
        self.assertFalse(self.read('[data-list-include][data-item-id="CR-3"]', 'checked'))
        self.click('[data-list-include][data-item-id="CR-2"]')
        self.assertEqual(self.browser.evaluate('document.activeElement?.dataset.itemId'), 'CR-2')
        self.click('[data-list-include][data-item-id="CR-3"]')
        self.click('[data-action="add_list_item"]')
        self.fill('#ees-list-add-id', 'CR-4'); self.fill('#ees-list-add-name', '사람이 추가한 합성 항목')
        self.click('[data-dialog-confirm]')
        self.assertEqual(self.state(run_id=run['id'])['run']['jobs']['job-0']['decisions'], [])
        self.assertEqual(len(self.state(run_id=run['id'])['run']['attempts']), 1)
        self.click('[data-action="confirm_list"]')
        self.fill('#ees-list-confirm-reason', '후보와 제외 사유를 합성 담당자가 직접 확인')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-list-confirm')?.innerText.includes('사람 확정 기록 있음')")
        saved = self.state(run_id=run['id'])['run']; current = saved['attempts'][-1]
        self.assertEqual(saved['attempts'][0]['result'], original['result'])
        self.assertEqual(len(saved['attempts']), 2)
        self.assertEqual({item['item_id'] for item in saved['jobs']['job-0']['decisions']}, {'CR-1', 'CR-3', 'CR-4'})
        self.assertFalse(next(item for item in current['result']['items'] if item['id'] == 'CR-2')['selected'])
        self.assertEqual(next(item for item in current['result']['items'] if item['id'] == 'CR-4')['source']['kind'], 'human_added')
        self.assertEqual(len(self.bridge.calls), 1)
        self.assertIn('조회 2건', self.text('.ew-list-confirm'))
        self.assertIn('포함 3 · 추가 2 · 제외 1', self.text('.ew-list-toolbar'))
        self.assertEqual(self.text('.ew-list-confirm').count('사람이 추가 · 원본 조회 확인 전'), 2)
        self.screenshot('figma-a6-list-confirmed')
        # The shared-search exception must not enable legacy zero-row completion.
        self.bridge.result = {'status': 'succeeded', 'completeness': 'complete', 'items': []}
        empty_key = self.author(mode='tool', block='list_confirm', jobs=1, name='합성 빈 목록')
        empty_run = self.execute(self.start(empty_key)); self.open_run(empty_key, empty_run)
        self.assertIn('조회 0건', self.text('.ew-list-confirm'))
        self.assertTrue(self.read('[data-action="confirm_list"]', 'disabled'))
        self.click('[data-action="save_list_selection"]')
        self.fill('#ees-list-confirm-reason', '이전 방식 조회 0건은 완료하지 않고 선택 상태만 저장')
        self.click('[data-dialog-confirm]')
        self.wait("window.__eesNativeWorkV1.captureReference()?.result_revision === 2 && document.querySelector('.ew-list-confirm')?.innerText.includes('조회 0건')")
        empty_saved = self.state(run_id=empty_run['id'])['run']
        self.assertEqual(len(empty_saved['attempts']), 2)
        self.assertEqual(empty_saved['jobs']['job-0']['decisions'], [])
        self.assertTrue(self.read('[data-action="confirm_list"]', 'disabled'))
        self.click('[data-action="add_list_item"]')
        self.fill('#ees-list-add-id', 'MANUAL-1'); self.fill('#ees-list-add-name', '조회 0건 후 사람이 준비')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('[data-list-include][data-item-id=\"MANUAL-1\"]')?.checked === true")
        self.assertIn('MANUAL-1', self.text('.ew-list-confirm'))
        self.assertEqual(self.state(run_id=empty_run['id'])['run']['revision'], empty_saved['revision'])
        self.screenshot('figma-a6-empty-lookup-manual-preview')

    def test_ai_review_autosaves_without_sending_and_confirmation_freezes_text(self):
        self.server.workflow.operations.model = SyntheticReviewModel()
        key = self.author(mode='ai', block='ai_review', jobs=1)
        run = self.start(key); self.open_run(key, run)
        self.click('[data-action="execute"]')
        self.wait("document.querySelector('#ees-review-text')?.value.includes('합성 AI 원문')")
        first = self.state(run_id=run['id'])['run']; original = deepcopy(first['attempts'][0]['result'])
        self.fill('#ees-review-text', '사람이 보완한 검토 본문 · 실제 송부 아님')
        self.wait("document.querySelector('#ees-review-text')?.dataset.reviewRevision === '1'")
        saved = self.state(run_id=run['id'])['run']
        self.assertEqual(saved['jobs']['job-0']['review_draft']['text'], '사람이 보완한 검토 본문 · 실제 송부 아님')
        self.assertEqual(saved['attempts'][0]['result'], original)
        self.assertEqual(saved['jobs']['job-0']['decisions'], [])
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=send_review_draft]')"))
        self.screenshot('figma-review-purpose-saved')
        self.click('[data-action=confirm]'); self.click('[data-dialog-confirm]')
        self.refresh()
        self.wait("document.querySelector('#ees-review-text')?.readOnly")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=save_review_draft]')"))
        final = self.state(run_id=run['id'])['run']
        self.assertEqual(final['attempts'][0]['result'], original)
        self.assertTrue(final['attempts'][0]['review_history'][-1]['decision_id'])

    def test_delivery_purpose_review_is_recorded_but_completion_remains_blocked(self):
        self.server.workflow.operations.model = SyntheticReviewModel()
        key = self.author(mode='ai', block='ai_review', jobs=1)
        draft = deepcopy(self.state(workflow_id=key)['workflow']['draft'])
        draft['nodes']['job-0']['completion'] = {'kind': 'delivery'}
        self.command('save_draft', workflow_id=key, expected_revision=3, definition=draft)
        self.command('validate_workflow', workflow_id=key, expected_revision=4)
        self.command('publish_workflow', workflow_id=key, expected_revision=4)
        run = self.start(key); self.open_run(key, run)
        self.click('[data-action="execute"]')
        self.wait("document.querySelector('#ees-review-text')?.value.includes('합성 AI 원문')")
        original = deepcopy(self.state(run_id=run['id'])['run']['attempts'][0]['result'])
        self.fill('#ees-review-text', '송부 전 검토한 합성 본문')
        self.wait("document.querySelector('#ees-review-text')?.dataset.reviewRevision === '1'")
        self.assertTrue(self.read('[data-action="send_review_draft"]', 'disabled'))
        self.click('[data-action=confirm]')
        self.assertIn('송부하거나 업무를 완료하지 않습니다', self.text('#ees-work-dialog'))
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('#ees-review-text')?.readOnly")
        saved = self.state(run_id=run['id'])['run']
        self.assertEqual(saved['jobs']['job-0']['status'], 'blocked')
        self.assertEqual(saved['jobs']['job-0']['reason'], 'delivery_unconfigured')
        self.assertEqual(saved['attempts'][0]['result'], original)
        self.assertTrue(saved['attempts'][0]['review_history'][-1]['decision_id'])
        self.assertTrue(self.read('[data-action="send_review_draft"]', 'disabled'))
        self.back_to_procedure(); self.open_run_details(); self.click('[data-action=close_run]')
        self.click('[data-dialog-confirm]')
        self.wait("document.querySelector('.ew-error')?.innerText.includes('필수 작업')")
        self.assertEqual(self.state(run_id=run['id'])['run']['status'], 'open')
        self.assertIn('송부 연결 필요', self.text('.ew-phase-job'))
        self.assertNotIn('delivery_unconfigured', self.text('.ew-phase-job'))
        self.screenshot('figma-a7-delivery-review-blocked')

    def test_closed_record_uses_old_shared_values_and_asking_only_changes_reference(self):
        key = self.author(jobs=1, fields=[{'id': 'setting', 'name': '조회 설정', 'type': 'text', 'scope': 'workflow'}])
        self.command('save_settings', workflow_id=key, values={'setting': '당시 값'})
        run = self.start(key)
        run = self.command('human_confirm', run_id=run['id'], job_id='job-0', expected_revision=run['revision'])['run']
        run = self.command('close_run', run_id=run['id'], expected_revision=run['revision'])['run']
        self.command('save_settings', workflow_id=key, expected_revision=1, values={'setting': '현재 값'})
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.refresh(); self.click('[data-action="records"]')
        preview = '[data-action=preview_record][data-run-id="' + run['id'] + '"]'
        before_preview = self.state(run_id=run['id'])['run']
        self.click(preview)
        self.wait("document.querySelector('.ew-records-detail')?.innerText.includes('당시 값')")
        self.assertNotIn('현재 값', self.text('.ew-records-detail'))
        boxes = self.browser.evaluate("""(() => {
            const rect = selector => {
                const e = document.querySelector(selector), r = e.getBoundingClientRect();
                return {left:r.left, right:r.right, width:r.width, top:r.top};
            };
            return {list:rect('.ew-records-list'), detail:rect('.ew-records-detail')};
        })()""")
        self.assertGreater(boxes['list']['width'], 0)
        self.assertGreater(boxes['detail']['width'], 0)
        self.assertLessEqual(boxes['list']['right'], boxes['detail']['left'] + 1)
        self.assertAlmostEqual(boxes['list']['top'], boxes['detail']['top'], delta=1)
        directory = self.screenshot('parity-records-selected-1920')
        (directory / 'parity-records-selected-1920.json').write_text(
            json.dumps(boxes, indent=2) + '\n', encoding='utf-8')
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 480, 'height': 768, 'deviceScaleFactor': 1, 'mobile': False})
        self.wait("document.querySelector('[data-action=record_list_back]')?.getBoundingClientRect().width>0")
        self.screenshot('parity-records-selected-480')
        self.click('[data-action=record_list_back]')
        self.wait('document.querySelector(' + json.dumps(preview) + ').getBoundingClientRect().width > 0')
        self.assertEqual(self.state(run_id=run['id'])['run']['revision'], before_preview['revision'])
        self.browser.call('Emulation.setDeviceMetricsOverride', {
            'width': 1920, 'height': 1080, 'deviceScaleFactor': 1, 'mobile': False})
        self.click('[data-action="open_run"][data-run-id="' + run['id'] + '"]')
        # A closed round opens with every stage folded and nothing to press on its rows; its details are behind ⋯.
        self.wait("document.querySelector('#ees-work-content.ew-procedure-run .ew-run-stage[data-stage=stage]')?.dataset.open === 'false'")
        self.unfold_stage('stage')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-run-tree .ew-run-act button,#ees-work-panel .ew-stage-run-button')"))
        self.open_run_details()
        self.click('[data-action="workflow_records"]')
        self.assertTrue(self.browser.evaluate("!!document.querySelector('.ew-record-filter')"))
        self.click('[data-action="open_run"][data-run-id="' + run['id'] + '"]')
        self.open_run_details()
        self.click('.ew-history summary')
        self.assertIn('당시 값', self.text('.ew-history-values'))
        self.assertIn('지금과 다름', self.text('.ew-history-values'))
        self.assertNotIn('현재 값', self.text('.ew-history-values'))
        before = self.state(run_id=run['id'])['run']
        self.click('.ew-history [data-action="ask_record"]')
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        self.assertEqual(reference['attempt_id'], before['attempts'][0]['id'])
        self.assertTrue(self.read('.ew-history', 'open'))
        self.assertIn('당시 값', self.text('.ew-history-values'))
        self.assertEqual(self.browser.evaluate('document.activeElement?.id'), 'chat-input')
        after = self.state(run_id=run['id'])['run']
        self.assertEqual(before['revision'], after['revision']); self.assertEqual(before['attempts'], after['attempts'])
        self.assertEqual(self.bridge.calls, [])
        self.screenshot('figma-s2-readonly-history-reference')

    def test_assigned_human_task_exposes_readonly_inputs_and_no_mutation_button(self):
        self.command('save_access', principal_kind='user', principal_id='other-user', system_id='EMS', factory_id='*', roles=['participant'])
        key = self.author(jobs=1, fields=[{'id': 'note', 'name': '메모', 'type': 'text', 'scope': 'run'}])
        draft = deepcopy(self.state(workflow_id=key)['workflow']['draft'])
        draft['nodes']['job-0']['assignee'] = {'kind': 'user', 'id': 'other-user'}
        self.command('save_draft', workflow_id=key, expected_revision=3, definition=draft)
        self.command('validate_workflow', workflow_id=key, expected_revision=4)
        self.command('publish_workflow', workflow_id=key, expected_revision=4)
        run = self.start(key, inputs={'note': '합성 공유 입력'}); self.open_run(key, run)
        self.assertTrue(self.read('[data-work-input][name="note"]', 'disabled'))
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[data-action=confirm],[data-action=save_inputs],[data-action=execute]')"))
        self.assertIn('배정된 담당자 · Other synthetic user', self.text('#ees-work-panel'))
        self.assertEqual(self.state(run_id=run['id'])['run']['attempts'], [])
        self.screenshot('figma-s1-human-permission-readonly')
