"""Replay UI examples through SQLite and a loopback GET service, without a company connection."""
import json
from pathlib import Path
import unittest

from tests import test_ees_api_spec_execution as fixture


EXAMPLES = json.loads((Path(__file__).parent / 'fixtures/ees_workflow_examples.json').read_text(encoding='utf-8'))
EXECUTION = EXAMPLES['execution']


class WorkflowExampleTests(unittest.IsolatedAsyncioTestCase):
    setUp = fixture.RegisteredApiExecutionTests.setUp
    open_service = fixture.RegisteredApiExecutionTests.open_service
    command = fixture.RegisteredApiExecutionTests.command
    workspace = fixture.RegisteredApiExecutionTests.workspace
    register_backup = fixture.RegisteredApiExecutionTests.register_backup
    start_workflow = fixture.RegisteredApiExecutionTests.start_workflow

    async def asyncSetUp(self):
        def bind_line(definition):
            jobs = definition['nodes']
            for key, example in EXAMPLES['published'].items():
                jobs[key]['name'] = example['name']
            jobs['backup-job']['inputs'] = [
                dict(id='line_name', name='대상 라인', type='text', required=True, scope='run')]
            jobs['backup-job']['api_binding']['inputs'] = {'line': {'input': 'line_name'}}

        self.api = await self.register_backup()
        self.rid = await self.start_workflow(self.api, handoff=True, adjust=bind_line)
        self.operator = self.users['operator']

    async def run_state(self):
        state = await self.service.workspace_state(self.operator, run_id=self.rid)
        self.assertTrue(state['ok'], state)
        return state['run']

    async def execute(self, job='backup-job'):
        run = await self.run_state()
        request = self.command('execute_job', run_id=self.rid, job_id=job, expected_revision=run['revision'])
        return (await self.service.operations.command(self.operator, request))['attempt']

    async def assert_blocked(self, job, code):
        before = list(self.http.requests)
        with self.assertRaises(fixture.workflow.WorkflowError) as error:
            await self.execute(job)
        self.assertEqual(error.exception.code, code)
        self.assertEqual(self.http.requests, before)

    async def enter_line(self):
        run = await self.run_state()
        await self.workspace('save_inputs', actor='operator', run_id=self.rid,
                             expected_revision=run['revision'], inputs=EXECUTION['inputs'])

    async def test_saved_edit_leaves_published_and_open_run_bindings_intact(self):
        wid = (await self.run_state())['workflow_id']
        admin = self.users['admin']
        workflow = (await self.service.workspace_state(admin, workflow_id=wid))['workflow']
        draft = workflow['draft']
        job = draft['nodes']['backup-job']
        edited = EXAMPLES['edited_draft']
        job.update(name=edited['name'], inputs=[])
        job['api_binding']['inputs'] = edited['inputs']
        await self.workspace('save_draft', workflow_id=wid, definition=draft, expected_revision=workflow['revision'])

        self.service = self.open_service()
        reopened = (await self.service.workspace_state(admin, workflow_id=wid))['workflow']
        self.assertTrue(reopened['unpublished_changes'])

        def bindings(definition):
            result = {}
            for key in EXAMPLES['published']:
                node = definition['nodes'][key]
                binding = node['api_binding']
                self.assertEqual((binding['operation_id'], binding['version']), (self.api['id'], self.api['version']))
                result[key] = {'name': node['name'], 'inputs': binding['inputs']}
            return result

        self.assertEqual(bindings(reopened['draft']), {**EXAMPLES['published'], 'backup-job': edited})
        self.assertEqual(bindings(reopened['published']), EXAMPLES['published'])
        self.assertEqual(bindings((await self.run_state())['definition']), EXAMPLES['published'])
        self.assertEqual(self.http.requests, [])

    async def test_job_input_and_only_confirmed_result_reach_the_service(self):
        self.assertEqual((await self.run_state())['inputs'], {})
        await self.assert_blocked('backup-job', EXECUTION['missing_input'])
        await self.enter_line()
        first = await self.execute()
        self.assertEqual(first['status'], 'succeeded')
        self.assertEqual(first['result']['items'][0]['row'], EXECUTION['response_row'])
        self.assertEqual(self.http.requests, [('/backups', EXECUTION['first_query'])])
        await self.assert_blocked('follow-up', EXECUTION['before_confirmation'])
        run = await self.run_state()
        await self.workspace('decide', actor='operator', run_id=self.rid, job_id='backup-job',
                             expected_revision=run['revision'], result_revision=first['number'],
                             item_id='job', verdict='completed')
        self.assertEqual((await self.execute('follow-up'))['status'], 'succeeded')
        self.assertEqual(self.http.requests, [
            ('/backups', EXECUTION['first_query']), ('/backups', EXECUTION['next_query'])])
        jobs = (await self.run_state())['jobs']
        self.assertEqual({k: job['status'] for k, job in jobs.items()}, EXECUTION['jobs_after_handoff'])

    async def test_failed_read_then_explicit_retry_preserves_both_attempts(self):
        retry = EXAMPLES['retry']
        await self.enter_line()
        self.http.status = retry['http_status']
        failed = await self.execute()
        self.assertEqual(failed['status'], 'failed')
        self.assertEqual(failed['result']['error']['code'], retry['error'])
        await self.assert_blocked('follow-up', EXECUTION['before_confirmation'])
        self.http.status = 200
        await self.execute()
        self.service = self.open_service()
        run = await self.run_state()
        attempts = sorted(run['attempts'], key=lambda item: item['number'])
        self.assertEqual([(a['job_id'], a['status']) for a in attempts],
                         [('backup-job', status) for status in retry['attempts']])
        self.assertEqual(attempts[0]['result']['error']['code'], retry['error'])
        self.assertEqual(attempts[1]['result']['items'][0]['row'], EXECUTION['response_row'])
        self.assertEqual({k: job['status'] for k, job in run['jobs'].items()}, retry['jobs_after_retry'])
        self.assertEqual(self.http.requests, [('/backups', EXECUTION['first_query'])] * 2)
