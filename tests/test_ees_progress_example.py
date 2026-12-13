"""Check the offline dashboard example against a real SQLite run with synthetic tool replies.

Only jobs and progress come from workspace_state. The two percentages illustrate
a pending design choice for this example, not a server field or a rounding rule.
"""
import json
from pathlib import Path
import unittest

from tests import test_ees_work_operations as fixture


class ProgressExampleTests(unittest.IsolatedAsyncioTestCase):
    asyncSetUp = fixture.RuntimeTests.asyncSetUp
    body = fixture.RuntimeTests.body
    core = fixture.RuntimeTests.core

    async def test_dashboard_example(self):
        example = json.loads((Path(__file__).parent / 'fixtures/ees_progress_example.json').read_text(encoding='utf-8'))
        await self.core('save_factory', system_id='EMS', factory_id='site', name='합성 공장',
                        attributes={'has_standby': False})
        created = await self.core('create_workflow', system_id='EMS', name='합성 셋업')
        wid, draft = created['workflow_id'], created['workflow']['draft']
        draft.update(category='setup', execution_scope='factory')
        nodes = draft['nodes']
        root = next(iter(nodes))
        nodes[root]['children'] = ['stage']
        jobs = {'install': '설치', 'inspect': '점검', 'standby': '예비 서버 점검',
                'changes': '변경 이력 조회', 'review': '검토 목록 조회'}
        nodes['stage'] = dict(id='stage', type='t', name='준비', parent=root, children=list(jobs), deps=[])
        for key, name in jobs.items():
            nodes[key] = dict(id=key, name=name, type='j', parent='stage', children=[], deps=[],
                              mode='human', inputs=[], result_block='human_confirm', human_confirmation=True)
        nodes['standby']['condition'] = {'field': 'has_standby', 'op': 'eq', 'value': True}
        for key in ('changes', 'review'):
            nodes[key].update(mode='tool', tool_reference=fixture.REF, argument_bindings={})

        saved = await self.core('save_draft', created['revision'], workflow_id=wid, definition=draft)
        checked = await self.core('validate_workflow', saved['revision'], workflow_id=wid)
        self.assertEqual(checked['validation']['errors'], [])
        published = await self.core('publish_workflow', saved['revision'], workflow_id=wid)
        run = (await self.core('start_run', published['revision'], workflow_id=wid, factory_id='site'))['run']
        rid = run['id']
        for key in ('install', 'inspect'):
            run = (await self.core('human_confirm', run['revision'], run_id=rid, job_id=key))['run']
        for key, completeness in [('review', 'complete'), ('changes', 'partial')]:
            self.bridge.result['completeness'] = completeness
            await self.runtime.command(self.user, self.body('execute_job', run['revision'], run_id=rid, job_id=key))
            run = (await self.service.workspace_state(self.user, run_id=rid))['run']

        # A partial read stops counting as remaining only after a person confirms it.
        self.assertEqual(run['progress']['confirmed_partial'], 0)
        self.assertEqual(run['progress']['remaining'], 2)
        await self.core('decide', run['revision'], run_id=rid, job_id='changes', item_id='job',
                        verdict='completed', result_revision=run['jobs']['changes']['result_revision'])
        run = (await self.service.workspace_state(self.user, run_id=rid))['run']
        self.assertEqual({key: {k: job[k] for k in ('status', 'partial_confirmed')}
                          for key, job in run['jobs'].items()}, example['jobs'])
        progress = run['progress']
        self.assertEqual(progress, example['progress'])
        self.assertEqual(example['display_candidates_percent'], {
            'completed_only': 100 * progress['completed'] / progress['total'],
            'including_confirmed_partial': 100 * (progress['total'] - progress['remaining']) / progress['total'],
        })
