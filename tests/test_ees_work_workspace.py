"""Integrated work contract tests using temporary SQLite and Native ID fixtures."""
import asyncio
from collections import Counter
from contextlib import contextmanager
from copy import deepcopy
import importlib
import json
from pathlib import Path
import sqlite3
import sys
import tempfile
from types import ModuleType
import unittest
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ModuleType('ees_workspace_test_subject')
PACKAGE.__path__ = [str(ROOT / 'agent-pack/skills/ees-work-demo/scripts')]
sys.modules[PACKAGE.__name__] = PACKAGE
workflow = importlib.import_module(PACKAGE.__name__ + '.ees_workflow')
workspace = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_workspace')


class WorkspaceTests(unittest.IsolatedAsyncioTestCase):
    async def test_authoring_review_metadata_survives_save_without_bypassing_validation(self):
        created = await self.command('create_workflow', name='합성 셋업', system_id='EMS')
        identifier = created['workflow_id']
        definition = created['workflow']['draft']
        definition['authoring_review'] = {'inputs': True, 'rules': True}
        saved = await self.command('save_draft', workflow_id=identifier, definition=definition, expected_revision=1)
        self.assertTrue(saved['ok'], saved)
        self.service = self.new_service()
        reopened = await self.service.workspace_state(self.users['admin'], workflow_id=identifier)
        self.assertEqual(reopened['workflow']['draft']['authoring_review'], definition['authoring_review'])
        checked = await self.command('validate_workflow', workflow_id=identifier, expected_revision=2)
        self.assertTrue(checked['validation']['errors'])
        published = await self.command('publish_workflow', workflow_id=identifier, expected_revision=2)
        self.assertTrue(published['ok'], published)
        blocked = await self.command('start_run', workflow_id=identifier, expected_revision=3)
        self.assertEqual(blocked['error']['code'], 'execution_not_ready')
        root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['stage']
        definition['nodes']['stage'] = {'id': 'stage', 'type': 't', 'name': '준비', 'parent': root, 'children': ['job']}
        definition['nodes']['job'] = {'id': 'job', 'type': 'j', 'name': '설치 확인', 'parent': 'stage', 'children': [], 'mode': 'human', 'inputs': [], 'result_block': 'human_confirm'}
        saved = await self.command('save_draft', workflow_id=identifier, definition=definition, expected_revision=3)
        self.assertTrue(saved['ok'], saved)
        checked = await self.command('validate_workflow', workflow_id=identifier, expected_revision=4)
        self.assertEqual(checked['validation']['errors'], [])
        published = await self.command('publish_workflow', workflow_id=identifier, expected_revision=4)
        self.assertTrue(published['ok'], published)
        started = await self.command('start_run', workflow_id=identifier, expected_revision=5)
        self.assertTrue(started['ok'], started)
        self.assertEqual(started['run']['definition']['authoring_review'], definition['authoring_review'])

    async def test_new_procedure_keeps_the_purpose_typed_with_its_name(self):
        # 2026-11-18: the create form asks for the purpose with the name. It used to stay an
        # unsaved edit, so a new procedure opened as "저장하지 않은 변경 있음".
        created = await self.command('create_workflow', name='주간 설비 점검', system_id='EMS',
                                     description='매주 월요일 설비 상태를 확인합니다.')
        self.assertTrue(created['ok'], created)
        self.assertEqual(created['workflow']['draft']['description'], '매주 월요일 설비 상태를 확인합니다.')
        self.assertEqual(created['revision'], 1)
        self.service = self.new_service()
        reopened = await self.service.workspace_state(self.users['admin'], workflow_id=created['workflow_id'])
        self.assertEqual(reopened['workflow']['draft']['description'], '매주 월요일 설비 상태를 확인합니다.')
        for empty in ({}, {'description': ''}, {'description': '   '}):
            plain = await self.command('create_workflow', name='목적 없는 절차', system_id='EMS', **empty)
            self.assertTrue(plain['ok'], plain)
            self.assertNotIn('description', plain['workflow']['draft'])
        invalid = await self.command('create_workflow', name='잘못된 목적', system_id='EMS', description=['목록'])
        self.assertEqual(invalid['error']['code'], 'invalid_definition')
        listed = await self.service.workspace_state(self.users['admin'])
        self.assertNotIn('잘못된 목적', [item['name'] for item in listed['workflows']])

    @staticmethod
    def initial_draft():
        return {'id': 'temporary', 'name': '교대 전 서버 점검', 'system_id': 'FDC', 'category': 'ops',
                'description': '서버 접속과 오류 로그를 확인합니다.', 'nodes': {
                    'p': {'id': 'p', 'type': 'p', 'name': '교대 전 서버 점검', 'children': ['t']},
                    't': {'id': 't', 'type': 't', 'name': '작업 순서', 'parent': 'p', 'children': ['j2', 'j1']},
                    'j1': {'id': 'j1', 'type': 'j', 'name': '오류 로그 확인', 'parent': 't', 'mode': 'human', 'deps': ['j2']},
                    'j2': {'id': 'j2', 'type': 'j', 'name': '서버 접속', 'parent': 't', 'mode': 'human'}}}

    async def test_first_save_persists_the_edited_draft_once_with_server_identity_and_scope(self):
        draft = self.initial_draft()
        body = dict(action='create_workflow', system_id='EMS', expected_revision=0,
                    request_id='first-save', definition=deepcopy(draft))
        first = await self.service.workspace_command(self.users['a'], body)
        self.assertTrue(first['ok'], first)
        key = first['workflow_id']
        self.assertNotEqual(key, draft['id'])
        self.assertEqual(first['revision'], 1)
        self.assertIsNone(first['workflow']['published_version'])
        self.assertEqual(first['workflow']['draft'], dict(draft, id=key, system_id='EMS'))
        self.assertEqual(body['definition'], draft)
        self.service = self.new_service()
        self.assertEqual(await self.service.workspace_command(self.users['a'], body), first)
        self.assertEqual((await self.state(workflow_id=key))['workflow']['draft'], first['workflow']['draft'])
        changed = await self.service.workspace_command(self.users['a'], {**body, 'definition': dict(draft, name='다른 절차')})
        self.assertEqual(changed['error']['code'], 'request_conflict')
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_definitions').fetchone()[0], 1)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM work_audit WHERE action IN ('create_workflow', 'save_draft')").fetchone()[0], 1)
        published = await self.command('publish_workflow', actor='a', workflow_id=key, expected_revision=1)
        self.assertTrue(published['ok'], published)
        run = await self.start(key, revision=published['revision'])
        self.assertEqual(run['definition']['nodes']['t']['children'], ['j2', 'j1'])

    async def test_manual_job_evidence_is_scoped_to_the_published_version_and_node(self):
        draft = self.initial_draft()
        nodes = draft['nodes']
        nodes['t']['description'] = '교대 전 이상 여부를 확인한다.'
        # The same label and display order do not identify a job or imply a dependency.
        nodes['j2']['name'] = '확인'
        nodes['j1'].update(name='확인', deps=[], description='오류 로그를 읽는다.',
                           instructions='이전 교대 기록과 비교한다.', completion={'rule': '새 오류가 없으면 완료'})
        created = await self.command('create_workflow', actor='a', system_id='EMS', definition=draft)
        self.assertTrue(created['ok'], created)
        key = created['workflow_id']
        first = await self.command('publish_workflow', actor='a', workflow_id=key, expected_revision=created['revision'])
        self.assertTrue(first['ok'], first)
        edit = deepcopy(created['workflow']['draft'])
        edit['nodes']['j1'].update(description='', instructions='새 오류를 확인한다.', deps=['j2'])
        saved = await self.command('save_draft', actor='a', workflow_id=key, definition=edit,
                                   expected_revision=first['revision'])
        self.assertTrue(saved['ok'], saved)
        self.service = self.new_service()
        current = (await self.state(workflow_id=key))['workflow']
        self.assertEqual(current['published_version'], first['version'])
        self.assertEqual(current['published']['description'], draft['description'])
        self.assertEqual(current['published']['nodes'], nodes)
        self.assertEqual(self.service._work_prerequisite_jobs(current['published'], 'j1'), set())
        second = await self.command('publish_workflow', actor='a', workflow_id=key, expected_revision=saved['revision'])
        self.assertTrue(second['ok'], second)
        updated = (await self.state(workflow_id=key))['workflow']
        versions = {v['version']: v for v in updated['versions']}
        self.assertEqual(versions[first['version']]['definition'], current['published'])
        self.assertEqual(versions[second['version']]['definition'], updated['published'])
        self.assertNotEqual(versions[first['version']]['hash'], versions[second['version']]['hash'])
        self.assertEqual(updated['published']['nodes'], edit['nodes'])
        self.assertEqual(self.service._work_prerequisite_jobs(updated['published'], 'j1'), {'j2'})

    async def test_first_save_validates_access_structure_and_new_api_bindings_before_insert(self):
        draft = self.initial_draft()
        empty = self.initial_draft()
        empty['nodes']['t']['children'] = []
        del empty['nodes']['j1'], empty['nodes']['j2']
        broken = self.initial_draft()
        broken['nodes']['j1']['deps'] = ['missing']
        unregistered = self.initial_draft()
        unregistered['nodes']['j2'].update(mode='tool', api_binding={
            'operation_id': 'missing', 'version': 1, 'inputs': {}, 'outputs': []})
        for invalid in (None, empty, broken, unregistered, dict(draft, description=[])):
            with self.subTest(definition=invalid):
                result = await self.command('create_workflow', actor='a', system_id='EMS', definition=invalid)
                self.assertEqual(result['error']['code'], 'invalid_definition')
        denied = await self.command('create_workflow', actor='c', system_id='EMS', definition=draft)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        stale = await self.command('create_workflow', actor='a', system_id='EMS', expected_revision=1, definition=draft)
        self.assertEqual(stale['error']['code'], 'revision_conflict')
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_definitions').fetchone()[0], 0)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM work_audit WHERE action='create_workflow'").fetchone()[0], 0)

    async def check_list_procedure(self, items, fields=None):
        created = await self.command('create_workflow', name='주간 설비 점검', system_id='EMS')
        key = created['workflow_id']; definition = created['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['t']
        definition['nodes']['t'] = {'id': 't', 'type': 't', 'name': '점검', 'parent': root, 'children': ['j'], 'deps': []}
        definition['nodes']['j'] = {'id': 'j', 'type': 'j', 'name': '설비 세 곳 점검', 'parent': 't', 'children': [], 'deps': [],
                                    'mode': 'human', 'inputs': fields or [], 'result_block': 'checklist'}
        if items is not None: definition['nodes']['j']['confirmation_items'] = items
        saved = await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=1)
        if not saved['ok']: return key, definition, saved
        validated = await self.command('validate_workflow', workflow_id=key, expected_revision=2)
        return key, definition, validated

    async def test_human_check_items_are_ticked_one_by_one_and_complete_the_job(self):
        # 2026-11-18: a person's check list is written with the job and ticked item by item.
        items = [{'id': 'pump', 'name': '펌프 누수 없음'}, {'id': 'valve', 'name': '밸브 개폐 정상'}]
        key, definition, validated = await self.check_list_procedure(items)
        self.assertFalse(validated['validation']['errors'], validated)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=2)
        self.assertTrue(published['ok'], published)
        run = await self.start(key, revision=published['revision'])
        self.assertEqual(run['definition']['nodes']['j']['confirmation_items'], items)
        # A list is not answered by the whole-job confirmation or by an item it does not have.
        for extra in ({}, {'item_id': 'job'}, {'item_id': 'other'}):
            refused = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'], **extra)
            self.assertEqual(refused['error']['code'], 'item_not_found', extra)
        self.assertEqual((await self.state(run_id=run['id']))['run']['attempts'], [])
        first = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', item_id='pump', expected_revision=run['revision'])
        self.assertTrue(first['ok'], first)
        job = first['run']['jobs']['j']
        self.assertEqual(job['status'], 'waiting_confirmation')
        self.assertEqual([(item['item_id'], item['verdict'], item['actor_id']) for item in job['decisions']], [('pump', 'completed', 'a')])
        self.assertEqual(len(first['run']['attempts']), 1)
        self.assertEqual(first['run']['attempts'][0]['result']['items'],
                         [{'id': 'pump', 'name': '펌프 누수 없음', 'required': True}, {'id': 'valve', 'name': '밸브 개폐 정상', 'required': True}])
        # A tick is a record: the same item cannot be ticked twice, and an unfinished list does not finish the run.
        again = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', item_id='pump', expected_revision=first['revision'])
        self.assertEqual(again['error']['code'], 'decision_conflict')
        early = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=first['revision'])
        self.assertEqual(early['error']['code'], 'completion_required')
        second = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', item_id='valve', expected_revision=first['revision'])
        self.assertTrue(second['ok'], second)
        self.assertEqual(second['run']['jobs']['j']['status'], 'completed')
        self.assertEqual(len(second['run']['attempts']), 1, 'the ticks of one round share one attempt')
        self.assertEqual([item['item_id'] for item in second['run']['jobs']['j']['decisions']], ['pump', 'valve'])
        closed = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=second['revision'])
        self.assertTrue(closed['ok'], closed)
        # The next round starts with an empty list.
        again_run = await self.start(key, revision=published['revision'])
        self.assertEqual(again_run['jobs']['j'].get('decisions', []), [])

    async def test_ticked_check_items_are_ticked_again_after_an_input_of_the_job_changes(self):
        # 2026-11-19 (PR #152 review): a changed input asks for the job to be checked again. The earlier
        # ticks stay as records of the earlier result and the new ticks complete the job.
        items = [{'id': 'pump', 'name': '펌프 누수 없음'}, {'id': 'valve', 'name': '밸브 개폐 정상'}]
        key, _, validated = await self.check_list_procedure(items, fields=[{'id': 'note', 'label': '비고', 'type': 'text', 'required': False}])
        self.assertFalse(validated['validation']['errors'], validated)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=2)
        run = await self.start(key, revision=published['revision'])

        async def tick(item):
            result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', item_id=item, expected_revision=run['revision'], verdict='completed')
            self.assertTrue(result['ok'], result)
            return result['run']

        for item in ('pump', 'valve'): run = await tick(item)
        self.assertEqual(run['jobs']['j']['status'], 'completed')
        changed = await self.command('save_inputs', actor='a', run_id=run['id'], expected_revision=run['revision'], inputs={'note': '밸브 손잡이 헐거움'})
        self.assertTrue(changed['ok'], changed)
        run = changed['run']; job = run['jobs']['j']
        self.assertEqual((job['status'], job['result_revision'], job['can_decide']), ('review_required', 1, True))
        blocked = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=run['revision'])
        self.assertFalse(blocked['ok'], blocked)
        run = await tick('pump'); job = run['jobs']['j']
        self.assertEqual((job['status'], job['result_revision']), ('waiting_confirmation', 2))
        run = await tick('valve'); job = run['jobs']['j']
        self.assertEqual(job['status'], 'completed')
        self.assertEqual(sorted((item['item_id'], item['result_revision']) for item in job['decisions']),
                         [('pump', 1), ('pump', 2), ('valve', 1), ('valve', 2)])
        closed = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=run['revision'])
        self.assertTrue(closed['ok'], closed)

    async def test_human_check_list_without_items_keeps_the_single_confirmation(self):
        # Procedures saved before 2026-11-18 have no items; they confirm the job as a whole as before.
        for items in (None, []):
            key, definition, validated = await self.check_list_procedure(items)
            self.assertFalse(validated['validation']['errors'], validated)
            published = await self.command('publish_workflow', workflow_id=key, expected_revision=2)
            run = await self.start(key, revision=published['revision'])
            done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'])
            self.assertTrue(done['ok'], done)
            self.assertEqual(done['run']['jobs']['j']['status'], 'completed')

    async def test_check_items_need_a_name_a_unique_id_and_a_sane_count(self):
        for invalid in ('글', [{'id': 'a'}], [{'id': 'a', 'name': '  '}], [{'id': 'a', 'name': '가' * 161}], [{'id': 'job', 'name': '전체'}],
                        [{'id': 'a', 'name': '하나'}, {'id': 'a', 'name': '둘'}], [{'id': 'a', 'name': '하나', 'done': True}],
                        [{'id': 'item-' + str(index), 'name': '항목'} for index in range(101)]):
            # A list that cannot be asked is refused when it is saved, so it never reaches a run.
            key, definition, refused = await self.check_list_procedure(invalid)
            label = invalid if len(str(invalid)) < 80 else 'too many'
            self.assertEqual(refused.get('error', {}).get('code'), 'invalid_definition', label)
            self.assertIn('확인 항목', refused['error']['message'], label)
            self.assertNotIn('confirmation_items', (await self.state(actor='admin', workflow_id=key))['workflow']['draft']['nodes'].get('j', {}), label)
        # Items on a job that is not a human check list are kept as data and never asked for.
        self.assertEqual(workspace.human_check_items({'mode': 'tool', 'result_block': 'checklist', 'confirmation_items': [{'id': 'a', 'name': '하나'}]}), [])
        self.assertEqual(workspace.human_check_items({'mode': 'human', 'result_block': 'human_confirm', 'confirmation_items': [{'id': 'a', 'name': '하나'}]}), [])
        self.assertEqual(workspace.human_check_items({'result_block': 'checklist', 'confirmation_items': [{'id': 'a', 'name': '하나'}, {'id': 'b', 'name': ''}]}), [{'id': 'a', 'name': '하나'}])

    async def test_save_publication_updates_new_runs_and_preserves_existing_snapshots(self):
        key, definition, revision = await self.create()
        definition['category'] = 'incident'
        first = await self.command('save_draft', workflow_id=key, expected_revision=revision,
                                   definition=definition, publication_state='published')
        self.assertTrue(first['ok'], first)
        old_run = await self.start(key, first['revision'])
        definition['nodes']['j']['name'] = '바뀐 작업'
        saved = await self.command('save_draft', workflow_id=key, expected_revision=first['revision'],
                                   definition=definition, publication_state='published')
        self.assertEqual(saved['revision'], first['revision'] + 1)
        self.assertEqual(saved['published_version'], first['published_version'] + 1)
        new_run = await self.start(key, saved['revision'])
        self.assertEqual(new_run['definition']['nodes']['j']['name'], '바뀐 작업')
        old = await self.service.workspace_state(self.users['a'], run_id=old_run['id'])
        self.assertEqual(old['run']['definition']['nodes']['j']['name'], '작업')
        hidden = await self.command('save_draft', workflow_id=key, expected_revision=saved['revision'],
                                    definition=definition, publication_state='unpublished')
        self.assertIsNone(hidden['published_version'])
        blocked = await self.command('start_run', workflow_id=key, expected_revision=hidden['revision'])
        self.assertEqual(blocked['error']['code'], 'publication_required')
        state = await self.service.workspace_state(self.users['admin'], workflow_id=key)
        self.assertEqual(len(state['workflow']['versions']), 3)
        again = await self.command('save_draft', workflow_id=key, expected_revision=hidden['revision'],
                                   definition=definition, publication_state='published')
        self.assertEqual(again['published_version'], 4)

    async def test_save_publication_incomplete_state_validation_and_retry_permissions(self):
        created = await self.command('create_workflow', name='미완성', system_id='EMS')
        body = dict(action='save_draft', workflow_id=created['workflow_id'], expected_revision=1,
                    definition=created['workflow']['draft'], publication_state='published', request_id=str(uuid4()))
        saved = await self.service.workspace_command(self.users['a'], body)
        self.assertTrue(saved['ok'], saved)
        self.assertEqual(await self.service.workspace_command(self.users['a'], body), saved)
        state = await self.service.workspace_state(self.users['admin'], workflow_id=created['workflow_id'])
        self.assertEqual(len(state['workflow']['versions']), 1)
        invalid = await self.command('save_draft', workflow_id=created['workflow_id'], expected_revision=2,
                                     definition=body['definition'], publication_state='other')
        self.assertEqual(invalid['error']['code'], 'invalid_publication_state')
        with self.service._db(write=True) as db:
            db.execute("DELETE FROM work_access WHERE principal_id='a'")
        denied = await self.service.workspace_command(self.users['a'], body)
        self.assertFalse(denied['ok'], denied)

    async def test_save_publication_rolls_back_content_state_and_receipt_on_storage_failure(self):
        key, definition, revision = await self.create()
        before = (await self.service.workspace_state(self.users['admin'], workflow_id=key))['workflow']
        definition['name'] = '실패하면 저장되지 않음'
        body = dict(action='save_draft', workflow_id=key, expected_revision=revision, definition=definition,
                    publication_state='published', request_id=str(uuid4()))
        with self.service._db(write=True) as db:
            db.execute("CREATE TRIGGER reject_version BEFORE INSERT ON work_versions BEGIN SELECT RAISE(ABORT, 'synthetic disk error'); END")
        failed = await self.service.workspace_command(self.users['admin'], body)
        self.assertFalse(failed['ok'], failed)
        after = (await self.service.workspace_state(self.users['admin'], workflow_id=key))['workflow']
        for field in ('draft', 'revision', 'published_version', 'versions'):
            self.assertEqual(after[field], before[field], field)
        with self.service._db(write=True) as db:
            self.assertIsNone(db.execute('SELECT 1 FROM work_receipts WHERE request_id=?', (body['request_id'],)).fetchone())
            db.execute('DROP TRIGGER reject_version')
        saved = await self.service.workspace_command(self.users['admin'], body)
        self.assertTrue(saved['ok'], saved)
        self.assertEqual(saved['revision'], revision + 1)
        stale = await self.command('save_draft', workflow_id=key, expected_revision=revision,
                                   definition=definition, publication_state='unpublished')
        self.assertEqual(stale['error']['code'], 'revision_conflict')
        self.assertEqual((await self.service.workspace_state(self.users['admin'], workflow_id=key))['workflow']['published_version'], saved['published_version'])

    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.database = Path(self.temp.name) / 'work.sqlite3'
        self.users = {key: {'id': key, 'role': 'admin' if key == 'admin' else 'user'} for key in ('admin', 'a', 'b', 'c')}
        self.memberships = {'a': ['g'], 'b': ['g']}
        self.chats = {'chat-a': {'user_id': 'a'}, 'chat-b': {'user_id': 'b'}}
        self.service = self.new_service()
        for actor in ('a', 'b'):
            result = await self.command('save_access', principal_kind='user', principal_id=actor, system_id='EMS', factory_id='*', roles=['manager', 'participant'])
            self.assertTrue(result['ok'], result)

    def new_service(self):
        return workflow.WorkflowService(self.database, lambda key: self.users.get(key), lambda key: self.chats.get(key),
            group_lookup=lambda key: [{'id': item} for item in self.memberships.get(key, [])],
            group_list_lookup=lambda: [{'id': 'g', 'name': 'Native group'}])

    async def command(self, action, actor='admin', expected_revision=0, **values):
        return await self.service.workspace_command(self.users[actor], dict(action=action, request_id=str(uuid4()), expected_revision=expected_revision, **values))

    async def create(self, mode='human', fields=None, block='human_confirm', dependent=False, system_id='EMS'):
        result = await self.command('create_workflow', name='검증 절차', system_id=system_id)
        self.assertTrue(result['ok'], result)
        definition = result['workflow']['draft']; root = next(iter(definition['nodes']))
        definition['nodes'][root]['children'] = ['t']
        definition['nodes']['t'] = {'id': 't', 'type': 't', 'name': '단계', 'parent': root, 'children': ['j'], 'deps': []}
        definition['nodes']['j'] = {'id': 'j', 'type': 'j', 'name': '작업', 'parent': 't', 'children': [], 'deps': [], 'mode': mode, 'inputs': fields or [], 'result_block': block}
        if mode == 'tool': definition['nodes']['j']['tool_reference'] = {'tool_id': 'native', 'function': 'read', 'content_hash': 'sha'}
        if dependent:
            for key, deps in (('next', ['j']), ('independent', [])):
                definition['nodes']['t']['children'].append(key)
                definition['nodes'][key] = {'id': key, 'type': 'j', 'name': key, 'parent': 't', 'children': [], 'deps': deps, 'mode': 'human'}
        saved = await self.command('save_draft', workflow_id=result['workflow_id'], definition=definition, expected_revision=1)
        self.assertTrue(saved['ok'], saved)
        validated = await self.command('validate_workflow', workflow_id=result['workflow_id'], expected_revision=2)
        self.assertTrue(validated['ok'], validated)
        self.assertFalse(validated['validation']['errors'], validated)
        published = await self.command('publish_workflow', workflow_id=result['workflow_id'], expected_revision=2)
        self.assertTrue(published['ok'], published)
        return result['workflow_id'], definition, published['revision']

    async def start(self, workflow_id, revision=3, actor='a', **values):
        result = await self.command('start_run', actor=actor, workflow_id=workflow_id, expected_revision=revision, **values)
        self.assertTrue(result['ok'], result)
        return result['run']

    async def state(self, actor='a', **query):
        result = await self.service.workspace_state(self.users[actor], **query)
        self.assertTrue(result['ok'], result)
        return result

    async def test_publication_visibility_is_manual_and_unfinished_procedures_are_listed(self):
        await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='*', roles=['participant'])
        for index in range(5):
            created = await self.command('create_workflow', system_id='EMS', name=f'미완성 절차 {index}')
            key = created['workflow_id']
            self.assertEqual((await self.state('c'))['workflows'], [] if index == 0 else visible)
            denied = await self.command('publish_workflow', actor='c', workflow_id=key, expected_revision=1)
            self.assertFalse(denied['ok'])
            published = await self.command('publish_workflow', workflow_id=key, expected_revision=1)
            self.assertTrue(published['ok'], published)
            visible = (await self.state('c'))['workflows']
            self.assertEqual(len(visible), index + 1)
            self.assertTrue(all(item['published_version'] == 1 for item in visible))

    async def test_unpublish_keeps_active_runs_history_and_monotonic_versions(self):
        key, definition, revision = await self.create()
        run = await self.start(key, revision)
        definition['name'] = '저장만 한 변경'
        saved = await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        before = (await self.state(workflow_id=key))['workflow']
        self.assertEqual(before['published_version'], 1)
        self.assertNotEqual(before['published']['name'], definition['name'])
        body = dict(action='unpublish_workflow', workflow_id=key, expected_revision=saved['revision'], request_id=str(uuid4()))
        hidden = await self.service.workspace_command(self.users['a'], body)
        self.assertTrue(hidden['ok'], hidden)
        self.assertEqual(await self.service.workspace_command(self.users['a'], body), hidden)
        state = await self.state(workflow_id=key, run_id=run['id'])
        self.assertIsNone(state['workflow']['published_version'])
        self.assertEqual(state['workflow']['draft'], definition)
        self.assertEqual(state['workflow']['versions'], before['versions'])
        self.assertEqual(state['run']['definition'], run['definition'])
        for extra in ({}, {'version': 1}):
            blocked = await self.command('start_run', workflow_id=key, expected_revision=hidden['revision'], **extra)
            self.assertEqual(blocked['error']['code'], 'publication_required')
        self.assertTrue((await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1))['ok'])
        stale = await self.command('publish_workflow', workflow_id=key, expected_revision=revision)
        self.assertEqual(stale['error']['code'], 'revision_conflict')
        republished = await self.command('publish_workflow', workflow_id=key, expected_revision=hidden['revision'])
        self.assertEqual(republished['version'], 2)
        final = (await self.state(workflow_id=key))['workflow']
        self.assertEqual([v['version'] for v in final['versions']], [2, 1])
        self.assertEqual(final['published']['name'], definition['name'])
        access = next(item for item in (await self.state('admin'))['access'] if item['principal_id'] == 'a')
        revoked = await self.command('save_access', access_id=access['id'], principal_kind='user', principal_id='a', system_id='EMS', factory_id='*', roles=['participant'], expected_revision=access['revision'])
        self.assertTrue(revoked['ok'], revoked)
        replay = await self.service.workspace_command(self.users['a'], body)
        self.assertFalse(replay['ok'])
        denied = await self.command('unpublish_workflow', actor='a', workflow_id=key, expected_revision=republished['revision'])
        self.assertFalse(denied['ok'])

    async def test_empty_initializer_restart_and_no_implicit_native_access(self):
        self.assertEqual((await self.state())['workflows'], [])
        with self.service._db() as db:
            catalog = json.loads(db.execute('SELECT published FROM catalog').fetchone()[0])
            self.assertEqual(catalog['nodes'], {}); self.assertEqual(catalog['skills'], {})
        self.service = self.new_service()
        self.assertEqual((await self.state())['runs'], [])
        self.assertEqual((await self.state('c'))['systems'], [])
        denied = await self.command('create_workflow', actor='c', system_id='EMS', name='무권한')
        self.assertEqual(denied['error']['code'], 'scope_forbidden')

    async def test_state_reuses_reads_without_changing_or_aliasing_selected_views(self):
        key, _, revision = await self.create(dependent=True)
        run = await self.start(key, revision)
        transactions = []
        original_db = self.service._db

        @contextmanager
        def traced_db(write=False):
            with original_db(write=write) as db:
                statements = []
                transactions.append(statements)
                db.set_trace_callback(statements.append)
                yield db

        with patch.object(self.service, '_db', traced_db):
            state = await self.state(system_id='EMS', workflow_id=key, run_id=run['id'])
        statements = transactions[-1]
        counts = Counter(statements)
        # Final state snapshot after Native awaits; people/evidence reads use
        # separate transactions. More jobs must not multiply these row reads.
        self.assertEqual(counts["SELECT * FROM work_access WHERE system_id='EMS' AND active=1"], 1)
        settings = [sql for sql in statements if sql.startswith('SELECT * FROM work_settings WHERE workflow_id=') and 'AND factory_id=' in sql]
        self.assertEqual(len(settings), 1)  # The missing default is reusable too.
        # A dependent job must not re-read the already loaded prerequisite.
        for table in ('work_jobs', 'work_decisions'):
            reads = [sql for sql in statements if f'FROM {table} WHERE run_id=' in sql]
            self.assertEqual(len(reads), 1, reads)
        self.assertFalse(any(sql.startswith(('INSERT ', 'UPDATE ', 'DELETE ')) for sql in statements))
        listed = next(item for item in state['runs'] if item['id'] == run['id'])
        self.assertEqual(state['run'], listed)
        self.assertIsNot(state['run']['jobs'], listed['jobs'])
        selected = next(item for item in state['workflows'] if item['id'] == key)
        self.assertEqual(state['workflow'], selected)
        self.assertIsNot(state['workflow']['draft'], selected['draft'])

    async def test_view_inputs_match_independent_execution_snapshots_without_copying_the_procedure_per_job(self):
        fields = [{'id': 'amount', 'type': 'number', 'scope': 'workflow', 'required': True},
                  {'id': 'parts', 'type': 'list', 'scope': 'run'}]
        key, _, revision = await self.create(fields=fields, dependent=True)
        saved = await self.command('save_settings', workflow_id=key, values={'amount': 0})
        self.assertTrue(saved['ok'], saved)
        run = await self.start(key, revision, inputs={'parts': ['a', 'b']})
        with patch.object(self.service, '_work_snapshot', side_effect=AssertionError('execution snapshot in list')):
            state = await self.state(run_id=run['id'])
        viewed = state['run']['jobs']['j']
        with self.service._db() as db:
            row = db.execute('SELECT * FROM work_runs WHERE id=?', (run['id'],)).fetchone()
            snapshot = self.service._work_snapshot(db, row, 'j')
            self.assertEqual(viewed['effective_inputs'], snapshot['inputs'])
            self.assertEqual(viewed['deadline'], snapshot['deadline'])
            self.assertEqual(viewed['settings_sources'], snapshot['settings_sources'])
            self.assertEqual(state['run']['jobs']['next']['effective_inputs'], {})
            viewed['effective_inputs']['parts'].append('edited')
            self.assertEqual(state['run']['inputs']['parts'], ['a', 'b'])
            self.assertEqual(state['runs'][0]['jobs']['j']['effective_inputs']['parts'], ['a', 'b'])
            snapshot['job']['name'] = 'changed'
            self.assertNotEqual(snapshot['definition']['nodes']['j']['name'], 'changed')
            self.assertEqual(self.service._work_snapshot(db, row, 'j')['inputs']['parts'], ['a', 'b'])

    async def test_state_reads_new_settings_after_a_missing_or_cached_value(self):
        key, _, revision = await self.create(fields=[{'id': 'n', 'type': 'number', 'scope': 'workflow', 'required': True}])
        run = await self.start(key, revision)
        query = dict(system_id='EMS', workflow_id=key, run_id=run['id'])
        self.assertEqual((await self.state(**query))['run']['jobs']['j']['effective_inputs'], {})
        for expected_revision, value in ((0, 0), (1, 8)):
            saved = await self.command('save_settings', workflow_id=key, values={'n': value}, expected_revision=expected_revision)
            self.assertTrue(saved['ok'], saved)
            state = await self.state(**query)
            self.assertEqual(state['run']['jobs']['j']['effective_inputs'], {'n': value})

    async def test_state_drops_evidence_scope_rows_before_native_await(self):
        key, _, revision = await self.create()
        run = await self.start(key, revision)
        native = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_native')

        async def revoke_while_reading(actor):
            await asyncio.sleep(0)
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_access SET active=0 WHERE principal_kind='user' AND principal_id='a'")
            return {'native_access': dict.fromkeys(('models', 'knowledge', 'prompts', 'skills', 'tools', 'admin'), False),
                    'native_access_available': True}

        with patch.object(native, 'native_workspace_access', revoke_while_reading):
            state = await self.service.workspace_state(self.users['a'], system_id='EMS', workflow_id=key, run_id=run['id'])
        self.assertEqual(state['error']['code'], 'scope_forbidden')
        self.assertNotIn('runs', state)

    async def test_initial_procedures_are_normal_editable_drafts_and_survive_restart(self):
        self.assertFalse((await self.state(system_id='EMS'))['initial_procedures_ready'])
        result = await self.command('initialize_procedures', actor='a', system_id='EMS')
        self.assertTrue(result['ok'], result)
        self.assertEqual(len(result['created_workflow_ids']), 3)
        state = await self.state(system_id='EMS')
        self.assertTrue(state['initial_procedures_ready'])
        self.assertEqual(len(state['workflows']), 3)
        selected = result['created_workflow_ids'][0]
        record = (await self.state(workflow_id=selected))['workflow']
        self.assertIsNone(record['published_version'])
        record['draft']['name'] = '사용자가 고친 절차'
        saved = await self.command('save_draft', actor='a', workflow_id=selected, expected_revision=1, definition=record['draft'])
        self.assertTrue(saved['ok'], saved)
        before = await self.state(workflow_id=selected)
        self.service = self.new_service()
        repeated = await self.command('initialize_procedures', actor='b', system_id='EMS')
        self.assertEqual(repeated['created_workflow_ids'], [])
        self.assertEqual((await self.state(workflow_id=selected))['workflow'], before['workflow'])
        self.assertEqual(len((await self.state(system_id='EMS'))['workflows']), 3)
        self.assertEqual((await self.state())['runs'], [])

    async def test_initial_procedures_preserve_existing_names_and_other_systems(self):
        original = await self.command('create_workflow', system_id='EMS', name='배포 산출물 점검')
        before = (await self.state(workflow_id=original['workflow_id']))['workflow']
        initialized = await self.command('initialize_procedures', system_id='EMS')
        self.assertEqual(len(initialized['created_workflow_ids']), 2)
        self.assertEqual((await self.state(workflow_id=original['workflow_id']))['workflow'], before)
        self.assertFalse((await self.state('admin', system_id='APC'))['initial_procedures_ready'])
        self.assertEqual((await self.state('admin', system_id='APC'))['workflows'], [])

    async def test_initial_procedures_do_not_recreate_removed_records(self):
        initialized = await self.command('initialize_procedures', system_id='EMS')
        with self.service._db(write=True) as db:
            db.execute('DELETE FROM work_definitions WHERE id=?', (initialized['created_workflow_ids'][0],))
        self.service = self.new_service()
        self.assertEqual((await self.command('initialize_procedures', system_id='EMS'))['created_workflow_ids'], [])
        self.assertEqual(len((await self.state(system_id='EMS'))['workflows']), 2)

    async def test_initial_procedures_require_current_system_manager_even_on_retry(self):
        denied = await self.command('initialize_procedures', actor='c', system_id='EMS')
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        denied = await self.command('initialize_procedures', actor='a', system_id='APC')
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        body = dict(action='initialize_procedures', request_id=str(uuid4()), expected_revision=0, system_id='EMS')
        result = await self.service.workspace_command(self.users['a'], body)
        self.assertTrue(result['ok'], result)
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_access SET roles='[\"reader\"]' WHERE principal_id='a'")
        denied = await self.service.workspace_command(self.users['a'], body)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')

    async def test_initial_procedures_roll_back_partial_failure(self):
        examples = workspace._procedure_examples()
        examples[-1]['definition']['category'] = 'invalid-category'
        with patch.object(workspace, '_procedure_examples', return_value=examples):
            result = await self.command('initialize_procedures', system_id='EMS')
        self.assertFalse(result['ok'])
        state = await self.state(system_id='EMS')
        self.assertFalse(state['initial_procedures_ready'])
        self.assertEqual(state['workflows'], [])
        self.assertEqual(len((await self.command('initialize_procedures', system_id='EMS'))['created_workflow_ids']), 3)

    async def test_native_menu_unavailable_preserves_separate_work_authority(self):
        # A standalone Work service must not infer Native access from its own
        # manager/admin grants when the Native permission provider is absent.
        with patch.dict(sys.modules, {'open_webui.models.config': None}):
            for actor in ('a', 'admin', 'c'):
                with self.subTest(actor=actor):
                    capabilities = (await self.state(actor))['capabilities']
                    self.assertEqual(capabilities['native_access'], {
                        key: False for key in ('models', 'knowledge', 'prompts', 'skills', 'tools', 'admin')})
                    self.assertFalse(capabilities['native_access_available'])
                    self.assertEqual(capabilities['can_author'], actor != 'c')
                    self.assertEqual(capabilities['is_admin'], actor == 'admin')

    async def test_native_menu_rechecks_actor_and_membership_after_permission_awaits(self):
        native = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_native')
        original_users, original_groups = deepcopy(self.users), deepcopy(self.memberships)
        for change, actor in (('role', 'admin'), ('groups', 'a'), ('pending', 'a')):
            with self.subTest(change=change):
                self.users, self.memberships = deepcopy(original_users), deepcopy(original_groups)

                async def changed_while_reading(user):
                    await asyncio.sleep(0)
                    if change == 'groups':
                        self.memberships[actor] = []
                    else:
                        self.users[actor]['role'] = 'user' if change == 'role' else 'pending'
                    return {'native_access': dict.fromkeys(
                        ('models', 'knowledge', 'prompts', 'skills', 'tools', 'admin'), True),
                        'native_access_available': True}

                with patch.object(native, 'native_workspace_access', changed_while_reading):
                    state = await self.service.workspace_state(self.users[actor])
                if change == 'pending':
                    self.assertEqual(state['error']['code'], 'unauthorized')
                    self.assertNotIn('capabilities', state)
                else:
                    self.assertTrue(state['ok'], state)
                    caps = state['capabilities']
                    self.assertFalse(any(caps['native_access'].values()))
                    self.assertFalse(caps['native_access_available'])
                    self.assertFalse(caps['is_admin'])
                    self.assertEqual(caps['can_author'], change == 'groups')
                    self.assertEqual(state['native_groups'], [])
                    self.assertFalse(any(person['value']['kind'] == 'group' for person in state['people']))
                    if change == 'role':
                        self.assertEqual([person['id'] for person in state['people']], ['admin'])

    async def test_people_hide_revoked_group_scope_in_the_same_response(self):
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_access SET active=0 WHERE principal_kind='user' AND principal_id='a'")
        grant = await self.command('save_access', principal_kind='group', principal_id='g',
                                   system_id='EMS', factory_id='*', roles=['viewer'])
        self.assertTrue(grant['ok'], grant)
        native = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_native')

        async def revoke(actor):
            await asyncio.sleep(0)
            self.memberships['a'] = []
            return {'native_access': {}, 'native_access_available': False}

        with patch.object(native, 'native_workspace_access', revoke):
            state = await self.state()
        self.assertEqual(state['systems'], [])
        self.assertEqual(state['native_groups'], [])
        self.assertEqual([person['value'] for person in state['people']], [{'kind': 'user', 'id': 'a'}])

    async def test_people_recheck_database_grants_even_when_identity_is_unchanged(self):
        native = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_native')

        async def revoke(actor):
            await asyncio.sleep(0)
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_access SET active=0 WHERE principal_kind='user' AND principal_id='a'")
            return {'native_access': {}, 'native_access_available': False}

        with patch.object(native, 'native_workspace_access', revoke):
            state = await self.state()
        self.assertEqual(state['systems'], [])
        self.assertEqual([group['id'] for group in state['native_groups']], ['g'])
        self.assertEqual([person['value'] for person in state['people']],
                         [{'kind': 'user', 'id': 'a'}, {'kind': 'group', 'id': 'g'}])

    async def test_people_keep_visible_factory_users_when_same_id_group_is_revoked(self):
        for factory in ('f1', 'f2'):
            await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory)
        for actor, factory in (('c', 'f1'), ('a', 'f1'), ('b', 'f2')):
            grant = await self.command('save_access', principal_kind='user', principal_id=actor,
                                       system_id='EMS', factory_id=factory, roles=['viewer'])
            self.assertTrue(grant['ok'], grant)
        self.memberships['c'] = ['a']
        self.service.group_list_lookup = lambda: [{'id': 'a', 'name': 'Same ID group'}]
        native = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_native')

        async def revoke(actor):
            await asyncio.sleep(0)
            self.memberships['c'] = []
            return {'native_access': {}, 'native_access_available': False}

        with patch.object(native, 'native_workspace_access', revoke):
            state = await self.state('c', system_id='EMS', factory_id='f1')
        self.assertEqual(state['native_groups'], [])
        self.assertEqual([person['value'] for person in state['people']],
                         [{'kind': 'user', 'id': 'a'}, {'kind': 'user', 'id': 'c'}])

    async def test_help_reads_the_shipped_single_source_without_persisting_a_copy(self):
        view = importlib.import_module(PACKAGE.__name__ + '.ees_workflow_view')
        source = ROOT / 'agent-pack/skills/ees-work-demo/scripts/workflow_help.json'
        expected = json.loads(source.read_text(encoding='utf-8'))
        actual = (await self.state())['help']
        self.assertEqual(actual['source'], expected['source'])
        self.assertEqual([{key: value for key, value in term.items() if key != 'evidence'}
                          for term in actual['terms']], expected['terms'])
        ids = [term['id'] for term in actual['terms']]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertTrue({'api_specification', 'connected_function', 'output_schema', 'connection_request'} <= set(ids))
        self.assertFalse({'direct_tool', 'reviewer', 'tool_states'} & set(ids))
        request = next(term for term in actual['terms'] if term['id'] == 'connection_request')
        self.assertIn('EES Web', request['summary'])
        for term in actual['terms']:
            self.assertTrue(set(term['related']) <= set(ids))
            self.assertEqual(term['evidence'], f"근거 · EES Workflow 도움말 ‘{term['name']}’")
        self.assertIn('도움말에 없는 내용', actual['answer_guidance']['unknown'])
        # Move the canonical source for this test only. The response must read
        # the changed file, not a duplicated hard-coded explanation or DB row.
        expected['terms'][0]['summary'] = '시험용 원본 변경'
        (Path(self.temp.name) / 'workflow_help.json').write_text(json.dumps(expected), encoding='utf-8')
        before = self.database.read_bytes()
        with patch.object(view, '__file__', str(Path(self.temp.name) / 'ees_workflow_view.py')):
            changed = await self.state()
        self.assertEqual(changed['help']['terms'][0]['summary'], '시험용 원본 변경')
        self.assertEqual(self.database.read_bytes(), before)
        self.assertEqual((await self.state())['help'], actual)

    async def test_procedure_examples_are_public_summaries_from_one_shipped_source(self):
        source = ROOT / 'agent-pack/skills/ees-work-demo/scripts/workflow_procedure_examples.json'
        examples = json.loads(source.read_text(encoding='utf-8'))
        before = self.database.read_bytes()
        state = await self.state('c')
        self.assertFalse(state['capabilities']['can_author'])
        self.assertEqual(state['workflows'], [])
        self.assertEqual(self.database.read_bytes(), before)
        summaries = state['procedure_examples']
        self.assertEqual([(item['id'], item['stage_count'], item['job_count']) for item in summaries],
            [('delivery_review', 4, 9), ('factory_rollout', 4, 6), ('daily_check', 1, 1)])
        self.assertTrue(all('definition' not in item and 'nodes' not in item for item in summaries))
        self.assertEqual([item['name'] for item in summaries], [item['name'] for item in examples])
        # A program-data edit must reach both the public summary and the draft
        # created by ID. Client-provided or duplicated template bodies cannot.
        examples[1]['name'] = '변경된 합성 예시'
        root = next(node for node in examples[1]['definition']['nodes'].values() if node['type'] == 'p')
        stage = examples[1]['definition']['nodes'][root['children'][0]]
        stage['name'] = '변경된 합성 단계'
        (Path(self.temp.name) / source.name).write_text(json.dumps(examples), encoding='utf-8')
        with patch.object(workspace, '__file__', str(Path(self.temp.name) / 'ees_workflow_workspace.py')):
            self.assertEqual((await self.state())['procedure_examples'][1]['stages'][0]['name'], '변경된 합성 단계')
            created = await self.command('create_workflow', system_id='EMS', template_id='factory_rollout')
        self.assertTrue(created['ok'], created)
        self.assertEqual(created['workflow']['draft']['name'], '변경된 합성 예시')
        self.assertIn('변경된 합성 단계', [node['name'] for node in created['workflow']['draft']['nodes'].values()])
        self.assertEqual((await self.state())['procedure_examples'], summaries)

    async def test_builtin_preview_reads_definition_without_creating_assets(self):
        before = self.database.read_bytes()
        result = await self.state('c', example_id='factory_rollout')
        self.assertEqual(result['procedure_example']['id'], 'factory_rollout')
        self.assertTrue(result['procedure_example']['definition']['nodes'])
        self.assertEqual(result['workflows'], [])
        self.assertEqual(result['runs'], [])
        self.assertEqual(self.database.read_bytes(), before)
        self.assertTrue(all('definition' not in item for item in result['procedure_examples']))
        missing = await self.service.workspace_state(self.users['c'], example_id='missing')
        self.assertEqual(missing['error']['code'], 'procedure_example_not_found')

    async def test_procedure_examples_create_fresh_unpublished_unconnected_drafts_only(self):
        existing_id, existing_definition, _ = await self.create()
        granted = await self.command('save_access', principal_kind='user', principal_id='c',
            system_id='EMS', factory_id='*', roles=['viewer'])
        self.assertTrue(granted['ok'], granted)
        protected = ('work_versions', 'work_runs', 'work_settings', 'work_schedules',
                     'work_schedule_slots', 'work_factories', 'work_tool_contracts')
        def snapshot():
            with self.service._db() as db:
                return {table: [tuple(row) for row in db.execute('SELECT * FROM ' + table)] for table in protected}
        before = snapshot()
        source = ROOT / 'agent-pack/skills/ees-work-demo/scripts/workflow_procedure_examples.json'
        original = source.read_bytes(); canonical = json.loads(original)
        used_ids, created_ids = set(), set()
        # 2026-11-02: examples carry no execution mode or schedule suggestion.
        for example, counts, category, scope in zip(canonical, [(4, 9), (4, 6), (1, 1)],
                ['ops', 'setup', 'ops'], [None, 'factory', None]):
            for attempt in range(2):
                name = example['name'] + ' 합성 초안 ' + str(attempt)
                result = await self.command('create_workflow', actor='a', system_id='EMS',
                    template_id=example['id'], name=name)
                self.assertTrue(result['ok'], result)
                record, key = result['workflow'], result['workflow_id']; definition = record['draft']
                self.assertIsNone(record['published_version'])
                self.assertEqual(result['revision'], 1)
                self.assertNotIn(key, created_ids); created_ids.add(key)
                nodes = definition['nodes']; self.assertTrue(set(nodes).isdisjoint(used_ids)); used_ids.update(nodes)
                self.assertTrue(set(nodes).isdisjoint(example['definition']['nodes']))
                self.assertEqual((sum(n['type'] == 't' for n in nodes.values()), sum(n['type'] == 'j' for n in nodes.values())), counts)
                self.assertEqual((definition['category'], definition.get('execution_scope')), (category, scope))
                self.assertNotIn('mode', definition)
                self.assertEqual(definition['system_id'], 'EMS')
                self.assertEqual(next(n['name'] for n in nodes.values() if n['type'] == 'p'), name)
                self.assertNotIn('schedule', definition)
                self.assertEqual(workspace.definition_check(definition, False)[0], [])
                tools = [node for node in nodes.values() if node.get('mode') == 'tool']
                self.assertTrue(tools)
                self.assertTrue(all(not node.get('tool_reference') and not node.get('tool_contract_id') for node in nodes.values()))
                self.assertTrue(all(not node.get('model_id') for node in nodes.values()))
                # Unconnected tool jobs no longer block publication; the check
                # warns per job and creating from an example still publishes nothing.
                checked = await self.command('validate_workflow', actor='a', workflow_id=key, expected_revision=1)
                self.assertTrue(checked['ok'], checked)
                self.assertEqual(checked['validation']['errors'], [])
                unconnected = [warning for warning in checked['validation']['warnings'] if '도구가 연결되지 않았습니다' in warning]
                self.assertEqual(sorted(warning.split(':')[0] for warning in unconnected), sorted(node['id'] for node in tools))
        self.assertEqual(snapshot(), before)
        self.assertEqual(source.read_bytes(), original)
        self.assertTrue(created_ids.isdisjoint({item['id'] for item in (await self.state('c'))['workflows']}))
        self.assertEqual((await self.state(workflow_id=existing_id))['workflow']['draft'], existing_definition)

    async def test_procedure_example_identifier_overrides_and_manager_scope_are_checked(self):
        for invalid in ('missing', '../workflow_help.json', '', None, False, {'id': 'daily_check'}):
            with self.subTest(template_id=invalid):
                result = await self.command('create_workflow', actor='a', system_id='EMS', template_id=invalid)
                self.assertEqual(result['error']['code'], 'procedure_example_not_found')
        for field, value in (('definition', {'nodes': {}}), ('nodes', {}), ('category', 'incident'),
                             ('mode', 'emergency'), ('execution_scope', 'system'), ('schedule', {})):
            result = await self.command('create_workflow', actor='a', system_id='EMS', template_id='daily_check', **{field: value})
            self.assertEqual(result['error']['code'], 'procedure_example_override')
        for actor, system in (('c', 'EMS'), ('a', 'FDC')):
            result = await self.command('create_workflow', actor=actor, system_id=system, template_id='daily_check')
            self.assertEqual(result['error']['code'], 'scope_forbidden')
        bad_revision = await self.command('create_workflow', actor='a', system_id='EMS',
            template_id='daily_check', expected_revision=1)
        self.assertEqual(bad_revision['error']['code'], 'revision_conflict')
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_definitions').fetchone()[0], 0)
        blank = await self.command('create_workflow', actor='a', system_id='EMS', name='이름만 정한 절차')
        self.assertTrue(blank['ok'], blank)
        definition = blank['workflow']['draft']
        self.assertEqual(definition['category'], 'ops')
        self.assertNotIn('mode', definition)
        self.assertNotIn('execution_scope', definition)
        self.assertEqual(len(definition['nodes']), 1)

    async def test_procedure_example_retry_keeps_one_draft_and_rechecks_manager_permission(self):
        body = {'action': 'create_workflow', 'system_id': 'EMS', 'template_id': 'factory_rollout',
                'name': '재시도 합성 초안', 'expected_revision': 0, 'request_id': 'example-retry'}
        first = await self.service.workspace_command(self.users['a'], body)
        self.assertTrue(first['ok'], first)
        self.assertEqual(await self.service.workspace_command(self.users['a'], body), first)
        changed = await self.service.workspace_command(self.users['a'], {**body, 'template_id': 'daily_check'})
        self.assertEqual(changed['error']['code'], 'request_conflict')
        grant = next(item for item in (await self.state('admin'))['access'] if item['principal_id'] == 'a')
        revoked = await self.command('save_access', access_id=grant['id'], system_id='EMS', factory_id='*',
            principal_kind='user', principal_id='a', roles=['viewer'], expected_revision=grant['revision'])
        self.assertTrue(revoked['ok'], revoked)
        replay = await self.service.workspace_command(self.users['a'], body)
        self.assertEqual(replay['error']['code'], 'scope_forbidden')
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_definitions').fetchone()[0], 1)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM work_audit WHERE action='create_workflow'").fetchone()[0], 1)

    async def test_versions_are_immutable_and_open_run_uses_original(self):
        key, definition, revision = await self.create()
        run = await self.start(key)
        definition['name'] = '변경된 이름'
        self.assertTrue((await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition))['ok'])
        self.assertTrue((await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1))['ok'])
        self.assertTrue((await self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1))['ok'])
        actual = (await self.state(run_id=run['id']))['run']
        self.assertEqual(actual['definition']['name'], '검증 절차'); self.assertEqual(actual['version'], 1)
        with self.assertRaises(sqlite3.IntegrityError):
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_versions SET hash='tampered'")

    async def test_copy_delivery_pipeline_remaps_only_definition_owned_references(self):
        key, definition, revision = await self.create(block='list_confirm', dependent=True)
        next_job = definition['nodes']['next']
        next_job.update(mode='ai', result_block='item_verdict', result_source_job_id='j', effect_job_id='j',
                        effect_criterion={'job_id': 'j', 'native_record': 'j'}, tool_contract_id='j',
                        tool_reference={'tool_id': 'j', 'function': 'j', 'content_hash': 'pinned'},
                        inputs=[{'id': 'j', 'type': 'text'}],
                        argument_bindings={'issues': {'result': {'job_id': 'j', 'path': ['items'], 'value_field': 'id', 'confirmed': True}},
                                           'field': {'input': 'j'}, 'literal': {'constant': {'job_id': 'j'}}})
        definition['factory_overrides'] = {'j': {'factory_id': 'j', 'note': 'j'}}
        definition['mode'] = 'periodic'
        definition['schedule'] = {'frequency': 'weekly', 'interval': 2, 'timezone': 'UTC',
            'anchor': '2026-10-06T09:00:00', 'weekday': 1,
            'stage_deadlines': {'t': {'offset_days': -8, 'end_offset_days': -6}}}
        saved = await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        self.assertTrue(saved['ok'], saved)
        copied = await self.command('copy_workflow', workflow_id=key, expected_revision=saved['revision'], name='Copied pipeline')
        self.assertTrue(copied['ok'], copied)
        actual = copied['workflow']['draft']; nodes = {node['name']: node for node in actual['nodes'].values()}
        source_id, target = nodes['작업']['id'], nodes['next']
        self.assertTrue(set(actual['nodes']).isdisjoint(definition['nodes']))
        self.assertEqual(target['deps'], [source_id])
        self.assertEqual(target['result_source_job_id'], source_id)
        self.assertEqual(target['effect_job_id'], source_id)
        self.assertEqual(target['effect_criterion'], {'job_id': source_id, 'native_record': 'j'})
        self.assertEqual(target['argument_bindings']['issues']['result']['job_id'], source_id)
        self.assertEqual(target['argument_bindings']['field'], {'input': 'j'})
        self.assertEqual(target['argument_bindings']['literal'], {'constant': {'job_id': 'j'}})
        self.assertEqual(target['inputs'][0]['id'], 'j'); self.assertEqual(target['tool_contract_id'], 'j')
        self.assertEqual(target['tool_reference'], next_job['tool_reference'])
        self.assertEqual(actual['factory_overrides'], {source_id: {'factory_id': 'j', 'note': 'j'}})
        self.assertEqual(actual['schedule']['stage_deadlines'], {nodes['단계']['id']: {'offset_days': -8, 'end_offset_days': -6}})
        self.assertEqual(actual['schedule']['anchor'], definition['schedule']['anchor'])
        self.assertEqual(workspace.definition_check(actual)[0], [])
        with self.service._db() as db:
            original = json.loads(db.execute('SELECT draft FROM work_definitions WHERE id=?', (key,)).fetchone()[0])
            versions = db.execute('SELECT COUNT(*) FROM work_versions WHERE workflow_id=?', (actual['id'],)).fetchone()[0]
        self.assertEqual(original, definition); self.assertEqual(versions, 0)

    async def test_draft_conflict_receipt_and_atomic_invalid_publish(self):
        result = await self.command('create_workflow', system_id='EMS', name='초안')
        body = {'action': 'save_draft', 'workflow_id': result['workflow_id'], 'definition': result['workflow']['draft'], 'expected_revision': 1, 'request_id': str(uuid4())}
        a = await self.service.workspace_command(self.users['admin'], body)
        b = await self.service.workspace_command(self.users['admin'], body)
        self.assertEqual(a, b)
        bad = await self.service.workspace_command(self.users['admin'], dict(body, definition={**body['definition'], 'name': '충돌'}))
        self.assertEqual(bad['error']['code'], 'request_conflict')
        stale = await self.command('save_draft', workflow_id=result['workflow_id'], definition=body['definition'], expected_revision=1)
        self.assertEqual(stale['error']['code'], 'revision_conflict')
        published = await self.command('publish_workflow', workflow_id=result['workflow_id'], expected_revision=2)
        self.assertTrue(published['ok'], published)
        with self.service._db() as db: self.assertEqual(db.execute('SELECT COUNT(*) FROM work_versions').fetchone()[0], 1)

    async def test_setting_precedence_false_zero_empty_and_attempt_snapshot(self):
        fields = [{'id': 'amount', 'type': 'number', 'scope': 'workflow', 'required': True}, {'id': 'enabled', 'type': 'boolean', 'scope': 'workflow'}, {'id': 'note', 'type': 'text', 'scope': 'run'}]
        key, _, revision = await self.create(fields=fields)
        factory = await self.command('save_factory', factory_id='factory-1', system_id='EMS', name='합성 공장', attributes={'line': 1})
        self.assertTrue(factory['ok'], factory)
        self.assertTrue((await self.command('save_settings', workflow_id=key, values={'amount': 5, 'enabled': True}))['ok'])
        self.assertTrue((await self.command('save_settings', workflow_id=key, factory_id='factory-1', values={'amount': 0, 'enabled': False}))['ok'])
        run = await self.start(key, factory_id='factory-1', inputs={'note': ''})
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
        self.assertEqual(attempt['inputs'], {'amount': 0, 'enabled': False, 'note': ''})
        self.assertEqual(attempt['snapshot']['settings_sources']['amount']['scope'], 'factory')
        await self.command('save_settings', workflow_id=key, factory_id='factory-1', values={'amount': 99}, expected_revision=1)
        with self.service._db() as db:
            saved = json.loads(db.execute('SELECT snapshot FROM work_attempts WHERE id=?', (attempt['id'],)).fetchone()[0])
        self.assertEqual(saved['inputs']['amount'], 0)
        forbidden = await self.command('save_inputs', actor='a', run_id=run['id'], expected_revision=2, inputs={'pat': 'not-a-real-secret'})
        self.assertEqual(forbidden['error']['code'], 'secret_forbidden')

    async def test_changed_setting_scope_allows_publication_but_blocks_new_run_until_cleared(self):
        for scope in ('run', 'factory', 'deleted'):
            with self.subTest(scope=scope):
                key, definition, revision = await self.create(fields=[{'id': 'target', 'type': 'text', 'scope': 'workflow'}])
                saved = await self.command('save_settings', workflow_id=key, values={'target': 'old shared target'})
                self.assertTrue(saved['ok'], saved)
                definition['nodes']['j']['inputs'] = [] if scope == 'deleted' else [{'id': 'target', 'type': 'text', 'scope': scope}]
                saved = await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
                self.assertTrue(saved['ok'], saved)
                published = await self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
                self.assertTrue(published['ok'], published)
                self.assertIn(key, {item['id'] for item in (await self.state())['workflows']})
                if scope == 'deleted':
                    # 2026-11-24 (mock 21): saving no longer publishes, so a stored setting may
                    # belong to the saved draft or another version. One this version does
                    # not declare is never read by its run and no longer blocks the start.
                    run = await self.start(key, revision=published['revision'])
                else:
                    blocked = await self.command('start_run', actor='a', workflow_id=key, expected_revision=published['revision'])
                    self.assertEqual(blocked.get('error', {}).get('code'), 'execution_not_ready', blocked)
                    self.assertIn('저장 범위', blocked['error']['message'])
                    with self.service._db() as db:
                        self.assertEqual(db.execute('SELECT COUNT(*) FROM work_runs WHERE workflow_id=?', (key,)).fetchone()[0], 0)
                    cleared = await self.command('save_settings', workflow_id=key, values={}, expected_revision=1)
                    self.assertTrue(cleared['ok'], cleared)
                    run = await self.start(key, revision=published['revision'])
                with self.service._db() as db:
                    row = db.execute('SELECT * FROM work_runs WHERE id=?', (run['id'],)).fetchone()
                    self.assertNotIn('target', self.service._work_snapshot(db, row, 'j')['inputs'])

    async def test_incompatible_setting_in_another_factory_does_not_block_current_factory(self):
        for factory in ('factory-1', 'factory-2'):
            self.assertTrue((await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory))['ok'])
        key, definition, revision = await self.create(fields=[{'id': 'target', 'type': 'text', 'scope': 'workflow'}])
        self.assertTrue((await self.command('save_settings', workflow_id=key, factory_id='factory-1', values={'target': 'old target'}))['ok'])
        definition['nodes']['j']['inputs'][0]['scope'] = 'run'
        saved = await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        blocked = await self.command('start_run', actor='a', workflow_id=key, factory_id='factory-1', expected_revision=published['revision'])
        self.assertEqual(blocked.get('error', {}).get('code'), 'execution_not_ready', blocked)
        run = await self.start(key, revision=published['revision'], factory_id='factory-2')
        self.assertEqual(run['factory_id'], 'factory-2')

    async def test_human_confirmation_retry_invalidates_only_dependents_and_history(self):
        key, _, _ = await self.create(dependent=True)
        run = await self.start(key)
        for job in ('j', 'next', 'independent'):
            result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id=job, expected_revision=run['revision'])
            self.assertTrue(result['ok'], result); run = result['run']
        self.assertEqual(run['progress']['completed'], 3)
        self.assertFalse(run['jobs']['next']['result_stale'])
        with self.service._db() as db:
            statements = []
            db.set_trace_callback(statements.append)
            row = db.execute('SELECT * FROM work_runs WHERE id=?', (run['id'],)).fetchone()
            viewed = self.service._work_run_view(db, self.users['a'], {'g'}, row, read={})
        self.assertEqual(viewed['jobs'], run['jobs'])
        for table in ('work_jobs', 'work_decisions'):
            reads = [sql for sql in statements if f'FROM {table} WHERE run_id=' in sql]
            self.assertEqual(len(reads), 1, reads)
        self.assertEqual(sum('FROM work_review_revisions ' in sql for sql in statements), 1)
        rerun = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'])
        self.assertTrue(rerun['ok'], rerun); run = rerun['run']
        self.assertEqual(run['jobs']['next']['status'], 'review_required')
        self.assertTrue(run['jobs']['next']['result_stale'])
        self.assertFalse(run['jobs']['independent']['result_stale'])
        self.assertEqual(run['jobs']['independent']['status'], 'completed')
        self.assertEqual(len([attempt for attempt in run['attempts'] if attempt['job_id'] == 'j']), 2)
        self.assertEqual(len(run['jobs']['j']['decisions']), 2)

    async def test_private_runs_chat_links_and_ui_state_are_isolated(self):
        # The historical test ID stays: runs are shared, chats/UI are private.
        key, _, _ = await self.create()
        run = await self.start(key)
        self.assertEqual([item['id'] for item in (await self.state('b'))['runs']], [run['id']])
        self.assertEqual((await self.state('b', run_id=run['id']))['run']['id'], run['id'])
        denied = await self.service.workspace_state(self.users['c'], run_id=run['id'])
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        bad_chat = await self.command('link_chat', actor='a', run_id=run['id'], chat_id='chat-b', expected_revision=1)
        self.assertEqual(bad_chat['error']['code'], 'chat_forbidden')
        good = await self.command('link_chat', actor='a', run_id=run['id'], chat_id='chat-a', expected_revision=1)
        self.assertTrue(good['ok'], good)
        good = await self.command('link_chat', actor='b', run_id=run['id'], chat_id='chat-b', expected_revision=1)
        self.assertTrue(good['ok'], good)
        for actor, other in (('a', 'b'), ('b', 'a')):
            visible = await self.state(actor, run_id=run['id'], workflow_id=key)
            self.assertIn('chat-' + actor, json.dumps(visible))
            self.assertNotIn('chat-' + other, json.dumps(visible))
        self.assertTrue((await self.command('save_ui', actor='a', state={'selection': {'run_id': run['id']}, 'scroll': 23}))['ok'])
        self.assertEqual((await self.state('b'))['ui_state']['state'], {})

    async def test_selected_workflow_run_and_scope_must_describe_same_target(self):
        first, _, _ = await self.create(); second, _, _ = await self.create()
        for key in ('f1', 'f2'):
            await self.command('save_factory', factory_id=key, system_id='EMS', name=key, attributes={})
        await self.command('save_factory', factory_id='fdc', system_id='FDC', name='fdc', attributes={})
        run = await self.start(first, actor='admin', factory_id='f1')
        for query in ({'workflow_id': second, 'run_id': run['id']},
                      {'workflow_id': first, 'system_id': 'FDC'},
                      {'run_id': run['id'], 'system_id': 'FDC'},
                      {'run_id': run['id'], 'factory_id': 'f2'},
                      {'workflow_id': first, 'factory_id': 'fdc'}):
            with self.subTest(query=query):
                result = await self.service.workspace_state(self.users['admin'], **query)
                self.assertEqual(result['error']['code'], 'target_mismatch', result)
                self.assertNotIn('run', result); self.assertNotIn('workflow', result)
        same = await self.state('admin', workflow_id=first, run_id=run['id'], system_id='EMS', factory_id='f1')
        self.assertEqual(same['run']['workflow_id'], same['workflow']['id'])

    async def test_upstream_retry_while_dependent_runs_preserves_result_but_requires_review(self):
        key, definition, revision = await self.create(dependent=True)
        definition['nodes']['next']['human_confirmation'] = False
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=revision+2)
        done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'])
        run = done['run']; old_source = run['jobs']['j']['current_attempt']
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            downstream = self.service._work_begin_attempt(db, actor, groups, run['id'], 'next', run['revision'])
        retry = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=downstream['revision'])
        self.assertTrue(retry['ok'], retry)
        self.assertNotEqual(retry['run']['jobs']['j']['current_attempt'], old_source)
        with self.service._db(write=True) as db:
            finished = self.service._work_finish_attempt(db, downstream['id'], 'succeeded', {'observed': 'old evidence'})
        self.assertEqual(finished['status'], 'review_required')
        actual = (await self.state(run_id=run['id']))['run']
        saved = next(item for item in actual['attempts'] if item['id'] == downstream['id'])
        self.assertEqual(saved['status'], 'succeeded'); self.assertEqual(saved['result'], {'observed': 'old evidence'})
        self.assertEqual(saved['snapshot']['prerequisite_sources']['j']['attempt_id'], old_source)
        self.assertTrue(actual['jobs']['next']['result_stale'])
        denied = await self.command('decide', actor='a', run_id=run['id'], job_id='next', result_revision=1, verdict='completed', expected_revision=actual['revision'])
        self.assertEqual(denied['error']['code'], 'stale_result')

    async def test_old_waiting_result_cannot_be_confirmed_after_upstream_retry(self):
        key, _, _ = await self.create(dependent=True); run = await self.start(key)
        done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            downstream = self.service._work_begin_attempt(db, actor, groups, run['id'], 'next', done['revision'])
            self.service._work_finish_attempt(db, downstream['id'], 'succeeded', {'old': 'unconfirmed'})
        before = (await self.state(run_id=run['id']))['run']
        retry = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=before['revision'])
        denied = await self.command('decide', actor='a', run_id=run['id'], job_id='next', result_revision=1, verdict='completed', expected_revision=retry['revision'])
        self.assertEqual(denied['error']['code'], 'stale_result')
        current = (await self.state(run_id=run['id']))['run']
        self.assertEqual(current['jobs']['next']['decisions'], [])
        self.assertEqual(current['jobs']['next']['status'], 'review_required')

    async def test_transitive_source_retry_keeps_inflight_unknown_as_unknown(self):
        key, definition, revision = await self.create(dependent=True)
        definition['nodes']['independent']['deps'] = ['next']
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=revision+2)
        for job in ('j', 'next'):
            result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id=job, expected_revision=run['revision'])
            self.assertTrue(result['ok'], result); run = result['run']
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'independent', run['revision'])
        self.assertEqual(set(attempt['snapshot']['prerequisite_sources']), {'j', 'next'})
        retry = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=attempt['revision'])
        self.assertTrue(retry['ok'], retry)
        with self.service._db(write=True) as db:
            finished = self.service._work_finish_attempt(db, attempt['id'], 'unknown', {'error': {'code': 'response_lost'}})
        self.assertEqual(finished['status'], 'unknown')
        current = (await self.state(run_id=run['id']))['run']
        self.assertEqual(current['jobs']['independent']['status'], 'unknown')
        self.assertTrue(current['jobs']['independent']['result_stale'])

    async def test_inherited_stage_dependencies_cannot_publish_a_job_cycle(self):
        key, definition, _ = await self.create(dependent=True)
        root = next(node for node in definition['nodes'].values() if node['type'] == 'p')
        root['children'].append('stage2')
        definition['nodes']['stage2'] = {'id': 'stage2', 'type': 't', 'name': 'stage2', 'parent': root['id'], 'children': ['next'], 'deps': []}
        definition['nodes']['t']['children'].remove('next')
        definition['nodes']['t']['deps'] = ['stage2']
        definition['nodes']['next']['parent'] = 'stage2'
        # Raw edges t -> stage2 and next -> j have no literal cycle, but
        # expanding stages makes j -> next -> j and must fail publication.
        errors, _ = workspace.definition_check(definition)
        self.assertTrue(any('P/T' in error and '순환' in error for error in errors), errors)

    async def test_group_task_claim_is_atomic_and_membership_revocation_blocks(self):
        key, _, _ = await self.create()
        run = await self.start(key, sharing={'group_ids': ['g']})
        self.assertEqual([item['id'] for item in (await self.state('b'))['runs']], [run['id']])
        self.assertIsNone((await self.state('b', run_id=run['id']))['run']['jobs']['j']['claim_actor'])
        claimed = await self.command('claim_task', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertTrue(claimed['ok'], claimed)
        conflict = await self.command('claim_task', actor='b', run_id=run['id'], job_id='j', expected_revision=claimed['revision'])
        self.assertEqual(conflict['error']['code'], 'task_claimed')
        self.memberships['b'] = []
        self.assertEqual([item['id'] for item in (await self.state('b'))['runs']], [run['id']])
        # Losing Native membership alone does not revoke an explicit user grant.
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_access SET active=0 WHERE principal_kind='user' AND principal_id='b'")
        self.assertEqual((await self.state('b'))['runs'], [])

    def test_factory_condition_preview_marks_broken_saved_ancestry_unknown(self):
        self.assertEqual(workspace._factory_condition_results({}, {}), {})
        damaged = {'nodes': {
            'cycle': {'type': 't', 'parent': 'cycle'},
            'orphan': {'type': 'j', 'parent': 'absent'},
            'broken': {'type': 't', 'parent': []},
            'invalid': {'type': 'p', 'condition': {'unsupported': 'operator'}},
            'malformed': 'old data',
        }}
        self.assertEqual(workspace._factory_condition_results(damaged, {}), dict.fromkeys(damaged['nodes']))

    async def test_factory_authoring_preview_uses_visible_definition_and_never_starts_a_run(self):
        for site, active in [('site-a', False), ('site-b', True)]:
            self.assertTrue((await self.command('save_factory', factory_id=site, system_id='EMS',
                                               name=site, attributes={'active': active}))['ok'])
        granted = await self.command('save_access', principal_kind='user', principal_id='c',
                                     system_id='EMS', factory_id='site-a', roles=['viewer'])
        self.assertTrue(granted['ok'])
        key, draft, revision = await self.create()
        root = draft['nodes']['t']['parent']
        draft['execution_scope'] = 'factory'
        draft['nodes']['t']['condition'] = {'field': 'active', 'op': 'eq', 'value': True}
        draft['nodes']['j']['condition'] = {'field': 'missing', 'op': 'eq', 'value': True}
        saved = await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=draft)
        self.assertTrue(saved['ok'])
        query = dict(workflow_id=key, system_id='EMS')
        for site, stage, job in [('site-a', False, False), ('site-b', True, None)]:
            for _ in range(2):
                selected = (await self.state('admin', **query, factory_id=site))['workflow']
                self.assertEqual(selected['factory_preview'], {'factory_id': site, 'revision': saved['revision'],
                                                              'conditions': {root: True, 't': stage, 'j': job}})
        # Viewer sees only the published version, which predates these two predicates.
        visible = (await self.state('c', **query, factory_id='site-a'))['workflow']
        self.assertNotIn('draft', visible)
        self.assertTrue(all(visible['factory_preview']['conditions'].values()))
        denied = await self.service.workspace_state(self.users['c'], **query, factory_id='site-b')
        self.assertFalse(denied['ok'])
        self.assertNotIn('factory_preview', (await self.state('admin', **query))['workflow'])
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_runs').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_attempts').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT revision FROM work_definitions WHERE id=?', (key,)).fetchone()[0],
                             saved['revision'])

    async def test_factory_unknown_is_blocked_not_excluded_and_conditions_safe(self):
        key, definition, revision = await self.create()
        definition['nodes']['j']['condition'] = {'field': 'tier', 'op': 'eq', 'value': 'production'}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1)
        run = await self.start(key, revision=revision + 2)
        self.assertEqual(run['jobs']['j']['status'], 'blocked')
        self.assertEqual(run['progress']['excluded'], 0)
        result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertEqual(result['error']['code'], 'factory_condition_unknown')
        definition['nodes']['j']['condition'] = {'eval': '__import__("os")'}
        self.assertTrue(workspace.definition_check(definition)[0])

    async def test_partial_result_item_decisions_cannot_create_success(self):
        key, _, _ = await self.create(block='item_verdict')
        run = await self.start(key)
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
            self.service._work_finish_attempt(db, attempt['id'], 'partial', {'items': [{'id': 'cr-1'}, {'id': 'cr-2'}]})
        run = (await self.state(run_id=run['id']))['run']
        for item in ('cr-1', 'cr-2'):
            result = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id=item, verdict='completed', expected_revision=run['revision'], result_revision=run['jobs']['j']['result_revision'])
            self.assertTrue(result['ok'], result); run = result['run']
        self.assertEqual(run['jobs']['j']['status'], 'partial')
        close = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=run['revision'])
        self.assertEqual(close['error']['code'], 'completion_required')

    async def test_closed_run_is_read_only_and_historical_progress_survives_restart(self):
        key, _, _ = await self.create()
        run = await self.start(key)
        result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertTrue(result['ok'], result)
        closed = await self.command('close_run', actor='a', run_id=run['id'], expected_revision=result['revision'])
        self.assertTrue(closed['ok'], closed)
        self.service = self.new_service()
        saved = (await self.state(run_id=run['id']))['run']; self.assertEqual(saved['progress']['completed'], 1)
        fail = await self.command('save_inputs', actor='a', run_id=run['id'], inputs={}, expected_revision=saved['revision'])
        self.assertEqual(fail['error']['code'], 'run_closed')

    async def test_missing_schema_is_not_silently_initialized(self):
        with self.service._db(write=True) as db: db.execute('DROP TABLE work_ui')
        with self.assertRaises(workflow.WorkflowError) as failure: self.new_service()
        self.assertEqual(failure.exception.code, 'workspace_corrupt')

    async def test_factory_specific_members_do_not_gain_all_factory_authority(self):
        key, _, _ = await self.create()
        for factory in ('f1', 'f2'):
            self.assertTrue((await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory, attributes={}))['ok'])
        self.assertTrue((await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='f1', roles=['participant']))['ok'])
        state = await self.state('c', system_id='EMS')
        self.assertEqual([item['id'] for item in state['factories']], ['f1'])
        self.assertEqual([item['id'] for item in state['workflows']], [key])
        denied = await self.command('start_run', actor='c', workflow_id=key, factory_id='', expected_revision=3)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        run = await self.start(key, actor='c', factory_id='f1')
        self.assertEqual(run['factory_id'], 'f1')
        denied = await self.command('start_run', actor='c', workflow_id=key, factory_id='f2', expected_revision=3)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')

    async def test_input_change_during_execution_preserves_snapshot_and_requires_recheck(self):
        key, _, _ = await self.create(fields=[{'id': 'text', 'type': 'text', 'scope': 'run'}])
        run = await self.start(key, inputs={'text': 'before'})
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
        saved = await self.command('save_inputs', actor='a', run_id=run['id'], inputs={'text': 'after'}, expected_revision=2)
        self.assertTrue(saved['ok'], saved)
        with self.service._db(write=True) as db:
            result = self.service._work_finish_attempt(db, attempt['id'], 'succeeded', {'answer': 'old evidence'})
        self.assertEqual(result['status'], 'review_required')
        run = (await self.state(run_id=run['id']))['run']
        self.assertTrue(run['jobs']['j']['result_stale'])
        self.assertEqual(run['attempts'][0]['inputs']['text'], 'before')
        failure = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id='job', verdict='completed', result_revision=1, expected_revision=run['revision'])
        self.assertEqual(failure['error']['code'], 'stale_result')
        with self.assertRaises(sqlite3.IntegrityError):
            with self.service._db(write=True) as db:
                db.execute("UPDATE work_attempts SET result='{}' WHERE id=?", (attempt['id'],))

    async def test_native_id_validation_and_corrupt_draft_are_not_replaced(self):
        nonexistent = await self.command('save_access', principal_kind='user', principal_id='not-native', system_id='EMS', factory_id='*', roles=['participant'])
        self.assertEqual(nonexistent['error']['code'], 'native_user_required')
        key, _, _ = await self.create()
        with self.service._db(write=True) as db: db.execute("UPDATE work_definitions SET draft='broken json' WHERE id=?", (key,))
        self.service = self.new_service()
        state = await self.service.workspace_state(self.users['admin'], workflow_id=key)
        self.assertFalse(state['ok'])
        with self.service._db() as db: self.assertEqual(db.execute('SELECT draft FROM work_definitions WHERE id=?', (key,)).fetchone()[0], 'broken json')

    async def test_stale_per_item_decision_cannot_confirm_new_attempt(self):
        key, _, _ = await self.create(block='item_verdict')
        run = await self.start(key)
        actor, _, groups = await self.service._work_actor(self.users['a'])
        for version in (1, 2):
            run = (await self.state(run_id=run['id']))['run']
            with self.service._db(write=True) as db:
                attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', run['revision'])
                self.service._work_finish_attempt(db, attempt['id'], 'succeeded', {'items': [{'id': 'cr-1'}]})
        run = (await self.state(run_id=run['id']))['run']
        stale = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id='cr-1', verdict='completed', expected_revision=run['revision'], result_revision=1)
        self.assertEqual(stale['error']['code'], 'result_revision_conflict')
        good = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id='cr-1', verdict='completed', expected_revision=run['revision'], result_revision=2)
        self.assertTrue(good['ok'], good)

    async def test_list_amendment_creates_new_evidence_preserves_original_and_reason(self):
        key, _, _ = await self.create(block='list_confirm')
        run = await self.start(key)
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
            self.service._work_finish_attempt(db, attempt['id'], 'succeeded', {'items': [{'id': 'cr-1', 'title': 'original'}]})
        run = (await self.state(run_id=run['id']))['run']
        result = await self.command('amend_items', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'], result_revision=1, items=[{'id': 'cr-2', 'title': '추가'}], reason='누락 건 보완')
        self.assertTrue(result['ok'], result)
        attempts = result['run']['attempts']; self.assertEqual(len(attempts), 2)
        self.assertEqual(attempts[0]['result']['items'][0]['id'], 'cr-1')
        self.assertEqual(attempts[1]['result']['amendment']['removed_ids'], ['cr-1'])
        self.assertEqual(attempts[1]['result']['amendment']['added_ids'], ['cr-2'])
        self.assertEqual(attempts[1]['result']['items'][0]['source']['kind'], 'human_added')
        self.assertEqual(result['run']['jobs']['j']['status'], 'waiting_confirmation')

    async def test_person_field_requires_actual_native_id(self):
        key, _, _ = await self.create(fields=[{'id': 'person', 'type': 'person', 'scope': 'run'}])
        invalid = await self.command('start_run', actor='a', workflow_id=key, expected_revision=3, inputs={'person': {'kind': 'user', 'id': 'not-native'}})
        self.assertEqual(invalid['error']['code'], 'native_user_required')
        run = await self.start(key, inputs={'person': {'kind': 'group', 'id': 'g'}})
        self.assertEqual(run['inputs']['person']['id'], 'g')

    async def test_settings_change_reopens_active_only_and_frozen_history_uses_old_value(self):
        key, _, _ = await self.create(fields=[{'id': 'n', 'type': 'number', 'scope': 'workflow', 'required': True}])
        await self.command('save_settings', workflow_id=key, values={'n': 1})
        closed = await self.start(key)
        done = await self.command('human_confirm', actor='a', run_id=closed['id'], job_id='j', expected_revision=1)
        await self.command('close_run', actor='a', run_id=closed['id'], expected_revision=done['revision'])
        active = await self.start(key)
        done = await self.command('human_confirm', actor='a', run_id=active['id'], job_id='j', expected_revision=1)
        await self.command('save_settings', workflow_id=key, values={'n': 2}, expected_revision=1)
        history = (await self.state(run_id=closed['id']))['run']; current = (await self.state(run_id=active['id']))['run']
        self.assertEqual(history['jobs']['j']['effective_inputs']['n'], 1)
        self.assertEqual(history['jobs']['j']['status'], 'completed')
        self.assertEqual(current['jobs']['j']['status'], 'review_required')
        self.assertEqual(current['jobs']['j']['effective_inputs']['n'], 2)

    async def test_two_connections_compete_for_one_group_task_without_double_claim(self):
        from concurrent.futures import ThreadPoolExecutor
        key, _, _ = await self.create(); run = await self.start(key, sharing={'group_ids': ['g']})
        second = self.new_service()
        def claim(service, actor):
            return asyncio.run(service.workspace_command(self.users[actor], {'action': 'claim_task', 'request_id': str(uuid4()), 'expected_revision': 1, 'run_id': run['id'], 'job_id': 'j'}))
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(claim, self.service, 'a'); other = pool.submit(claim, second, 'b')
            results = [first.result(), other.result()]
        self.assertEqual(sum(result['ok'] for result in results), 1, results)
        self.assertEqual([result['error']['code'] for result in results if not result['ok']], ['revision_conflict'])

    async def test_migration_preserves_legacy_bytes_and_rolls_back_partial_failure(self):
        from unittest.mock import patch
        published = '{"version":1,"nodes":{},"tools":{},"skills":{},"sites":{},"roots":{"setup":[],"ops":[],"incident":[]},"systems":["EMS","APC","FDC","EGIS","EPT"]}'
        draft = published.replace('"version":1', '"version":2')
        case = '{"id":"historical-private","owner":"a","mock":true,"record":"원본 보존"}'
        with self.service._db(write=True) as db:
            db.execute('UPDATE catalog SET published=?,draft=?,revision=7,validated=6 WHERE id=1', (published, draft))
            db.execute('INSERT INTO cases VALUES(?,?,NULL,?)', ('historical-private', 'a', case))
            db.execute('CREATE TABLE user_extension(id TEXT PRIMARY KEY,data TEXT)')
            db.execute('INSERT INTO user_extension VALUES(?,?)', ('keep', 'user owned'))
        self.service = self.new_service()
        with self.service._db() as db:
            self.assertEqual(tuple(db.execute('SELECT published,draft,revision,validated FROM catalog').fetchone()), (published, draft, 7, 6))
            self.assertEqual(db.execute('SELECT data FROM cases WHERE id=?', ('historical-private',)).fetchone()[0], case)
            archived = db.execute('SELECT published,draft,revision,validated FROM authoring_legacy WHERE revision=7').fetchone()
            self.assertEqual(tuple(archived), (published, draft, 7, 6))
            self.assertEqual(db.execute('SELECT data FROM user_extension').fetchone()[0], 'user owned')
        def fail_migration(subject, db):
            db.execute('CREATE TABLE incomplete_upgrade(id TEXT)')
            db.execute('UPDATE catalog SET revision=99')
            raise RuntimeError('synthetic migration failure')
        with patch.object(workspace.WorkspaceMixin, '_init_workspace', fail_migration):
            with self.assertRaisesRegex(RuntimeError, 'synthetic migration failure'):
                self.new_service()
        with self.service._db() as db:
            self.assertIsNone(db.execute("SELECT name FROM sqlite_master WHERE name='incomplete_upgrade'").fetchone())
            self.assertEqual(tuple(db.execute('SELECT published,draft,revision,validated FROM catalog').fetchone()), (published, draft, 7, 6))
            self.assertEqual(db.execute('SELECT data FROM cases WHERE id=?', ('historical-private',)).fetchone()[0], case)

    async def test_publish_lost_response_replay_after_revision_changed_is_idempotent(self):
        key, definition, revision = await self.create()
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        body = {'action': 'publish_workflow', 'workflow_id': key, 'request_id': str(uuid4()), 'expected_revision': revision + 1}
        first = await self.service.workspace_command(self.users['admin'], body)
        second = await self.service.workspace_command(self.users['admin'], body)
        self.assertTrue(first['ok'], first)
        self.assertEqual(first, second)
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_versions WHERE workflow_id=?', (key,)).fetchone()[0], 2)

    async def test_native_skill_revision_is_checked_at_publication_and_body_not_copied(self):
        assets = {'tools': [], 'skills': [{'id': 'native-skill', 'name': '사용자 지침'}], 'skill_bodies': {'native-skill': 'private instruction one'}, 'skill_versions': {'native-skill': 1}, 'available': True}
        self.service.asset_lookup = lambda actor: deepcopy(assets)
        key, definition, revision = await self.create()
        definition['nodes']['j']['skills'] = ['native-skill']
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        checked = await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        self.assertFalse(checked['validation']['errors'], checked)
        assets['skill_versions']['native-skill'] = 2
        assets['skill_bodies']['native-skill'] = 'private instruction two'
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1)
        self.assertTrue(published['ok'], published)
        state = await self.state(workflow_id=key)
        ref = state['workflow']['published']['resource_versions']['skills']['native-skill']
        self.assertEqual(ref['revision'], 2)
        self.assertNotIn('private instruction', json.dumps(state['workflow']['published']))

    async def test_native_authority_revoked_during_registry_await_cannot_publish(self):
        assets = {'tools': [], 'skills': [{'id': 'native-skill', 'name': '지침'}], 'skill_bodies': {'native-skill': 'instruction'}, 'skill_versions': {'native-skill': 1}, 'available': True}
        self.service.asset_lookup = lambda actor: deepcopy(assets)
        key, definition, revision = await self.create()
        definition['nodes']['j']['skills'] = ['native-skill']
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        async def revoked(actor):
            self.users['admin']['role'] = 'pending'
            return deepcopy(assets)
        self.service.asset_lookup = revoked
        result = await self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1)
        self.assertEqual(result['error']['code'], 'unauthorized')
        with self.service._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_versions WHERE workflow_id=?', (key,)).fetchone()[0], 1)

    async def dynamic_fixture(self):
        class ChoiceBridge:
            def __init__(inner):
                inner.calls = []; inner.allowed = True; inner.partial = False; inner.after_call = None
            async def check(inner, actor, reference):
                if not inner.allowed: raise workflow.WorkflowError('native_access_denied', '권한이 없습니다.')
                return {'reference': reference}
            async def invoke(inner, actor, reference, arguments, context):
                inner.calls.append((actor['id'], deepcopy(arguments)))
                if inner.after_call: inner.after_call()
                return {'status': 'succeeded', 'completeness': 'partial' if inner.partial else 'complete', 'data': {'statuses': [{'id': '1', 'name': '검토', 'private_extra': 'must not leak'}, {'id': '2', 'name': '승인'}]}}
        bridge = ChoiceBridge(); self.service.operations.bridge = bridge
        fields = [{'id': 'project', 'type': 'single', 'options': ['ALLOWED'], 'required': True},
                  {'id': 'status', 'type': 'single', 'required': True, 'options_source': 'tool', 'depends_on': ['project'],
                   'options_query': {'reference': {'tool_id': 'native', 'function': 'metadata', 'content_hash': 'pinned'}, 'argument_bindings': {'project_key': {'input': 'project'}}, 'result_path': ['statuses'], 'value_field': 'id', 'label_field': 'name'}}]
        key, definition, revision = await self.create(fields=fields)
        run = await self.start(key, inputs={'project': 'ALLOWED', 'status': '1'})
        return bridge, key, definition, run

    async def test_dynamic_native_choices_bind_dependencies_and_snapshot_actual_options(self):
        bridge, key, definition, run = await self.dynamic_fixture()
        result = await self.service.input_options(self.users['a'], {'run_id': run['id'], 'job_id': 'j', 'field_id': 'status'})
        self.assertTrue(result['ok'], result)
        self.assertEqual(result['options'], [{'id': '1', 'name': '검토'}, {'id': '2', 'name': '승인'}])
        self.assertEqual(bridge.calls[-1], ('a', {'project_key': 'ALLOWED'}))
        self.assertNotIn('private_extra', json.dumps(result))
        finished = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'])
        self.assertTrue(finished['ok'], finished)
        choices = finished['run']['attempts'][0]['snapshot']['options']['status']
        self.assertEqual(choices['options'], result['options'])
        self.assertEqual(choices['source']['reference']['content_hash'], 'pinned')

    async def test_dynamic_invalid_choice_partial_and_revocation_never_fall_back_static(self):
        bridge, _, _, run = await self.dynamic_fixture()
        saved = await self.command('save_inputs', actor='a', run_id=run['id'], inputs={'project': 'ALLOWED', 'status': 'not-allowed'}, expected_revision=run['revision'])
        self.assertTrue(saved['ok'], saved)
        failed = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=saved['revision'])
        self.assertEqual(failed['error']['code'], 'input_required')
        bridge.partial = True
        partial = await self.service.input_options(self.users['a'], {'run_id': run['id'], 'job_id': 'j', 'field_id': 'status'})
        self.assertEqual(partial['error']['code'], 'options_unavailable')
        bridge.partial = False; bridge.allowed = False
        denied = await self.service.input_options(self.users['a'], {'run_id': run['id'], 'job_id': 'j', 'field_id': 'status'})
        self.assertEqual(denied['error']['code'], 'native_access_denied')
        with self.service._db() as db: self.assertEqual(db.execute('SELECT COUNT(*) FROM work_attempts').fetchone()[0], 0)

    async def test_dynamic_choice_late_response_cannot_cross_input_revision(self):
        bridge, _, _, run = await self.dynamic_fixture()
        def changed():
            with self.service._db(write=True) as db:
                db.execute('UPDATE work_runs SET revision=revision+1 WHERE id=?', (run['id'],))
        bridge.after_call = changed
        result = await self.service.input_options(self.users['a'], {'run_id': run['id'], 'job_id': 'j', 'field_id': 'status'})
        self.assertEqual(result['error']['code'], 'options_context_changed')
        self.assertNotIn('options', result)

    async def test_start_access_is_scoped_and_commands_recheck_it_after_revocation(self):
        key, _, revision = await self.create()
        for factory in ('f1', 'f2', 'hidden'):
            await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory, attributes={})
        for factory, role in (('f2', 'viewer'), ('f1', 'participant')):
            grant = await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS',
                                       factory_id=factory, roles=[role])
            self.assertTrue(grant['ok'], grant)
        selected = await self.state('c', workflow_id=key)
        self.assertEqual(selected['capabilities']['start_access'],
                         {'system_id': 'EMS', 'system': False, 'factory_ids': ['f1']})
        self.assertNotIn('start_access', (await self.state('c'))['capabilities'])
        self.assertTrue((await self.state('a', workflow_id=key))['capabilities']['start_access']['system'])
        denied = await self.command('start_run', actor='c', workflow_id=key, factory_id='f2', expected_revision=revision)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        changed = await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS',
                                     access_id=grant['access_id'], expected_revision=grant['revision'],
                                     factory_id='f1', roles=['viewer'])
        self.assertTrue(changed['ok'], changed)
        revoked = await self.command('start_run', actor='c', workflow_id=key, factory_id='f1', expected_revision=revision)
        self.assertEqual(revoked['error']['code'], 'scope_forbidden')
        current = await self.state('c', workflow_id=key)
        self.assertEqual(current['capabilities']['start_access']['factory_ids'], [])
        self.assertEqual(current['runs'], [])

    async def test_common_options_use_current_factory_acl(self):
        for factory in ('f1', 'f2'):
            await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory, attributes={})
        await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='f1', roles=['participant'])
        key, _, _ = await self.create(fields=[{'id': 'target', 'type': 'single', 'options_source': 'common', 'options_query': {'kind': 'factories'}}])
        run = await self.start(key, actor='c', factory_id='f1')
        result = await self.service.input_options(self.users['c'], {'run_id': run['id'], 'job_id': 'j', 'field_id': 'target'})
        self.assertTrue(result['ok'], result)
        self.assertEqual(result['options'], [{'id': 'f1', 'name': 'f1'}])

    async def test_native_source_permission_revocation_redacts_owned_history_and_blocks_decision(self):
        bridge, _, _, run = await self.dynamic_fixture()
        result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertTrue(result['ok'], result)
        visible = (await self.state(run_id=run['id']))['run']
        self.assertIsNotNone(visible['attempts'][0]['result'])
        bridge.allowed = False
        hidden = (await self.state(run_id=run['id']))['run']
        self.assertIsNone(hidden['attempts'][0]['result'])
        self.assertEqual(hidden['attempts'][0]['evidence_access'], 'requires_current_source_access')
        self.assertNotIn('options', hidden['attempts'][0]['snapshot'])
        denied = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id='job', verdict='completed', expected_revision=hidden['revision'], result_revision=1)
        self.assertEqual(denied['error']['code'], 'native_access_denied')

    async def test_scope_factory_roles_use_each_factory_current_authority(self):
        for factory, system in (('f1', 'EMS'), ('f2', 'EMS'), ('f3', 'EMS'), ('hidden', 'FDC')):
            self.assertTrue((await self.command('save_factory', factory_id=factory, system_id=system, name=factory))['ok'])
        for factory, role in (('f1', 'manager'), ('f2', 'participant'), ('f3', 'viewer')):
            self.assertTrue((await self.command('save_access', principal_kind='user', principal_id='c',
                system_id='EMS', factory_id=factory, roles=[role]))['ok'])
        limited = await self.state('c')
        self.assertEqual(limited['capabilities']['managed_systems'], [])
        self.assertEqual({item['id']: item.get('role') for item in limited['factories']},
                         {'f1': 'owner', 'f2': 'participant', 'f3': 'participant'})
        # System-wide managers and administrators own each visible factory;
        # adding a role label must not reveal factories hidden by the ACL.
        self.assertEqual({item['id']: item.get('role') for item in (await self.state('a'))['factories']},
                         {'f1': 'owner', 'f2': 'owner', 'f3': 'owner'})
        self.assertEqual({item['id']: item.get('role') for item in (await self.state('admin'))['factories']},
                         {'f1': 'owner', 'f2': 'owner', 'f3': 'owner', 'hidden': 'owner'})
        grant = next(item for item in (await self.state('admin'))['access']
                     if item['principal_id'] == 'c' and item['factory_id'] == 'f1')
        self.assertTrue((await self.command('save_access', access_id=grant['id'], principal_kind='user',
            principal_id='c', system_id='EMS', factory_id='f1', roles=['viewer'],
            expected_revision=grant['revision']))['ok'])
        self.assertEqual({item['id']: item.get('role') for item in (await self.state('c'))['factories']},
                         {'f1': 'participant', 'f2': 'participant', 'f3': 'participant'})

    async def test_scope_options_show_denied_names_without_work_data_or_authority(self):
        for factory, system, name in (('f1', 'EMS', '담당 공장'), ('f2', 'EMS', '참여 공장'),
                                      ('f3', 'EMS', '권한 없는 공장'), ('fdc', 'FDC', '다른 시스템 공장')):
            self.assertTrue((await self.command('save_factory', factory_id=factory, system_id=system,
                name=name, attributes={'private_setting': 'not-for-the-selector'}))['ok'])
        for factory, role in (('f1', 'manager'), ('f2', 'participant')):
            self.assertTrue((await self.command('save_access', principal_kind='user', principal_id='c',
                system_id='EMS', factory_id=factory, roles=[role]))['ok'])
        key, _, _ = await self.create()
        state = await self.state('c', system_id='EMS')
        self.assertIn('scope_options', state)
        options = state['scope_options']
        self.assertEqual({item['id']: item for item in options['factories']}, {
            'f1': {'id': 'f1', 'name': '담당 공장', 'system_id': 'EMS', 'role': 'owner', 'allowed': True},
            'f2': {'id': 'f2', 'name': '참여 공장', 'system_id': 'EMS', 'role': 'participant', 'allowed': True},
            'f3': {'id': 'f3', 'name': '권한 없는 공장', 'system_id': 'EMS', 'role': '', 'allowed': False}})
        self.assertEqual({item['id'] for item in state['factories']}, {'f1', 'f2'})
        self.assertEqual(state['systems'], ['EMS'])
        self.assertEqual(state['access'], [])
        self.assertEqual(state['runs'], [])
        self.assertEqual(state['capabilities']['managed_systems'], [])
        self.assertNotIn('not-for-the-selector', json.dumps(options))
        self.assertEqual({item['id'] for item in options['systems'] if item['allowed']}, {'EMS'})
        self.assertTrue(all(set(item) == {'id', 'name', 'role', 'allowed'} for item in options['systems']))
        self.assertEqual(next(item for item in options['systems'] if item['id'] == 'FDC'),
                         {'id': 'FDC', 'name': 'FDC', 'role': '', 'allowed': False})
        all_options = (await self.state('c'))['scope_options']
        self.assertEqual({item['id'] for item in all_options['factories']}, {'f1', 'f2', 'f3'})
        # An option's visible identity is not a data/read/execute grant.
        for query in ({'system_id': 'EMS', 'factory_id': 'f3'}, {'system_id': 'FDC'}):
            denied = await self.service.workspace_state(self.users['c'], **query)
            self.assertEqual(denied, {'ok': False, 'error': {
                'code': 'scope_forbidden', 'message': '이 작업 위치의 권한이 없습니다.'}})
        denied = await self.command('start_run', actor='c', workflow_id=key, factory_id='f3', expected_revision=3)
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        denied = await self.command('create_workflow', actor='c', system_id='FDC', name='금지된 절차')
        self.assertEqual(denied['error']['code'], 'scope_forbidden')
        self.assertEqual((await self.state('admin'))['runs'], [])

    async def test_scope_options_without_system_hide_factories_of_inaccessible_systems(self):
        for factory, system, name in (('f1', 'EMS', '허용 공장'), ('f2', 'EMS', '선택 불가 공장'),
                                      ('fdc-private', 'FDC', '숨길 FDC 공장'),
                                      ('apc-private', 'APC', '숨길 APC 공장')):
            self.assertTrue((await self.command('save_factory', factory_id=factory, system_id=system,
                name=name, attributes={'private_setting': 'not-for-the-selector'}))['ok'])
        # With no visible systems even display-only factory identities must be
        # absent. The fixed system labels may still explain denied choices.
        empty = await self.state('c')
        self.assertEqual(empty['systems'], [])
        self.assertEqual(empty['scope_options']['factories'], [])
        self.assertEqual(empty['factories'], [])
        self.assertTrue((await self.command('save_access', principal_kind='user', principal_id='c',
            system_id='EMS', factory_id='f1', roles=['participant']))['ok'])
        limited = await self.state('c')
        self.assertEqual(limited['systems'], ['EMS'])
        self.assertEqual(limited['scope_options']['factories'], [
            {'id': 'f2', 'name': '선택 불가 공장', 'system_id': 'EMS', 'role': '', 'allowed': False},
            {'id': 'f1', 'name': '허용 공장', 'system_id': 'EMS', 'role': 'participant', 'allowed': True}])
        self.assertEqual({item['id'] for item in limited['factories']}, {'f1'})
        self.assertEqual(limited['scope_options']['factories'],
                         (await self.state('c', system_id='EMS'))['scope_options']['factories'])
        for private_value in ('fdc-private', '숨길 FDC 공장', 'apc-private', '숨길 APC 공장',
                              'not-for-the-selector'):
            self.assertNotIn(private_value, json.dumps(limited['scope_options'], ensure_ascii=False))
        # Neither a hidden system nor a denied factory becomes readable.
        for query in ({'system_id': 'FDC'}, {'system_id': 'APC'},
                      {'system_id': 'EMS', 'factory_id': 'f2'}):
            denied = await self.service.workspace_state(self.users['c'], **query)
            self.assertEqual(denied['error']['code'], 'scope_forbidden')

    async def test_scope_options_recheck_current_grants_and_keep_denied_data_hidden(self):
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='공장',
                           attributes={'private_setting': 'not-for-the-selector'})
        grant = await self.command('save_access', principal_kind='user', principal_id='c',
                                   system_id='EMS', factory_id='f1', roles=['manager'])
        before = await self.state('c')
        self.assertIn('scope_options', before)
        self.assertTrue(before['scope_options']['factories'][0]['allowed'])
        self.assertEqual(before['scope_options']['factories'][0]['role'], 'owner')
        await self.command('save_access', access_id=grant['access_id'], principal_kind='user', principal_id='c',
                          system_id='EMS', factory_id='f1', roles=['manager'], active=False,
                          expected_revision=grant['revision'])
        denied = await self.state('c')
        self.assertEqual(denied['scope_options']['factories'], [])
        self.assertTrue(all(not item['allowed'] and item['role'] == '' for item in denied['scope_options']['systems']))
        self.assertEqual((denied['systems'], denied['factories'], denied['workflows'], denied['runs'], denied['access']),
                         ([], [], [], [], []))
        self.assertNotIn('not-for-the-selector', json.dumps(denied))
        admin = (await self.state('admin'))['scope_options']
        self.assertTrue(all(item['allowed'] and item['role'] == 'owner'
                            for item in admin['systems'] + admin['factories']))

    async def test_scope_system_switch_uses_target_access_after_clearing_factory(self):
        workflows, runs = {}, {}
        for system, factory in (('EMS', 'f1'), ('APC', 'f2')):
            await self.command('save_factory', factory_id=factory, system_id=system, name=factory)
            await self.command('save_access', principal_kind='user', principal_id='c',
                               system_id=system, factory_id=factory, roles=['manager'])
            workflows[system], _, _ = await self.create(system_id=system)
            runs[system] = await self.start(workflows[system], actor='c', factory_id=factory)
        for system, factory, target in (('EMS', 'f1', 'APC'), ('APC', 'f2', 'EMS')):
            with self.subTest(system=system):
                state = await self.state('c', system_id=system, factory_id=factory)
                # A system switch clears factory_id. The other system must be
                # offered when a different factory there is accessible.
                self.assertEqual(state['systems'], ['EMS', 'APC'])
                allowed = {item['id'] for item in state['scope_options']['systems'] if item['allowed']}
                self.assertEqual(allowed, {'EMS', 'APC'})
                self.assertEqual({item['role'] for item in state['scope_options']['systems'] if item['allowed']},
                                 {'participant'})
                self.assertEqual(state['capabilities']['managed_systems'], [])
                self.assertEqual({item['id'] for item in state['workflows']}, {workflows[system]})
                self.assertEqual({item['id'] for item in state['runs']}, {runs[system]['id']})
                switched = await self.state('c', system_id=target, factory_id='')
                self.assertEqual({item['id'] for item in switched['workflows']}, {workflows[target]})
                self.assertEqual({item['id'] for item in switched['runs']}, {runs[target]['id']})
                # Neither cross-system factory lookup nor system-wide work is
                # granted just because the navigation option can be selected.
                denied = await self.service.workspace_state(self.users['c'], system_id=target, factory_id=factory)
                self.assertEqual(denied['error']['code'], 'scope_forbidden')
                denied = await self.command('start_run', actor='c', workflow_id=workflows[target],
                                            factory_id='', expected_revision=3)
                self.assertEqual(denied['error']['code'], 'scope_forbidden')
                denied = await self.command('create_workflow', actor='c', system_id=target, name='금지된 절차')
                self.assertEqual(denied['error']['code'], 'scope_forbidden')

    async def test_factory_manager_updates_only_own_override(self):
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='f1', attributes={})
        await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='f1', roles=['manager'])
        key, _, _ = await self.create(fields=[{'id': 'n', 'type': 'number', 'scope': 'workflow'}])
        own = await self.command('save_settings', actor='c', workflow_id=key, factory_id='f1', values={'n': 0})
        self.assertTrue(own['ok'], own)
        default = await self.command('save_settings', actor='c', workflow_id=key, values={'n': 2})
        self.assertEqual(default['error']['code'], 'scope_forbidden')

    async def test_manual_execution_cannot_bypass_published_trigger(self):
        key, definition, revision = await self.create()
        definition['nodes']['j']['trigger'] = {'offset_seconds': 60}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision + 1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision + 1)
        run = await self.start(key, revision=revision + 2)
        start = __import__('datetime').datetime.fromisoformat(run['created_at']).timestamp()
        self.service.operations.clock = lambda: start + 59
        early = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertEqual(early['error']['code'], 'scheduled_time_required')
        self.service.operations.clock = lambda: start + 60
        on_time = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertTrue(on_time['ok'], on_time)

    async def test_concurrent_initialization_preserves_one_empty_schema(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        path = Path(self.temp.name) / 'concurrent-new.sqlite3'
        barrier = Barrier(3)
        def initialize():
            barrier.wait()
            return workflow.WorkflowService(path, self.users.get, lambda key: None)
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = [pool.submit(initialize) for _ in range(3)]
            services = [future.result() for future in futures]
        with services[0]._db() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM catalog').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_schema').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM work_definitions').fetchone()[0], 0)

    async def test_factory_scoped_field_never_accepts_default_or_run_values(self):
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='f1', attributes={})
        key, _, _ = await self.create(fields=[{'id': 'threshold', 'type': 'number', 'scope': 'factory', 'required': True}])
        default = await self.command('save_settings', workflow_id=key, values={'threshold': 1})
        self.assertEqual(default['error']['code'], 'invalid_inputs')
        own = await self.command('save_settings', workflow_id=key, factory_id='f1', values={'threshold': 0})
        self.assertTrue(own['ok'], own)
        run = await self.start(key, factory_id='f1')
        self.assertEqual(run['jobs']['j']['effective_inputs']['threshold'], 0)
        overridden = await self.command('save_inputs', actor='a', run_id=run['id'], expected_revision=1, inputs={'threshold': 9})
        self.assertEqual(overridden['error']['code'], 'invalid_inputs')
        done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        self.assertEqual(done['run']['attempts'][0]['snapshot']['settings_sources']['threshold']['scope'], 'factory')

    async def test_deadline_timezone_boundary_calendar_offset_and_attempt_snapshot(self):
        from datetime import datetime, timezone
        key, definition, revision = await self.create(fields=[{'id': 'date', 'type': 'datetime', 'scope': 'run', 'required': True}])
        definition['nodes']['j']['deadline'] = {'input': 'date', 'offset_days': -1, 'timezone': 'Asia/Seoul', 'calendar': 'calendar'}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        self.service.operations.clock = lambda: datetime(2026,10,1,15,30,tzinfo=timezone.utc).timestamp()
        run = await self.start(key, revision=revision+2, inputs={'date': '2026-10-03'})
        self.assertEqual(run['jobs']['j']['deadline']['at'], '2026-10-02T00:00:00+09:00')
        self.assertEqual(run['jobs']['j']['deadline']['days_remaining'], 0)
        state = await self.state(run_id=run['id'])
        self.assertEqual(state['run']['jobs']['j']['deadline']['days_remaining'], 0)
        done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        snapshot = done['run']['attempts'][0]['snapshot']['deadline']
        self.assertEqual(snapshot['at'], '2026-10-02T00:00:00+09:00')
        await self.command('save_inputs', actor='a', run_id=run['id'], expected_revision=done['revision'], inputs={'date': '2026-10-05'})
        state = await self.state(run_id=run['id'])
        self.assertEqual(state['run']['jobs']['j']['deadline']['at'], '2026-10-04T00:00:00+09:00')
        self.assertEqual(state['run']['attempts'][0]['snapshot']['deadline'], snapshot)

    async def test_business_calendar_missing_does_not_invent_earlier_date(self):
        key, definition, revision = await self.create(fields=[{'id': 'date', 'type': 'datetime'}])
        definition['nodes']['j']['deadline'] = {'input': 'date', 'offset_days': -2, 'timezone': 'Asia/Seoul', 'calendar': 'business'}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=revision+2, inputs={'date': '2026-10-03'})
        deadline = run['jobs']['j']['deadline']
        self.assertIsNone(deadline['at']); self.assertEqual(deadline['reason'], 'business_calendar_unconfigured')

    async def test_cross_job_deadline_setting_invalidates_decision_and_downstream(self):
        key, definition, revision = await self.create(dependent=True)
        definition['nodes']['independent']['inputs'] = [{'id': 'date', 'type': 'datetime', 'scope': 'workflow'}]
        definition['nodes']['j']['deadline'] = {'input': 'date', 'offset_days': -1, 'timezone': 'Asia/Seoul', 'calendar': 'calendar'}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('save_settings', workflow_id=key, values={'date': '2026-10-03'})
        run = await self.start(key, revision=revision+2)
        for job in ('j', 'next'):
            result = await self.command('human_confirm', actor='a', run_id=run['id'], job_id=job, expected_revision=run['revision'])
            self.assertTrue(result['ok'], result); run = result['run']
        before = deepcopy(run['attempts'])
        changed = await self.command('save_settings', workflow_id=key, values={'date': '2026-10-04'}, expected_revision=1)
        self.assertTrue(changed['ok'], changed)
        actual = (await self.state(run_id=run['id']))['run']
        self.assertEqual(actual['jobs']['j']['status'], 'review_required')
        self.assertEqual(actual['jobs']['next']['status'], 'review_required')
        self.assertTrue(actual['jobs']['j']['result_stale'])
        self.assertEqual(actual['attempts'], before)
        with self.service._db() as db:
            self.assertFalse(self.service._work_dependencies_ready(db, run['id'], definition, 'next'))

    async def test_option_and_tool_input_bindings_require_current_job_declaration(self):
        key, definition, _ = await self.create(dependent=True, fields=[{'id': 'project', 'type': 'text'}])
        target = definition['nodes']['independent']
        target['inputs'] = [{'id': 'status', 'type': 'single', 'options_source': 'tool', 'depends_on': ['project'], 'options_query': {'reference': {'tool_id': 'native', 'function': 'metadata', 'content_hash': 'pinned'}, 'argument_bindings': {'project_key': {'input': 'project'}}, 'result_path': ['statuses'], 'value_field': 'id', 'label_field': 'name'}}]
        target['argument_bindings'] = {'project': {'input': 'project'}}
        errors, _ = workspace.definition_check(definition)
        self.assertTrue(any('같은 작업' in error for error in errors), errors)
        self.assertTrue(any('도구 인자' in error for error in errors), errors)
        target['inputs'].append(deepcopy(definition['nodes']['j']['inputs'][0]))
        self.assertEqual(workspace.definition_check(definition)[0], [])

    async def test_input_example_is_an_optional_short_single_line(self):
        key, definition, _ = await self.create(fields=[{'id': 'page-id', 'type': 'text', 'example': '123456789'}])
        field = definition['nodes']['j']['inputs'][0]
        self.assertEqual(field['example'], '123456789')
        self.assertEqual(workspace.definition_check(definition)[0], [])
        # the definition is stored and read back with the example as it was written
        stored = (await self.state(actor='admin', workflow_id=key))['workflow']
        self.assertEqual(stored['draft']['nodes']['j']['inputs'][0]['example'], '123456789')
        self.assertEqual(stored['published']['nodes']['j']['inputs'][0]['example'], '123456789')
        for wrong in ('', '   ', 'x' * 81, '첫 줄\n둘째 줄', 5, ['123']):
            with self.subTest(example=wrong):
                field['example'] = wrong
                self.assertEqual(workspace.definition_check(definition)[0], ['page-id: 예시는 한 줄 80자 이내로 적어 주세요.'])
        del field['example']
        self.assertEqual(workspace.definition_check(definition)[0], [])

    async def test_report_all_resolved_requires_actual_current_decisions_and_never_approves_source(self):
        key, definition, revision = await self.create(block='item_verdict', dependent=True)
        definition['nodes']['next'].update(mode='ai', result_block='ai_review', dependency_policy='all_resolved')
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=revision+2)
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
            self.service._work_finish_attempt(db, attempt['id'], 'succeeded', {'items': [{'id': 'cr-1'}, {'id': 'cr-2'}]})
            self.assertFalse(self.service._work_dependencies_ready(db, run['id'], definition, 'next'))
        run = (await self.state(run_id=run['id']))['run']
        for item, verdict in (('cr-1', 'completed'), ('cr-2', 'unknown')):
            result = await self.command('decide', actor='a', run_id=run['id'], job_id='j', item_id=item, verdict=verdict, result_revision=1, expected_revision=run['revision'])
            self.assertTrue(result['ok'], result); run = result['run']
            self.assertFalse(run['jobs']['j']['decision_summary']['all_approved'])
        self.assertEqual(run['jobs']['j']['status'], 'unknown')
        with self.service._db(write=True) as db:
            self.assertTrue(self.service._work_dependencies_ready(db, run['id'], definition, 'next'))
            report = self.service._work_begin_attempt(db, actor, groups, run['id'], 'next', run['revision'])
            self.service._work_finish_attempt(db, report['id'], 'succeeded', {'draft': '미확인 항목 존재'})
        state = await self.state(run_id=run['id'])
        self.assertEqual(state['run']['jobs']['next']['status'], 'waiting_confirmation')
        self.assertEqual(state['run']['jobs']['j']['status'], 'unknown')

    async def test_export_excludes_personal_ui_and_private_chat_links(self):
        key, _, _ = await self.create(); run = await self.start(key)
        await self.command('save_ui', actor='a', state={'draft': 'private editor draft'})
        await self.command('link_chat', actor='a', run_id=run['id'], chat_id='chat-a', expected_revision=1)
        result = await self.service.workspace_export(self.users['a'], run['id'])
        self.assertTrue(result['ok']); self.assertNotIn('chat_links', result['run'])
        self.assertNotIn('private editor draft', json.dumps(result))
        shared = await self.service.workspace_export(self.users['b'], run['id'])
        self.assertTrue(shared['ok'], shared)
        self.assertNotIn('chat_links', shared['run'])
        self.assertNotIn('chat-a', json.dumps(shared))
        self.assertNotIn('private editor draft', json.dumps(shared))
        forbidden = await self.service.workspace_export(self.users['c'], run['id'])
        self.assertEqual(forbidden['error']['code'], 'scope_forbidden')

    async def test_explicit_claimant_release_preserves_evidence_and_allows_group_reclaim(self):
        key, _, _ = await self.create(); run = await self.start(key, sharing={'group_ids': ['g']})
        done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id='j', expected_revision=1)
        before = done['run']; attempts = deepcopy(before['attempts']); decisions = deepcopy(before['jobs']['j']['decisions'])
        other = await self.command('release_task', actor='b', run_id=run['id'], job_id='j', expected_revision=before['revision'])
        self.assertEqual(other['error']['code'], 'task_claimed')
        released = await self.command('release_task', actor='a', run_id=run['id'], job_id='j', expected_revision=before['revision'])
        self.assertTrue(released['ok'], released)
        self.assertEqual(released['run']['attempts'], attempts)
        self.assertEqual(released['run']['jobs']['j']['decisions'], decisions)
        self.assertEqual(released['run']['jobs']['j']['status'], 'completed')
        self.assertIsNone(released['run']['jobs']['j']['claim_actor'])
        reclaimed = await self.command('claim_task', actor='b', run_id=run['id'], job_id='j', expected_revision=released['revision'])
        self.assertTrue(reclaimed['ok'], reclaimed)
        self.assertEqual(reclaimed['run']['jobs']['j']['claim_actor'], 'b')

    async def test_claimant_cannot_release_running_or_unresolved_external_request(self):
        key, _, _ = await self.create(); run = await self.start(key, sharing={'group_ids': ['g']})
        actor, _, groups = await self.service._work_actor(self.users['a'])
        with self.service._db(write=True) as db:
            attempt = self.service._work_begin_attempt(db, actor, groups, run['id'], 'j', 1)
        denied = await self.command('release_task', actor='a', run_id=run['id'], job_id='j', expected_revision=2)
        self.assertEqual(denied['error']['code'], 'execution_unresolved')
        with self.service._db(write=True) as db:
            self.service._work_finish_attempt(db, attempt['id'], 'unknown', {})
            db.execute('INSERT INTO work_external_requests VALUES(?,?,?,?,?,?,?)', ('synthetic-request', run['id'], 'j', 'a', 1, 'unknown', '{}'))
        run = (await self.state(run_id=run['id']))['run']
        denied = await self.command('release_task', actor='a', run_id=run['id'], job_id='j', expected_revision=run['revision'])
        self.assertEqual(denied['error']['code'], 'execution_unresolved')


    async def test_on_demand_factory_start_is_atomic_and_other_scopes_remain_available(self):
        for factory in ('f1', 'f2'):
            await self.command('save_factory', factory_id=factory, system_id='EMS', name=factory)
        key, definition, revision = await self.create()
        definition['execution_scope'] = 'factory'
        await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        required = await self.command('start_run', actor='a', workflow_id=key, expected_revision=published['revision'])
        self.assertEqual(required['error']['code'], 'factory_required')
        outcomes = await asyncio.gather(*(self.command('start_run', actor=actor, workflow_id=key, factory_id='f1', expected_revision=published['revision']) for actor in ('a', 'b')))
        self.assertEqual(sum(item['ok'] for item in outcomes), 1)
        self.assertEqual(next(item for item in outcomes if not item['ok'])['error']['code'], 'factory_run_active')
        first = next(item['run'] for item in outcomes if item['ok'])
        second = await self.start(key, revision=published['revision'], factory_id='f2')
        # Each authorized active scope is discoverable for the selected workflow,
        # while normal displayed runs remain filtered by the current factory.
        visible = await self.state(workflow_id=key, factory_id='f1')
        self.assertEqual({item['factory_id'] for item in visible['workflow_active_runs']}, {'f1', 'f2'})
        self.assertEqual({item['factory_id'] for item in visible['runs']}, {'f1'})
        cancelled = await self.command('cancel_run', actor=first['owner'], run_id=first['id'], expected_revision=first['revision'], reason='합성 검사 종료')
        self.assertTrue(cancelled['ok'])
        replacement = await self.start(key, revision=published['revision'], factory_id='f1')
        self.assertNotEqual(replacement['id'], first['id']); self.assertNotEqual(second['id'], replacement['id'])

    async def test_duplicate_factory_start_follows_category_and_saved_modes_not_authoring(self):
        # 2026-11-02: execution modes are not authored. A new procedure blocks a
        # second active run for one factory; incident work and versions saved
        # earlier as periodic/emergency keep parallel starts.
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='f1')
        for mode, category, parallel in ((None, 'ops', False), (None, 'incident', True),
                                         ('periodic', 'ops', True), ('emergency', 'ops', True)):
            with self.subTest(mode=mode, category=category):
                key, definition, revision = await self.create()
                self.assertNotIn('mode', definition)
                definition.update(execution_scope='factory', category=category, **({'mode': mode} if mode else {}))
                await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition)
                await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
                published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
                first = await self.command('start_run', actor='a', workflow_id=key, factory_id='f1', expected_revision=published['revision'])
                self.assertTrue(first['ok'], first)
                self.assertEqual(first['run']['mode'], mode or 'on_demand')
                second = await self.command('start_run', actor='a', workflow_id=key, factory_id='f1', expected_revision=published['revision'])
                if parallel:
                    self.assertTrue(second['ok'], second)
                else:
                    self.assertEqual(second['error']['code'], 'factory_run_active')
                runs = [item for item in (await self.state('a'))['runs'] if item['workflow_id'] == key]
                self.assertEqual(len(runs), 2 if parallel else 1)

    async def test_shared_factory_run_resumes_another_users_progress_with_viewer_readonly(self):
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='공장 A')
        key, definition, revision = await self.create()
        root = definition['nodes']['t']['parent']
        definition['execution_scope'] = 'factory'
        for number in (2, 3):
            stage, job = f't{number}', f'j{number}'
            definition['nodes'][root]['children'].append(stage)
            definition['nodes'][stage] = {'id': stage, 'name': stage, 'type': 't', 'parent': root, 'children': [job], 'deps': ['t' if number == 2 else 't2']}
            definition['nodes'][job] = {'id': job, 'name': job, 'type': 'j', 'parent': stage, 'children': [], 'mode': 'human', 'inputs': []}
        await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=published['revision'], factory_id='f1', sharing={'obsolete': 'ignored'})
        self.assertEqual(run['sharing'], {'group_ids': []})
        for job in ('j', 'j2'):
            done = await self.command('human_confirm', actor='a', run_id=run['id'], job_id=job, expected_revision=run['revision'])
            self.assertTrue(done['ok'], done); run = done['run']
        await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='f1', roles=['viewer'])
        visible = (await self.state('c', run_id=run['id']))['run']
        self.assertEqual(visible['progress']['completed'], 2)
        self.assertFalse(visible['can_write']); self.assertFalse(visible['jobs']['j3']['can_execute'])
        self.assertNotIn('my_work', await self.state('c'))
        for action, values in (('human_confirm', {'job_id': 'j3'}), ('claim_task', {'job_id': 'j3'}), ('close_run', {}), ('cancel_run', {'reason': 'not allowed'})):
            denied = await self.command(action, actor='c', run_id=run['id'], expected_revision=run['revision'], **values)
            self.assertEqual(denied['error']['code'], 'scope_forbidden', action)
        visible = await self.state('b', run_id=run['id'], workflow_id=key, factory_id='f1')
        self.assertEqual(visible['run']['progress']['completed'], 2)
        self.assertEqual([item['id'] for item in visible['workflow_active_runs']], [run['id']])
        self.assertTrue(visible['run']['jobs']['j3']['can_execute'])
        self.assertNotIn('my_work', visible)
        self.assertNotIn('my_work_count', visible)
        done = await self.command('human_confirm', actor='b', run_id=run['id'], job_id='j3', expected_revision=run['revision'])
        self.assertTrue(done['ok'], done)
        closed = await self.command('close_run', actor='b', run_id=run['id'], expected_revision=done['revision'])
        self.assertTrue(closed['ok'], closed)

    async def test_system_start_is_atomic_legacy_duplicates_stay_and_sharing_is_ignored(self):
        key, _, revision = await self.create()
        outcomes = await asyncio.gather(*(self.command('start_run', actor=actor, workflow_id=key, expected_revision=revision, sharing='old client value') for actor in ('a', 'b')))
        self.assertEqual(sum(item['ok'] for item in outcomes), 1)
        self.assertEqual(next(item for item in outcomes if not item['ok'])['error']['code'], 'system_run_active')
        run = next(item['run'] for item in outcomes if item['ok'])
        # Pre-policy rows are visible without a migration; owner/sharing remain intact.
        with self.service._db(write=True) as db:
            db.execute('UPDATE work_runs SET sharing=? WHERE id=?', (json.dumps({'group_ids': ['departed-group']}), run['id']))
            old = dict(db.execute('SELECT * FROM work_runs WHERE id=?', (run['id'],)).fetchone())
            old['id'] = 'legacy-duplicate'; old['owner'] = 'departed-user'
            db.execute('INSERT INTO work_runs (' + ','.join(old) + ') VALUES (' + ','.join('?' for _ in old) + ')', tuple(old.values()))
        self.service = self.new_service(); self.memberships['b'] = []
        visible = await self.state('b', workflow_id=key)
        self.assertEqual({item['id'] for item in visible['workflow_active_runs']}, {run['id'], 'legacy-duplicate'})
        self.assertEqual({item['id'] for item in visible['runs']}, {run['id'], 'legacy-duplicate'})
        self.assertTrue(all(item['sharing'] == {'group_ids': ['departed-group']} for item in visible['runs']))
        denied = await self.command('start_run', actor='b', workflow_id=key, expected_revision=revision)
        self.assertEqual(denied['error']['code'], 'system_run_active')
        denied = await self.command('cancel_run', actor='b', run_id=run['id'], expected_revision=1)
        self.assertEqual(denied['error']['code'], 'reason_required')
        cancelled = await self.command('cancel_run', actor='b', run_id=run['id'], expected_revision=1, reason='공동 업무 종료')
        self.assertTrue(cancelled['ok'], cancelled)

    async def test_system_incidents_and_legacy_periodic_emergency_keep_parallel_runs(self):
        for mode, category in ((None, 'incident'), ('periodic', 'ops'), ('emergency', 'ops')):
            with self.subTest(mode=mode, category=category):
                key, definition, revision = await self.create()
                definition.update(execution_scope='system', category=category)
                if mode: definition['mode'] = mode
                await self.command('save_draft', workflow_id=key, definition=definition, expected_revision=revision)
                await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
                published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
                first = await self.start(key, revision=published['revision'], actor='a')
                second = await self.start(key, revision=published['revision'], actor='b')
                self.assertNotEqual(first['id'], second['id'])
                self.assertEqual(len((await self.state('b', workflow_id=key))['workflow_active_runs']), 2)

    async def test_other_participant_close_cancel_keep_running_and_external_request_guards(self):
        key, _, _ = await self.create(); run = await self.start(key)
        denied = await self.command('close_run', actor='b', run_id=run['id'], expected_revision=1)
        self.assertEqual(denied['error']['code'], 'completion_required')
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_jobs SET status='running' WHERE run_id=?", (run['id'],))
        for action in ('close_run', 'cancel_run'):
            denied = await self.command(action, actor='b', run_id=run['id'], expected_revision=1, reason='합성 종료')
            self.assertEqual(denied['error']['code'], 'execution_running')
        with self.service._db(write=True) as db:
            db.execute("UPDATE work_jobs SET status='pending' WHERE run_id=?", (run['id'],))
            db.execute('INSERT INTO work_external_requests VALUES(?,?,?,?,?,?,?)', ('pending-effect', run['id'], 'j', 'a', 1, 'unknown', '{}'))
        for action in ('close_run', 'cancel_run'):
            denied = await self.command(action, actor='b', run_id=run['id'], expected_revision=1, reason='합성 종료')
            self.assertEqual(denied['error']['code'], 'external_request_unresolved')

    async def test_system_scope_is_visible_across_factory_selection_without_broadening_acl(self):
        await self.command('save_factory', factory_id='f1', system_id='EMS', name='f1')
        key, definition, revision = await self.create()
        definition['execution_scope'] = 'system'
        await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition)
        await self.command('validate_workflow', workflow_id=key, expected_revision=revision+1)
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=revision+1)
        run = await self.start(key, revision=published['revision'], factory_id='f1', sharing={'group_ids': ['g']})
        self.assertEqual(run['factory_id'], '')
        duplicate = await self.command('start_run', actor='b', workflow_id=key, factory_id='f1', expected_revision=published['revision'])
        self.assertEqual(duplicate['error']['code'], 'system_run_active')
        visible = await self.state(workflow_id=key, run_id=run['id'], factory_id='f1')
        self.assertEqual(visible['run']['id'], run['id']); self.assertIn(run['id'], [item['id'] for item in visible['runs']])
        await self.command('save_access', principal_kind='user', principal_id='c', system_id='EMS', factory_id='f1', roles=['participant'])
        denied = await self.command('start_run', actor='c', workflow_id=key, factory_id='f1', expected_revision=published['revision'])
        self.assertFalse(denied['ok'])
        self.assertNotIn(run['id'], [item['id'] for item in (await self.state('c', workflow_id=key, factory_id='f1'))['runs']])

    async def test_judgment_rules_are_validated_and_missing_operational_policies_are_advisory(self):
        key, definition, revision = await self.create(mode='ai', block='item_verdict', dependent=True)
        node = definition['nodes']['j']
        node['judgments'] = [{'id': 'approve', 'label': '승인', 'status': 'completed', 'consequence': '필수 확인 후 완료'}, {'id': 'unknown', 'label': '미확인', 'status': 'unknown'}]
        node['suggestion_rules'] = {'provisional': True, 'description': '사람이 최종 확정', 'rules': [{'id': 'r1', 'condition': '근거가 부족함', 'outcome': 'none', 'judgment_id': ''}], 'human_only_judgment_ids': ['approve']}
        node['confirmation_notes'] = '승인 근거를 직접 확인합니다.'
        definition['unapproved_policy'] = 'hold'
        definition['nodes']['next'].update(mode='ai', result_block='ai_review', completion={'kind': 'delivery'})
        saved = await self.command('save_draft', workflow_id=key, expected_revision=revision, definition=definition)
        self.assertTrue(saved['ok'], saved)
        checked = await self.command('validate_workflow', workflow_id=key, expected_revision=saved['revision'])
        self.assertEqual(checked['validation']['errors'], [])
        for term in ('D-5', '송부 방식', '임시값'):
            self.assertTrue(any(term in text for text in checked['validation']['warnings']))
        self.assertTrue(checked['validation']['checks'])
        published = await self.command('publish_workflow', workflow_id=key, expected_revision=saved['revision'])
        self.assertTrue(published['ok'], published)
        run = await self.start(key, revision=published['revision'])
        self.assertEqual(run['definition']['nodes']['j']['suggestion_rules'], node['suggestion_rules'])
        invalid = deepcopy(definition); invalid['nodes']['j']['suggestion_rules']['human_only_judgment_ids'] = ['missing']
        self.assertTrue(workspace.definition_check(invalid)[0])


