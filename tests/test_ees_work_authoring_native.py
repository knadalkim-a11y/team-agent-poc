"""SA/NU integration against pinned Native accounts, groups, tokens and UI.

All users, passwords, keys, models and databases are synthetic. The tested
authentication/approval/group routes and persistence are actual Open WebUI
0.11.3 code, not role/group JSON response fixtures. Redis/SSO and live LLMs are
outside this fixture; session limitations are explicit assertions below.
"""

import base64
import json
from copy import deepcopy
import os
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[1]
UPSTREAM = os.environ.get("EES_TEST_UPSTREAM_WHEEL")
REQUIRED = os.environ.get("EES_REQUIRE_AUTHORING_NATIVE") == "1"


class NativeAccountAPITests(unittest.TestCase):
    def setUp(self):
        if not UPSTREAM or not Path(UPSTREAM).is_file():
            if REQUIRED:
                self.fail("Required Native account gate needs EES_TEST_UPSTREAM_WHEEL")
            self.skipTest("Pinned Native wheel is unavailable")
        from native_auth_fixture import NativeAuthFixture
        self.temporary = tempfile.TemporaryDirectory(prefix="ees-native-account-")
        self.addCleanup(self.temporary.cleanup)
        wheel = Path(UPSTREAM)
        if directory := os.environ.get("EES_TEST_BRANDING_DIR"):
            manifest = json.loads((Path(directory) / "manifest.json").read_text(encoding="utf-8"))
            wheel = Path(directory) / manifest["wheel"]["filename"]
        self.fixture = NativeAuthFixture(wheel, self.temporary.name)
        self.addCleanup(self.fixture.close)
        self.fixture.run(self.fixture.start())
        self.admin = self.fixture.run(self.fixture.signin())

    def request(self, method, path, payload=None, token=None):
        return self.fixture.run(self.fixture.request(method, path, token=token, payload=payload))

    def signup(self, email="new.person@example.test"):
        result = self.request("POST", "/api/v1/auths/signup", {
            "name": "합성 신규 담당자", "email": email, "password": "Fixture-person-only-42!",
            "role": "admin", "system": "EMS", "department": "administrator",
        })
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["role"], "pending")
        return result.json()

    def approve(self, account):
        result = self.request("POST", "/api/v1/users/" + account["id"] + "/update",
                              {"role": "user"}, self.admin["token"])
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["role"], "user")

    def native_menu_capabilities(self, account):
        response = self.request("GET", "/api/ees-work/workspace", token=account["token"])
        self.assertEqual(response.status_code, 200, response.text)
        capabilities = response.json()["capabilities"]
        self.assertEqual(set(capabilities["native_access"]),
                         {"models", "knowledge", "prompts", "skills", "tools", "admin"})
        self.assertTrue(all(type(value) is bool for value in capabilities["native_access"].values()))
        self.assertIs(type(capabilities["native_access_available"]), bool)
        return capabilities

    def install_menu_workflow(self):
        if not os.environ.get("EES_TEST_BRANDING_DIR"):
            self.skipTest("Built EES wheel is required")
        self.fixture.run(self.fixture.install_workflow())

    def test_workspace_native_menu_reads_current_defaults_groups_and_revocation(self):
        """Current Native grants, not login snapshots or EES roles, drive menus."""
        self.install_menu_workflow()
        account = self.signup()
        self.assertEqual(self.request("GET", "/api/ees-work/workspace", token=account["token"]).status_code, 401)
        self.approve(account)
        caps = self.native_menu_capabilities(account)
        self.assertTrue(caps["native_access_available"])
        self.assertFalse(any(caps["native_access"].values()))
        self.assertFalse(caps["can_author"])
        admin = self.native_menu_capabilities(self.admin)
        self.assertTrue(all(admin["native_access"].values()))

        grant = self.request("POST", "/api/v1/groups/create", {
            "name": "Native menu grants", "description": "synthetic",
            "permissions": {"workspace": {"models": True, "skills": True, "knowledge": False, "prompts": False}}},
            self.admin["token"])
        self.assertEqual(grant.status_code, 200, grant.text)
        group_id = grant.json()["id"]
        assigned = self.request("POST", "/api/v1/groups/id/" + group_id + "/users/add",
                                {"user_ids": [account["id"]]}, self.admin["token"])
        self.assertEqual(assigned.status_code, 200, assigned.text)
        caps = self.native_menu_capabilities(account)
        self.assertEqual({key for key, value in caps["native_access"].items() if value}, {"models", "skills"})
        self.assertFalse(caps["can_author"], "Native group permission must not grant EES authorship")

        defaults = self.request("GET", "/api/v1/users/default/permissions", token=self.admin["token"])
        self.assertEqual(defaults.status_code, 200, defaults.text)
        changed = defaults.json()
        changed["workspace"].update(knowledge=True, prompts=True, models_import=True)
        saved = self.request("POST", "/api/v1/users/default/permissions", changed, self.admin["token"])
        self.assertEqual(saved.status_code, 200, saved.text)
        caps = self.native_menu_capabilities(account)
        self.assertEqual({key for key, value in caps["native_access"].items() if value},
                         {"models", "skills", "knowledge", "prompts"}, "Group false does not override default true")

        removed = self.request("POST", "/api/v1/groups/id/" + group_id + "/users/remove",
                               {"user_ids": [account["id"]]}, self.admin["token"])
        self.assertEqual(removed.status_code, 200, removed.text)
        caps = self.native_menu_capabilities(account)
        self.assertEqual({key for key, value in caps["native_access"].items() if value}, {"knowledge", "prompts"})
        self.assertFalse(caps["native_access"]["models"], "Import permission alone is not Native workspace menu access")
        changed["workspace"].update(knowledge=False, prompts=False)
        saved = self.request("POST", "/api/v1/users/default/permissions", changed, self.admin["token"])
        self.assertEqual(saved.status_code, 200, saved.text)
        self.assertFalse(any(self.native_menu_capabilities(account)["native_access"].values()))
        changed["workspace"]["tools"] = True
        saved = self.request("POST", "/api/v1/users/default/permissions", changed, self.admin["token"])
        self.assertEqual(saved.status_code, 200, saved.text)
        caps = self.native_menu_capabilities(account)
        self.assertEqual({key for key, value in caps["native_access"].items() if value}, {"tools"})
        self.assertFalse(caps["can_author"], "D9 includes tools-only users without EES author grants")
        self.assertFalse(caps["is_admin"])

    def test_workspace_native_menu_tools_plugin_and_provider_failure_keep_work_separate(self):
        self.install_menu_workflow()
        account = self.signup()
        self.approve(account)
        linked = self.request("POST", "/api/ees-work/workspace/command", {
            "action": "save_access", "system_id": "EMS", "factory_id": "*", "expected_revision": 0,
            "request_id": str(uuid4()), "principal_kind": "user", "principal_id": account["id"],
            "roles": ["manager"]}, self.admin["token"])
        self.assertEqual(linked.status_code, 200, linked.text)
        caps = self.native_menu_capabilities(account)
        self.assertTrue(caps["can_author"])
        self.assertFalse(any(caps["native_access"].values()))

        defaults = self.request("GET", "/api/v1/users/default/permissions", token=self.admin["token"]).json()
        defaults["workspace"]["tools"] = True
        saved = self.request("POST", "/api/v1/users/default/permissions", defaults, self.admin["token"])
        self.assertEqual(saved.status_code, 200, saved.text)
        caps = self.native_menu_capabilities(account)
        self.assertEqual({key for key, value in caps["native_access"].items() if value}, {"tools"})
        self.assertFalse(caps["is_admin"])
        with patch.object(sys.modules["open_webui.env"], "ENABLE_PLUGINS", False):
            self.assertFalse(any(self.native_menu_capabilities(account)["native_access"].values()))
            admin = self.native_menu_capabilities(self.admin)
            self.assertFalse(admin["native_access"]["tools"])
            self.assertTrue(admin["native_access"]["admin"])

        original_get = self.fixture.config.get

        async def unavailable(key, *args, **kwargs):
            if key == "user.permissions":
                raise RuntimeError("synthetic secret diagnostic must never reach the response")
            return await original_get(key, *args, **kwargs)

        with patch.object(self.fixture.config, "get", unavailable):
            caps = self.native_menu_capabilities(account)
        self.assertFalse(any(caps["native_access"].values()))
        self.assertFalse(caps["native_access_available"])
        self.assertTrue(caps["can_author"])
        self.assertNotIn("synthetic secret", json.dumps(caps))
        self.assertTrue(self.native_menu_capabilities(account)["native_access"]["tools"], "Recovery is read afresh")

    def test_workspace_native_menu_rechecks_pending_during_permission_lookup(self):
        self.install_menu_workflow()
        account = self.signup()
        self.approve(account)
        original_permission = self.fixture.permissions.has_permission
        revoked = False

        async def revoke_during_lookup(user_id, *args, **kwargs):
            nonlocal revoked
            result = await original_permission(user_id, *args, **kwargs)
            if not revoked:
                revoked = True
                await self.fixture.users.Users.update_user_by_id(account["id"], {"role": "pending"})
            return result

        with patch.object(self.fixture.permissions, "has_permission", revoke_during_lookup):
            response = self.request("GET", "/api/ees-work/workspace", token=account["token"])
        self.assertTrue(revoked)
        self.assertEqual(response.status_code, 401, response.text)
        self.assertEqual(response.json()["error"]["code"], "unauthorized")
        self.assertNotIn("capabilities", response.json())

    def test_native_signup_pending_no_membership_and_closed_registration(self):
        """NU-01/02: actual signup ignores client role; closed API rejects."""
        account = self.signup()
        self.assertNotEqual(account["id"], self.admin["id"])
        groups = self.fixture.run(self.fixture.groups.Groups.get_groups_by_member_id(account["id"]))
        self.assertEqual(groups, [])
        users = self.request("GET", "/api/v1/users/", token=account["token"])
        self.assertIn(users.status_code, {401, 403})
        role = self.request("POST", "/api/v1/users/" + account["id"] + "/update",
                            {"role": "admin"}, account["token"])
        self.assertIn(role.status_code, {401, 403})
        closed = self.fixture.run(self.fixture.set_signup(False, self.admin["token"]))
        self.assertEqual(closed.status_code, 200, closed.text)
        denied = self.request("POST", "/api/v1/auths/signup", {
            "name": "Closed signup", "email": "closed@example.test", "password": "Fixture-closed-only-42!"})
        self.assertEqual(denied.status_code, 403, denied.text)
        self.assertIsNone(self.fixture.run(self.fixture.users.Users.get_user_by_email("closed@example.test")))
        self.assertEqual(self.fixture.run(self.fixture.users.Users.get_user_by_id(self.admin["id"])).role, "admin")

    def test_native_password_change_reset_and_existing_token_without_redis(self):
        """NU-06: password changes block old credentials; token revocation needs Redis."""
        account = self.signup()
        self.approve(account)
        second = self.fixture.run(self.fixture.signin(account["email"], "Fixture-person-only-42!"))
        wrong = self.request("POST", "/api/v1/auths/update/password", {
            "password": "wrong-current-password", "new_password": "Fixture-changed-only-42!"}, account["token"])
        self.assertEqual(wrong.status_code, 400, wrong.text)
        changed = self.request("POST", "/api/v1/auths/update/password", {
            "password": "Fixture-person-only-42!", "new_password": "Fixture-changed-only-42!"}, account["token"])
        self.assertEqual((changed.status_code, changed.json()), (200, True))
        old_login = self.request("POST", "/api/v1/auths/signin", {
            "email": account["email"], "password": "Fixture-person-only-42!"})
        self.assertEqual(old_login.status_code, 400)
        fresh = self.fixture.run(self.fixture.signin(account["email"], "Fixture-changed-only-42!"))
        self.assertEqual(fresh["role"], "user")
        self.assertEqual(self.request("GET", "/api/v1/auths/", token=second["token"]).status_code, 200,
                         "Redis-free Native deployment retains existing JWTs until expiry")
        reset = self.request("POST", "/api/v1/users/" + account["id"] + "/update",
            {"password": "Fixture-reset-only-42!"}, self.admin["token"])
        self.assertEqual(reset.status_code, 200, reset.text)
        self.assertEqual(self.request("POST", "/api/v1/auths/signin", {
            "email": account["email"], "password": "Fixture-changed-only-42!"}).status_code, 400)
        self.assertEqual(self.fixture.run(self.fixture.signin(account["email"], "Fixture-reset-only-42!"))["id"], account["id"])
        self.assertEqual(self.request("GET", "/api/v1/auths/", token=second["token"]).status_code, 200)
        self.assertEqual(self.request("POST", "/api/v1/auths/signout", token=fresh["token"]).status_code, 200)
        self.assertEqual(self.request("GET", "/api/v1/auths/", token=second["token"]).status_code, 200)

    def test_pending_group_member_cannot_author_or_use_protected_runtime(self):
        """NU-02/08: group membership never bypasses current Native approval."""
        if not os.environ.get("EES_TEST_BRANDING_DIR"):
            self.skipTest("Built EES wheel is required")
        self.fixture.run(self.fixture.install_workflow())
        pending = self.signup()
        group = self.request("POST", "/api/v1/groups/create", {
            "name": "Pending is not approval", "description": "synthetic", "permissions": {}}, self.admin["token"])
        self.assertEqual(group.status_code, 200, group.text)
        group_id = group.json()["id"]
        assigned = self.request("POST", "/api/v1/groups/id/" + group_id + "/users/add", {
            "user_ids": [pending["id"]]}, self.admin["token"])
        self.assertEqual(assigned.status_code, 200, assigned.text)
        linked = self.request("POST", "/api/ees-work/workspace/command", {
            "action": "save_access", "system_id": "EMS", "factory_id": "*", "expected_revision": 0,
            "request_id": str(uuid4()), "principal_kind": "group", "principal_id": group_id,
            "roles": ["manager", "participant"]}, self.admin["token"])
        self.assertEqual(linked.status_code, 200, linked.text)
        for method, path, body in (
            ("GET", "/api/ees-work/workspace?system_id=EMS", None),
            ("GET", "/api/ees-work/operations?system_id=EMS", None),
            ("POST", "/api/ees-work/workspace/command", {"action":"create_workflow","system_id":"EMS","name":"denied","expected_revision":0,"request_id":str(uuid4())}),
            ("POST", "/api/ees-work/operations", {"action":"execute_job","run_id":"missing","job_id":"missing","expected_revision":0,"request_id":str(uuid4())}),
        ):
            response = self.request(method, path, body, pending["token"])
            self.assertIn(response.status_code, {401, 403}, response.text)
        self.approve(pending)
        permitted=self.request("GET", "/api/ees-work/workspace", token=pending["token"])
        self.assertEqual(permitted.status_code,200,permitted.text)
        self.assertTrue(permitted.json()["capabilities"]["can_author"])
        self.assertIn('read_tool', {term['id'] for term in permitted.json()['help']['terms']})
        examples = self.request("GET", "/api/ees-work/operations?system_id=EMS", token=pending["token"])
        self.assertEqual(examples.status_code, 200, examples.text)
        self.assertEqual(len(examples.json()['tool_examples']), 4)
        recalled = self.request("POST", "/api/v1/users/" + pending["id"] + "/update", {"role": "pending"}, self.admin["token"])
        self.assertEqual(recalled.status_code, 200, recalled.text)
        self.assertIn(self.request("GET", "/api/ees-work/workspace", token=pending["token"]).status_code, {401, 403})


class NativeAuthoringBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from test_ees_work_demo import EESWorkNativeBrowserTests
        cls.chrome = os.environ.get("EES_TEST_CHROME")
        directory = os.environ.get("EES_TEST_BRANDING_DIR")
        if not cls.chrome or not directory:
            if REQUIRED:
                raise RuntimeError("Required Native authoring browser gate needs Chrome and built wheel")
            raise unittest.SkipTest("Native Chrome/wheel unavailable")
        cls.chrome = shutil.which(cls.chrome)
        manifest = json.loads((Path(directory) / "manifest.json").read_text(encoding="utf-8"))
        cls.wheel_path = Path(directory) / manifest["wheel"]["filename"]
        # Reuse trusted-pointer/keyboard and bounded-wait helpers, not its
        # synthetic user setup or inherited test methods.
        for name in ("read", "text", "click", "key", "fill", "navigate",
                     "select_scope", "wait_scope_ready", "open_category", "select_node", "choose"):
            if hasattr(EESWorkNativeBrowserTests, name):
                setattr(cls, name, getattr(EESWorkNativeBrowserTests, name))

    def setUp(self):
        from native_auth_fixture import NativeAuthFixture, NativeAuthUIServer
        from test_ees_chat_theme import ChromePipe
        self.temporary = tempfile.TemporaryDirectory(prefix="ees-native-authoring-")
        self.addCleanup(self.temporary.cleanup)
        self.fixture = NativeAuthFixture(self.wheel_path, Path(self.temporary.name) / "data")
        self.addCleanup(self.fixture.close)
        self.fixture.run(self.fixture.start())
        self.fixture.run(self.fixture.install_workflow())
        self.admin = self.fixture.run(self.fixture.signin())
        self.server = NativeAuthUIServer(self.wheel_path, self.fixture)
        self.addCleanup(self.server.server_close)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.shutdown)
        self.browser = ChromePipe(self.chrome, str(Path(self.temporary.name) / "chrome"))
        self.addCleanup(self.browser.close)
        # unittest records setup/test/teardown failures before cleanups. Collect
        # while this fixture's browser is still alive, even if setup failed.
        self.addCleanup(self.capture_failure_evidence)
        self.browser.navigate("about:blank")
        self.browser.call("Runtime.enable")
        self.browser.call("Network.enable")
        self.browser.call("Page.addScriptToEvaluateOnNewDocument", {"source":
            "localStorage.setItem('locale','ko-KR');localStorage.setItem('version','0.11.3');"})
        self.navigate("/auth")
        self.wait("!!document.querySelector('#email')")

    def tearDown(self):
        self.capture_failure_evidence()
        self.assertEqual(self.server.errors, [])

    def evidence_directory(self):
        # This is already uploaded by the existing Linux workflow. The account
        # gate did not set EES_TEST_SCREENSHOT_DIR, so failures had no artifact.
        directory = Path(os.environ.get("EES_TEST_SCREENSHOT_DIR", ROOT / "dist/ees-work-screenshots"))
        directory.mkdir(parents=True, exist_ok=True)
        return directory

    def screenshot(self, name, *, wait_for_fonts=True):
        if wait_for_fonts:
            self.browser.evaluate('document.fonts.ready.then(()=>true)')
        data = self.browser.call("Page.captureScreenshot", {
            "format": "png", "captureBeyondViewport": False})["data"]
        (self.evidence_directory() / (name + ".png")).write_bytes(base64.b64decode(data))

    def capture_failure_evidence(self):
        result = getattr(self._outcome, "result", None)
        failures = list(getattr(result, "failures", ())) + list(getattr(result, "errors", ()))
        if getattr(self, "failure_evidence_captured", False) or not any(
                case is self or getattr(case, "test_case", None) is self for case, _ in failures):
            return
        self.failure_evidence_captured = True
        name = self._testMethodName + "-failure"
        evidence = {"test": self.id(), "boundary": "Synthetic Native authentication fixture",
                    "last_wait": getattr(self, "last_wait_expression", None),
                    "requests": self.server.requests[-20:], "capture_errors": []}
        try:
            # Preserve the failure as observed even if a font request stalled.
            self.screenshot(name, wait_for_fonts=False)
        except Exception as error:
            evidence["capture_errors"].append("screenshot:" + type(error).__name__)
        try:
            # Record an allowlisted DOM projection, never input values, cookies,
            # storage, tokens, or the authenticated request/response bodies.
            evidence["dom"] = self.browser.evaluate("""(()=>({
                route:location.pathname+location.search,readyState:document.readyState,
                visibilityState:document.visibilityState,hasFocus:document.hasFocus(),
                nativeReady:window.__eesNativeDraftV1?.ready(),
                controls:[...document.querySelectorAll('button,[role=button],#email,#name,#sidebar,#chat-input')]
                  .slice(0,180).map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);
                    return {tag:e.tagName,id:e.id,type:e.getAttribute('type'),role:e.getAttribute('role'),
                      label:e.getAttribute('aria-label'),text:e.matches('button,[role=button]')?e.textContent.trim().slice(0,200):null,
                      disabled:!!e.disabled,hidden:e.hidden,inert:e.inert,ariaHidden:e.getAttribute('aria-hidden'),
                      dataValue:e.getAttribute('data-value'),display:s.display,visibility:s.visibility,
                      rect:{x:r.x,y:r.y,width:r.width,height:r.height},
                      pointerHit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})
            }))()""")
        except Exception as error:
            evidence["capture_errors"].append("dom:" + type(error).__name__)
        try:
            (self.evidence_directory() / (name + ".json")).write_text(
                json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        except Exception as error:
            # Diagnostics must never replace the original test failure.
            print("Native failure evidence unavailable: " + type(error).__name__)

    def api(self, method, path, payload=None, token=None):
        return self.fixture.run(self.fixture.request(method, path, payload=payload, token=token))

    def eventually(self, callback, timeout=9):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if callback():
                return
            time.sleep(.025)
        self.fail("Native persistence did not settle\n" + self.text("body") + repr(self.server.requests[-12:]))

    def current(self, chat_id=None):
        if chat_id is None:
            chat_id = self.browser.evaluate("window.__eesSourceShellV1?.screen()?.chatId || ''")
        result = self.browser_api("GET", "/api/ees-work/state?chat_id=" + chat_id)
        self.assertEqual(result["status"], 200, result)
        return result["data"]

    def assert_user_workspace_zero(self):
        session = self.browser_api("GET", "/api/v1/auths/")["data"]
        self.assertEqual(session["role"], "user")
        self.assertFalse(any(session["permissions"]["workspace"].values()), session["permissions"])

    def group_member_ui(self, group_id, account, member):
        self.navigate("/admin/users/groups?id=" + group_id)
        self.wait("!!document.querySelector('#admin-settings-tabs-container')")
        self.click_text("사용자", selector="#admin-settings-tabs-container button")
        selector = '[role="checkbox"][aria-label="' + account.name + '"]'
        self.wait("!!document.querySelector(" + json.dumps(selector) + ")")
        self.assertEqual(self.read(selector, "getAttribute('aria-checked')"), "false" if member else "true")
        self.click(selector)
        # Native checkbox is optimistic. Verify its real membership commit.
        self.eventually(lambda: (group_id in [g.id for g in self.fixture.run(
            self.fixture.groups.Groups.get_groups_by_member_id(account.id))]) == member)
        self.wait("document.querySelector(" + json.dumps(selector) + ")?.getAttribute('aria-checked') === " + json.dumps("true" if member else "false"))

    def new_browser(self, name):
        from test_ees_chat_theme import ChromePipe
        browser = ChromePipe(self.chrome, str(Path(self.temporary.name) / name))
        self.addCleanup(browser.close)
        self.addCleanup(self.capture_failure_evidence)
        browser.navigate("about:blank")
        browser.call("Runtime.enable")
        browser.call("Network.enable")
        browser.call("Page.addScriptToEvaluateOnNewDocument", {"source":
            "localStorage.setItem('locale','ko-KR');localStorage.setItem('version','0.11.3');"})
        self.browser = browser
        self.navigate("/auth")
        self.wait("!!document.querySelector('#email')")
        return browser

    def wait(self, expression, timeout=9000):
        self.last_wait_expression = expression
        # Native signout performs a full navigation, destroying the old JS
        # context. Do not keep a Promise running inside that dying context.
        deadline = time.monotonic() + timeout / 1000
        while time.monotonic() < deadline:
            try:
                if self.browser.evaluate("Boolean(" + expression + ")"):
                    return
            except AssertionError as error:
                if not any(fragment in str(error) for fragment in
                           ("navigated or closed", "context was destroyed", "Cannot find context", "active page")):
                    raise
            time.sleep(0.025)
        readiness = self.browser.evaluate("({route:location.pathname+location.search,nativeReady:window.__eesNativeDraftV1?.ready(),pickerBusy:document.querySelector('#ees-work-entry .ew-scope-pickers')?.getAttribute('aria-busy'),readyRoute:document.querySelector('#ees-work-entry .ew-scope-pickers')?.dataset.readyRoute,pickerDisabled:document.querySelector('#ees-work-site-trigger')?.disabled})")
        self.fail("Timed out: " + expression + "\n" + self.text("body") + "\nReadiness: " + repr(readiness) + "\nUnknown: " + repr(self.server.unknown))

    def browser_api(self, method, path, payload=None):
        return self.browser.evaluate("(async()=>{const r=await fetch(" + json.dumps(path) + ","
            + "{method:" + json.dumps(method)
            + ",headers:{'Content-Type':'application/json',Authorization:'Bearer '+localStorage.token},"
            + "body:" + (json.dumps(json.dumps(payload)) if payload is not None else "undefined")
            + "});return {status:r.status,data:await r.json()};})()")

    def click_text(self, text, selector="button", exact=True):
        # The auth fields can mount before the signup/config/i18n branch. Wait
        # for the actual localized, enabled pointer target, not merely #email.
        match = "e.textContent.trim()===" + json.dumps(text) if exact else "e.textContent.includes(" + json.dumps(text) + ")"
        actionable = ("e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return " + match
            + "&&!e.disabled&&r.width>0&&r.height>0&&s.visibility==='visible'"
            + "&&r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight"
            + "&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}")
        candidates = "[...document.querySelectorAll(" + json.dumps(selector) + ")]"
        self.wait(candidates + ".some(" + actionable + ")")
        self.browser.evaluate("document.querySelectorAll('[data-native-test-target]').forEach(e=>e.removeAttribute('data-native-test-target'))")
        found = self.browser.evaluate("(()=>{const e=" + candidates + ".find(" + actionable
            + ");if(!e)return false;e.setAttribute('data-native-test-target','true');return true;})()")
        self.assertTrue(found, "Missing native control: " + text + "\n" + self.text("body"))
        self.click("[data-native-test-target]")

    def open_sidebar(self):
        # The source sidebar owns expansion from first render. Its visible
        # geometry and trusted pointer target are the readiness boundary.
        opened = """(()=>{const e=document.querySelector('[data-ees-source-sidebar]'),
            r=e?.getBoundingClientRect(),toggle=e?.querySelector('[data-ees-sidebar-toggle]');
            return !!e&&e.dataset.compact==='false'&&toggle?.getAttribute('aria-expanded')==='true'
                &&!e.closest('[inert]')&&r.width>200&&r.height>50&&r.x>=0&&r.y>=0
                &&r.right<=innerWidth&&getComputedStyle(e).visibility==='visible'
                &&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+50));})()"""
        opening = """[...document.querySelectorAll('[data-ees-source-sidebar] [data-ees-sidebar-toggle][aria-expanded="false"]')].some(e=>{
            const r=e.getBoundingClientRect();return !e.disabled&&!e.closest('[inert]')&&r.width>0&&r.height>0
                &&r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
                &&getComputedStyle(e).visibility==='visible'
                &&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})"""
        self.wait(opened + " || " + opening)
        if not self.browser.evaluate(opened):
            self.click('[data-ees-source-sidebar] [data-ees-sidebar-toggle]')
        self.wait(opened)

    def login_ui(self, email, password):
        self.navigate("/auth")
        self.wait("!!document.querySelector('#email')")
        self.fill("#email", email)
        self.fill("#password", password)
        self.click('button[type="submit"]')
        self.wait("location.pathname !== '/auth'")

    def select_native(self, selector, value):
        position = self.browser.evaluate("(()=>{const e=document.querySelector(" + json.dumps(selector)
            + ");return e?[...e.options].findIndex(o=>o.value===" + json.dumps(value) + "):-1})()")
        self.assertGreaterEqual(position, 0)
        # Open the native picker so intermediate Arrow keys do not dispatch
        # onchange/load for every option before the intended selection commits.
        self.click(selector)
        self.key("Home", 36)
        for _ in range(position):
            self.key("ArrowDown", 40)
        self.key("Enter", 13)
        self.key("Tab", 9)
        self.wait("document.querySelector(" + json.dumps(selector) + ")?.value === " + json.dumps(value))

    def open_user_editor(self, email):
        self.navigate("/admin/users/overview")
        self.wait("[...document.querySelectorAll('tr')].some(e=>e.innerText.includes(" + json.dumps(email) + "))")
        self.browser.evaluate("[...document.querySelectorAll('tr')].find(e=>e.innerText.includes("
            + json.dumps(email) + ")).setAttribute('data-native-test-user','true')")
        self.click('[data-native-test-user] td:nth-child(2) button')
        self.wait("!!document.querySelector('select[aria-label]')")

    def logout_ui(self, name):
        # Both collapsed and expanded Native sidebars can remain mounted; only
        # the control actually on screen is a valid trusted-pointer target.
        self.wait("[...document.querySelectorAll('button[aria-label=\"사용자 메뉴\"]')].some(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})")
        self.browser.evaluate("document.querySelectorAll('[data-native-menu]').forEach(e=>e.removeAttribute('data-native-menu'));[...document.querySelectorAll('button[aria-label=\"사용자 메뉴\"]')].find(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}).setAttribute('data-native-menu','true')")
        self.click('[data-native-menu]')
        self.click_text("로그아웃", selector='button,[role="menuitem"]', exact=False)
        self.wait("location.pathname === '/auth'")

    def signup_ui(self, email="author.a@example.test", name="합성 EMS 담당자 A"):
        self.click_text("가입")
        self.wait("!!document.querySelector('#name')")
        self.fill("#name", name)
        self.fill("#email", email)
        self.fill("#password", "Fixture-person-only-42!")
        self.click('button[type="submit"]')
        self.wait("location.pathname !== '/auth'")
        account = self.fixture.run(self.fixture.users.Users.get_user_by_email(email))
        self.assertIsNotNone(account)
        self.assertEqual(account.role, "pending")
        self.assertEqual(self.fixture.run(self.fixture.groups.Groups.get_groups_by_member_id(account.id)), [])
        return account

    def test_closed_native_signup_ui_and_direct_api(self):
        result = self.fixture.run(self.fixture.set_signup(False, self.admin["token"]))
        self.assertEqual(result.status_code, 200, result.text)
        self.navigate("/auth")
        self.wait("!!document.querySelector('#email')")
        self.assertFalse(self.browser.evaluate("[...document.querySelectorAll('button')].some(e=>e.textContent.trim()==='가입')"))
        denied = self.api("POST", "/api/v1/auths/signup", {
            "name": "Closed browser signup", "email": "closed.browser@example.test", "password": "Fixture-closed-only-42!"})
        self.assertEqual(denied.status_code, 403, denied.text)
        self.screenshot("nu-closed-native-signup")

    def work_command(self, action, expected_revision=0, **values):
        body={"action":action,"expected_revision":expected_revision,"request_id":str(uuid4()),**values}
        result=self.browser_api("POST","/api/ees-work/workspace/command",body)
        self.assertEqual(result["status"],200,result);self.assertTrue(result["data"]["ok"],result)
        return result["data"]

    def enter_authoring(self):
        self.wait("document.querySelector('#ees-work-entry')")
        self.open_sidebar();self.click('[data-action="mode"][data-mode="author"]')
        self.wait("document.querySelector('#ees-work-designer')")

    def create_ui_procedure(self,name):
        self.enter_authoring()
        # Match the initialized-list boundary used by the other authoring
        # fixture before physical clicks can race the default rows' arrival.
        prepared = self.browser.evaluate('window.__eesNativeWorkV1.refresh()')
        self.assertTrue(prepared and prepared['initial_procedures_ready'], prepared)
        self.wait("document.querySelector('.ew-author-list,[data-author-action=list]')")
        if self.browser.evaluate("!!document.querySelector('[data-author-action=list]')"):
            self.click('[data-author-action=list]')
        self.wait("JSON.stringify([...document.querySelectorAll('.ew-author-list [data-author-action=open]')].map(button=>button.dataset.id)) === JSON.stringify(" +
                  json.dumps([workflow['id'] for workflow in prepared['workflows']]) + ")")
        self.wait("document.querySelector('[data-author-action=create]') && !document.querySelector('[data-author-action=create]').disabled")
        self.click('[data-author-action="create"]')
        self.wait("document.querySelector('#ew-procedure-create #ew-procedure-name')")
        self.fill('#ew-procedure-name',name);self.click('[data-author-action=procedure_create]')
        self.wait("document.querySelector('[data-author-action=tab][data-tab=content]')")
        # A new procedure has no stage yet: its stage name field is already open.
        self.wait("document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 단계 이름\"]')")
        state=self.browser_api("GET","/api/ees-work/workspace")["data"]
        return next(item["id"] for item in state["workflows"] if item["name"]==name)

    def add_stage_ui(self, name):
        # With no stage yet the stage name field is already open.
        if not self.browser.evaluate("!!document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 단계 이름\"]')"):
            self.click('[data-author-action=add_stage]')
        self.wait("document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 단계 이름\"]')")
        self.fill('#ew-stage-editor [name=name]', name)
        self.click('[data-author-action=inline_apply]')
        # A new stage opens with its job name field ready.
        self.wait("document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 작업 이름\"]')")

    def add_job_ui(self, name):
        if not self.browser.evaluate("!!document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 작업 이름\"]')"):
            self.click('[data-author-action=add_job]')
        self.wait("document.querySelector('#ew-stage-editor [name=name][aria-label=\"새 작업 이름\"]')")
        self.fill('#ew-stage-editor [name=name]', name)
        self.click('[data-author-action=inline_apply]')
        self.wait("document.activeElement?.matches('#ew-stage-editor [name=name]') && document.activeElement.value === ''")
        self.click('.ew-stage-body .ew-job-row:last-child [data-author-action=node]')
        self.wait("document.querySelector('#ew-author-node [name=job_guidance]')")

    def send_native_chat_question(self, question):
        before = len(self.server.completions)
        if self.browser.evaluate("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'closed'"):
            self.click('[data-ees-chat-toggle]')
        self.wait("document.querySelector('[data-ees-chat-surface] #chat-input')?.checkVisibility()")
        self.fill('#chat-input', question)
        self.click('#send-message-button')
        self.eventually(lambda: len(self.server.completions) > before)
        request = deepcopy(self.server.completions[-1])
        if self.browser.evaluate("document.querySelector('[data-ees-source-shell]').dataset.eesChatState === 'overlay'"):
            self.click('[data-ees-chat-close]')
        self.wait("document.querySelector('[data-ees-work-surface] #ees-work-designer')?.checkVisibility()")
        return request

    def prepare_native_chat_proposal(self, definition, question='설명 제안'):
        """Actual installed Tool validation; only its event transport is queued.

        The complete central-chat suite covers socket delivery and tool history.
        This account fixture captures that same fixed callback before delivering
        it to the real browser, so a late A callback can be tested after B login.
        It never calls the retired panel workspace/proposal request endpoint.
        """
        import importlib
        tool = importlib.import_module('open_webui.ees_workflow_tool').Tools()
        reference = self.browser.evaluate('window.__eesNativeWorkV1.captureReference()')
        chat_id = self.browser.evaluate("window.__eesSourceShellV1?.screen()?.chatId || ''")
        self.assertTrue(chat_id, 'Native proposal requires an actual personal chat route')
        current = self.browser_api('GET', '/api/v1/auths/')['data']
        user = self.fixture.run(self.fixture.users.Users.get_user_by_id(current['id']))
        captured = []
        async def queue_event(event):
            self.assertEqual(event['type'], 'execute')
            self.assertIn('api.propose(chatId,payload)', event['data']['code'])
            captured.append(event['data']['code'])
            return {'ok': False, 'code': 'synthetic_delivery_queued'}
        result = self.fixture.run(tool.ees_workflow_propose(
            workflow_id=reference['workflow_id'], base_revision=reference['revision'],
            definition=deepcopy(definition), context_id=reference['context_id'],
            __user__=user, __metadata__={'chat_id': chat_id, 'ees_work_reference': reference},
            __event_call__=queue_event))
        self.assertFalse(result['ok'], result)
        self.assertEqual(len(captured), 1, result)
        request = {'actor_id': current['id'], 'context': {'reference': reference, 'source': deepcopy(definition)}, 'instruction': question}
        self.server.proposal_requests.append(request)
        return captured[0]

    def deliver_native_chat_proposal(self, code):
        return self.browser.evaluate('(async()=>{' + code + '})()')

    def test_native_authoring_conflict_keeps_unsaved_draft_and_published_version(self):
        self.login_ui("administrator@example.test","Fixture-admin-only-42!")
        key=self.create_ui_procedure("동시 편집 검증")
        self.add_stage_ui('아직 저장하지 않은 단계')
        prior=self.browser_api("GET","/api/ees-work/workspace?workflow_id="+key)["data"]["workflow"]
        changed=deepcopy(prior["draft"]);changed["name"]='다른 요청의 저장'
        saved=self.work_command('save_draft',expected_revision=prior['revision'],workflow_id=key,definition=changed)
        self.click('[data-author-action="save"]')
        self.wait("document.querySelector('#ees-work-designer [role=alert]')")
        self.assertIn('아직 저장하지 않은 단계', self.text('[data-author-action=stage_toggle]'))
        after=self.browser_api("GET","/api/ees-work/workspace?workflow_id="+key)["data"]["workflow"]
        self.assertEqual(after['draft']['name'],'다른 요청의 저장');self.assertEqual(after['revision'],saved['revision'])
        self.assertIsNone(after['published_version']);self.screenshot('integrated-native-authoring-conflict')


    def test_native_ai_proposal_requires_apply_save_and_cancel_preserves_draft(self):
        self.login_ui("administrator@example.test", "Fixture-admin-only-42!")
        from native_ui_fixture import chat_record
        chat = chat_record('native-authoring-proposal-chat')
        chat['user_id'] = self.admin['id']
        self.fixture.chats[chat['id']] = chat
        self.navigate('/c/' + chat['id'])
        key = self.create_ui_procedure("제안 경계 검증")
        self.add_stage_ui('제안 검증 단계')
        self.add_job_ui('직접 편집할 작업')
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '2'")
        before = self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow']
        self.fill('#ew-author-node [name=job_guidance]', '직접 편집한 미저장 값')
        proposed = deepcopy(before['draft'])
        proposed['description'] = '반영 전 합성 제안'
        job = next(node for node in proposed['nodes'].values() if node['type'] == 'j')
        job['instructions'] = '반영 전 합성 제안'
        code = self.prepare_native_chat_proposal(proposed)
        accepted = self.deliver_native_chat_proposal(code)
        self.assertTrue(accepted['ok'], accepted)
        self.wait("document.querySelector('footer [data-author-action=ai_apply]')")
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), '직접 편집한 미저장 값')
        self.assertEqual(self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow'], before)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('[name=ai_prompt],[data-author-action=ai_propose],[data-author-action=ai_cancel]')"))
        self.click('footer [data-author-action=ai_apply]')
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), '반영 전 합성 제안')
        self.assertEqual(self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow'], before)
        discarded = deepcopy(proposed)
        discarded['description'] = '버릴 추가 제안'
        discarded['nodes'][job['id']]['instructions'] = '버릴 추가 제안'
        self.assertTrue(self.deliver_native_chat_proposal(self.prepare_native_chat_proposal(discarded))['ok'])
        self.click('footer [data-author-action=ai_discard]')
        self.wait("!document.querySelector('[data-author-action=ai_apply]')")
        self.assertEqual(self.read('#ew-author-node [name=job_guidance]', 'value'), '반영 전 합성 제안')
        self.assertEqual(self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow'], before)
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '3'")
        after = self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow']
        self.assertEqual(after['draft']['description'], '반영 전 합성 제안')
        self.assertIsNone(after['published_version'])
        self.screenshot('integrated-native-ai-proposal-not-auto-save')

    def test_native_check_items_are_written_ticked_and_finish_the_round(self):
        # 2026-11-18: a person's check list is written with the job and ticked on the job row.
        self.login_ui("administrator@example.test", "Fixture-admin-only-42!")
        key = self.create_ui_procedure("확인 항목 검증")
        self.add_stage_ui('점검')
        self.add_job_ui('설비 두 곳 점검')
        kinds = "[...document.querySelectorAll('#ew-author-node [name=result_block]')].filter(e=>e.checked).map(e=>e.value).join()"
        self.assertEqual(self.browser.evaluate(kinds), 'human_confirm')
        self.assertFalse(self.browser.evaluate("!!document.querySelector('.ew-check-items')"))
        self.click('#ew-author-node input[name=result_block][value=checklist] + span')
        self.wait("document.querySelector('#ew-check-item-0')")
        names = ['펌프 누수 없음', '밸브 개폐 정상']
        self.fill('#ew-check-item-0', names[0])
        self.wait("document.querySelector('#ew-check-item-1')")
        # A Korean syllable composed in the last row adds the next row without redrawing the input in use.
        self.click('#ew-check-item-1')
        self.browser.evaluate("document.querySelector('#ew-check-item-1').dataset.probe='kept'")
        self.browser.call('Input.imeSetComposition', {'text': '밸', 'selectionStart': 1, 'selectionEnd': 1})
        self.wait("document.querySelector('#ew-check-item-2')")
        focused = "[document.activeElement.id,document.activeElement.dataset.probe,document.activeElement.value].join('|')"
        self.assertEqual(self.browser.evaluate(focused), 'ew-check-item-1|kept|밸')
        self.browser.call('Input.insertText', {'text': names[1]})
        self.assertEqual(self.browser.evaluate(focused), 'ew-check-item-1|kept|' + names[1])
        self.assertEqual(self.browser.evaluate("[...document.querySelectorAll('#ew-author-node [data-author-action=check_item_remove]')].map(e=>e.getAttribute('aria-label')).join()"), '확인 항목 1 삭제,확인 항목 2 삭제')
        self.screenshot('check-items-authoring')
        # Saving straight from the row being typed takes one click.
        self.click('[data-author-action=save]')
        self.wait("document.querySelector('[data-author-status]')?.textContent.includes('저장됨')")
        # 저장 keeps the draft; 게시 publishes it (mock 21 rev 2).
        self.assertEqual(self.text('[data-author-action=publish]'), '게시')
        self.click('[data-author-action=publish]')
        self.wait("document.querySelector('[data-author-status]')?.dataset.status === 'published'")
        saved = self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow']
        job = next(node for node in saved['draft']['nodes'].values() if node['type'] == 'j')
        self.assertEqual(saved['published_version'], 1)
        self.assertEqual(job['result_block'], 'checklist')
        self.assertEqual([item['name'] for item in job['confirmation_items']], names)
        # Work side: start without a form, tick each item where it is listed, then finish.
        self.click('[data-action=mode][data-mode=work]')
        control = '#sidebar [data-action=workflow][data-workflow-id="' + key + '"]'
        self.wait('document.querySelector(' + json.dumps(control) + ')')
        self.click(control)
        self.wait("document.querySelector('#ees-work-panel [data-action=overview_start]')")
        self.click('#ees-work-panel [data-action=overview_start]')
        self.wait("document.querySelectorAll('#ees-work-panel input[data-stage-check]:not(:disabled)').length === 2")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog')"))
        # 2026-12-01 (design mock 24 revision 2): the count of ticks is where the job's row says how it stands.
        self.assertEqual(self.text('#ees-work-panel .ew-run-job [data-decision-status]'), '0 / 2')
        for done in (1, 2):
            self.click('#ees-work-panel input[data-stage-check]')
            self.wait("document.querySelectorAll('#ees-work-panel .ew-vd-check-done').length === %d" % done)
        self.wait("document.querySelector('#ees-work-panel [data-action=finish_run]')")
        self.screenshot('check-items-all-ticked')
        state = self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']
        run = next(item for item in state['runs'] if item['workflow_id'] == key)
        ticked = next(iter(run['jobs'].values()))
        self.assertEqual(ticked['status'], 'completed')
        self.assertEqual(sorted(item['item_id'] for item in ticked['decisions']), sorted(item['id'] for item in job['confirmation_items']))
        self.assertEqual(len(run['attempts']), 1)
        self.click('#ees-work-panel [data-action=finish_run]')
        self.wait("document.querySelector('#ees-work-panel [data-action=overview_start]') && document.querySelector('#ees-work-panel .ew-last-run')")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog')"))
        closed = next(item for item in self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['runs'] if item['id'] == run['id'])
        self.assertEqual(closed['status'], 'completed')
        # A changed input asks for the list to be ticked again (PR #152 review, 2026-11-19). The earlier
        # ticks used to stay shown as done, leaving nothing to tick and no way to finish the round.
        def command(**body):
            result = self.browser_api('POST', '/api/ees-work/workspace/command', {'request_id': str(uuid4()), **body})
            self.assertTrue(result['data'].get('ok'), result)
            return result['data']

        def open_stage():
            self.browser.evaluate('location.reload()')
            self.wait("document.querySelector('[data-action=mode][data-mode=work]')")
            self.click('[data-action=mode][data-mode=work]')
            self.wait('document.querySelector(' + json.dumps(control) + ')')
            self.click(control)

        latest = self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['workflow']
        draft = latest['draft']; job_id = next(name for name, node in draft['nodes'].items() if node['type'] == 'j')
        draft['nodes'][job_id]['inputs'] = [{'id': 'note', 'name': '비고', 'type': 'text', 'required': False}]
        saved_again = command(action='save_draft', workflow_id=key, definition=draft, expected_revision=latest['revision'])
        command(action='publish_workflow', workflow_id=key, expected_revision=saved_again['revision'])
        open_stage()
        self.wait("document.querySelector('#ees-work-panel [data-action=overview_start]')")
        self.click('#ees-work-panel [data-action=overview_start]')
        # The job now asks for a value. No window asks for it at the start (2026-11-19): it is asked under the job's
        # row, next to the list to tick, and is left empty here.
        self.wait("document.querySelectorAll('#ees-work-panel input[data-stage-check]:not(:disabled)').length === 2")
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-dialog[open]')"))
        self.assertEqual(self.read('#ees-work-panel [data-stage-values] [data-work-input][name=note]', 'value'), '')
        for done in (1, 2):
            self.click('#ees-work-panel input[data-stage-check]')
            self.wait("document.querySelectorAll('#ees-work-panel .ew-vd-check-done').length === %d" % done)
        self.wait("document.querySelector('#ees-work-panel [data-action=finish_run]')")
        second = next(item for item in self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['runs'] if item['status'] == 'open')
        changed = command(action='save_inputs', run_id=second['id'], expected_revision=second['revision'], inputs={'note': '밸브 손잡이 헐거움'})
        self.assertEqual(changed['run']['jobs'][job_id]['status'], 'review_required')
        open_stage()
        self.wait("document.querySelector('#ees-work-panel .ew-run-stage')")
        if self.browser.evaluate("!document.querySelector('#ees-work-panel input[data-stage-check]')"):
            self.unfold_stage()
        self.wait("document.querySelectorAll('#ees-work-panel input[data-stage-check]:not(:disabled)').length === 2")
        # The row says one thing about how the job stands: that it is to be looked at again. The two boxes above
        # are empty again, which is what the count used to say.
        self.assertEqual(self.text('#ees-work-panel [data-recheck]'), '다시 검토 필요')
        self.assertEqual(self.browser.evaluate("document.querySelectorAll('#ees-work-panel input[data-stage-check]:checked').length"), 0)
        self.assertFalse(self.browser.evaluate("!!document.querySelector('#ees-work-panel .ew-vd-check-done,#ees-work-panel [data-action=finish_run]')"))
        self.screenshot('check-items-tick-again')
        for done in (1, 2):
            self.click('#ees-work-panel input[data-stage-check]')
            self.wait("document.querySelectorAll('#ees-work-panel .ew-vd-check-done').length === %d" % done)
        self.wait("document.querySelector('#ees-work-panel [data-action=finish_run]')")
        self.click('#ees-work-panel [data-action=finish_run]')
        self.wait("document.querySelector('#ees-work-panel [data-action=overview_start]')")
        finished = next(item for item in self.browser_api('GET', '/api/ees-work/workspace?workflow_id=' + key)['data']['runs'] if item['id'] == second['id'])
        self.assertEqual(finished['status'], 'completed')
        self.assertEqual(sorted((item['item_id'], item['result_revision']) for item in finished['jobs'][job_id]['decisions']),
                         sorted((item['id'], revision) for item in job['confirmation_items'] for revision in (1, 2)))

    def test_native_new_signup_and_approval_ui(self):
        account = self.signup_ui()
        self.wait("document.body.innerText.includes('계정 활성화 대기')")
        self.assertIn(self.browser_api("GET", "/api/ees-work/state")["status"], {401, 403})
        # A settled FontFaceSet does not prove that a runner can render Korean.
        # Observe the visible Native heading's actual glyph font before capture.
        self.browser.evaluate('document.fonts.ready.then(()=>true)')
        selector = '.text-center.text-2xl'
        measured = self.browser.evaluate("""(selector=>{const e=document.querySelector(selector),s=getComputedStyle(e);
            return {readyState:document.readyState,fontStatus:document.fonts.status,
                text:e.textContent,fontFamily:s.fontFamily,
                koreanCharacters:(e.textContent.match(/[가-힣]/g)||[]).length};})(""" + json.dumps(selector) + ")")
        self.browser.call('DOM.enable')
        self.browser.call('CSS.enable')
        document = self.browser.call('DOM.getDocument')
        node = self.browser.call('DOM.querySelector', {'nodeId': document['root']['nodeId'], 'selector': selector})
        measured['platformFonts'] = self.browser.call('CSS.getPlatformFontsForNode', {'nodeId': node['nodeId']})['fonts']
        (self.evidence_directory() / 'sa-signup-pending-fonts.json').write_text(
            json.dumps(measured, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        self.assertGreater(measured['koreanCharacters'], 0, measured)
        self.assertGreaterEqual(sum(font['glyphCount'] for font in measured['platformFonts']
                                    if font['familyName'] in {'Noto Sans KR', 'Noto Sans KR Thin'}),
                                measured['koreanCharacters'], measured)
        self.screenshot("sa-signup-pending")
        self.click_text("로그아웃")
        self.login_ui("administrator@example.test", "Fixture-admin-only-42!")
        self.open_user_editor(account.email)
        self.select_native('select[aria-label]', 'user')
        self.click_text("저장", selector='button[type="submit"]')
        self.wait("!document.querySelector('select[aria-label]')")
        self.assertEqual(self.fixture.run(self.fixture.users.Users.get_user_by_id(account.id)).role, 'user')
        self.screenshot("sa-native-approved-user")
        self.logout_ui("합성 기존 관리자")
        self.login_ui(account.email, "Fixture-person-only-42!")
        self.wait("!!document.querySelector('#chat-input.ProseMirror')")
        capabilities = self.browser_api("GET", "/api/ees-work/authoring/capabilities")
        self.assertFalse(capabilities["data"]["can_author"], capabilities)
        self.assertEqual(capabilities["data"]["managed_systems"], [])
        session = self.browser_api("GET", "/api/v1/auths/")["data"]
        self.assertEqual(session["role"], "user")
        self.assertFalse(any(session["permissions"]["workspace"].values()))
        self.fill("#chat-input", "승인받은 일반 사용자로 처음 질문합니다")
        self.click("#send-message-button")
        self.wait("document.body.innerText.includes('실제 대화 입력이 전달되었습니다.')")
        self.first_chat = self.browser.evaluate("location.pathname.split('/')[2]")
        self.screenshot("sa-approved-first-chat")
        self.assertTrue(self.server.completions)
        self.assertEqual(self.server.chats[self.first_chat]["user_id"], account.id)
        # Native approval alone grants no EES scope and no Native workspace permission.
        empty=self.browser_api("GET","/api/ees-work/workspace")["data"]
        self.assertEqual(empty['workflows'],[]);self.assertFalse(empty['capabilities']['can_author'])
        forbidden=self.browser_api('POST','/api/ees-work/workspace/command',{'action':'create_workflow','system_id':'EMS','name':'권한 없는 생성','expected_revision':0,'request_id':str(uuid4())})
        self.assertEqual(forbidden['status'],403,forbidden)
        group=self.api('POST','/api/v1/groups/create',{'name':'이름으로 권한을 얻지 않는 합성 그룹','description':'synthetic','permissions':{}},self.admin['token']).json()
        membership=self.api('POST','/api/v1/groups/id/'+group['id']+'/users/add',{'user_ids':[account.id]},self.admin['token'])
        self.assertEqual(membership.status_code,200,membership.text)
        unmapped=self.browser_api('GET','/api/ees-work/workspace')['data'];self.assertFalse(unmapped['capabilities']['can_author'])
        grant=self.api('POST','/api/ees-work/workspace/command',{'action':'save_access','system_id':'EMS','factory_id':'*','principal_kind':'group','principal_id':group['id'],'roles':['manager','participant'],'expected_revision':0,'request_id':str(uuid4())},self.admin['token'])
        self.assertEqual(grant.status_code,200,grant.text)
        self.browser.evaluate('window.__eesNativeWorkV1.refresh()')
        # A new authorization scope does not silently choose a workplace.
        self.click('#ees-work-system-trigger')
        self.wait("document.querySelector('[data-action=choose_system][data-system-id=EMS]')")
        self.click('[data-action=choose_system][data-system-id=EMS]')
        key=self.create_ui_procedure('합성 담당자 작성 절차')
        self.add_stage_ui('현장 확인')
        self.add_job_ui('사람의 명시적 판정')
        self.click('[data-author-action="save"]');self.wait("document.querySelector('[data-author-status]')?.dataset.authorRevision === '2'")
        self.click('.ew-procedure-menu>summary');self.click('[data-author-action="validate"]');self.wait("document.querySelector('.ew-author-validation')")
        self.click('[data-author-action=publish]')
        self.wait("!document.querySelector('#ees-work-dialog') && document.querySelector('[data-author-status]')?.dataset.status === 'published'")
        self.click('[data-author-action=tab][data-tab=history]')
        self.wait("[...document.querySelectorAll('.ew-author-history strong')].some(node=>node.textContent.trim()==='게시 v1')")
        published=self.browser_api('GET','/api/ees-work/workspace?workflow_id='+key)['data']['workflow']
        self.assertEqual(published['published_version'],1);self.assert_user_workspace_zero()
        self.assertEqual(self.fixture.run(self.fixture.groups.Groups.get_group_by_id(group['id'])).permissions,{})
        self.assertEqual(self.server.chats[self.first_chat]['user_id'],account.id)
        self.screenshot('integrated-native-group-author-published')
        removed=self.api('POST','/api/v1/groups/id/'+group['id']+'/users/remove',{'user_ids':[account.id]},self.admin['token'])
        self.assertEqual(removed.status_code,200,removed.text)
        self.browser.evaluate('window.__eesNativeWorkV1.refresh()')
        denied=self.browser_api('POST','/api/ees-work/workspace/command',{'action':'save_draft','workflow_id':key,'definition':published['draft'],'expected_revision':published['revision'],'request_id':str(uuid4())})
        self.assertEqual(denied['status'],403,denied)
        self.assert_user_workspace_zero()


if __name__ == "__main__":
    unittest.main()
