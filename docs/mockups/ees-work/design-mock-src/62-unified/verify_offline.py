"""Shared offline Chromium harness for the self-contained 62 HTML."""

from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
DEFAULT_HTML = ROOT.parents[1] / "design-mock-62-unified.html"
errors = []
requests = []
tests = []
out = None


@contextmanager
def session(path, chromium, capture=None):
    global b, html, out
    errors.clear()
    requests.clear()
    tests.clear()
    html = path.read_text(encoding="utf-8")
    out = capture
    if out:
        out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=chromium)
        try:
            yield
            intact()
        finally:
            b.close()
            if errors or requests:
                print("Errors", errors[:2], "requests", requests[:2])


def load(w=1440, h=900, *, start):
    global page
    page = b.new_page(viewport={"width": w, "height": h}, has_touch=True, offline=True)
    page.set_default_timeout(6000)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on(
        "request",
        lambda req: requests.append(req.url[:100]) if not req.url.startswith(("data:", "blob:")) else None,
    )
    if start:
        page.evaluate("h=>location.hash=h", start)
    page.set_content(html)
    page.evaluate("document.fonts.ready")
    page.wait_for_selector("main .bar:visible")
    settle()


def settle():
    page.evaluate(
        "()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))"
    )


def route():
    return page.evaluate("location.hash")


def expect_hash(value):
    page.wait_for_function("want=>location.hash===want", arg="#" + value)
    settle()
    assert route() == "#" + value


def go(where):
    page.evaluate("h=>location.hash=h", where)
    expect_hash(where)


def loc(selector):
    return page.locator(selector)


def btn(label):
    return page.get_by_role("button", name=label, exact=True)


def txt(selector):
    return loc(selector).inner_text()


def click(selector):
    loc(selector).click()


def choose(label):
    btn(label).click()


def press(key):
    page.keyboard.press(key)


def snap(name):
    if out is not None:
        page.mouse.move(0, 0)
        settle()
        page.screenshot(path=out / (name + ".png"), animations="disabled")


def intact():
    assert not errors, [v[:180] for v in errors[:4]]
    assert not requests, requests[:3]


def finish():
    page.context.close()
    intact()


def ok(label, cond=True):
    assert cond, label
    tests.append(label)
    print(label, flush=True)