class DefinitionTests(unittest.TestCase):
    def test_all_eight_types_valid_and_invalid(self):
        values = {'text': '', 'number': 0, 'datetime': '2026-10-02T12:00:00+09:00', 'single': 'a', 'multi': ['a'], 'list': ['x'], 'person': {'kind': 'group', 'id': 'native-id'}, 'boolean': False}
        fields = [{'id': kind, 'type': kind, 'options': ['a', 'b']} for kind in workspace.INPUT_TYPES]
        self.assertEqual(workspace.input_errors(fields, values), [])
        for kind in values:
            with self.subTest(kind=kind):
                self.assertTrue(workspace.input_errors(fields, {**values, kind: None if False else {'invalid': True}}))

    def test_condition_three_valued_logic(self):
        self.assertIsNone(workspace._condition({'field': 'missing', 'op': 'eq', 'value': 1}, {}))
        self.assertFalse(workspace._condition({'all': [{'field': 'a', 'op': 'eq', 'value': 1}, {'field': 'b', 'op': 'eq', 'value': 2}]}, {'a': 0}))
        self.assertTrue(workspace._condition({'any': [{'field': 'a', 'op': 'eq', 'value': 1}, {'field': 'b', 'op': 'eq', 'value': 2}]}, {'a': 1}))



if __name__ == '__main__': unittest.main()
