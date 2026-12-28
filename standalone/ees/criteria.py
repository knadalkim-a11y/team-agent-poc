"""Fixed synthetic inputs and selected expectations, separate from drafts and run receipts."""

from __future__ import annotations

import json
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from . import training
from .engine.authoring import WorkflowError, _fail, _hash, _now, _value
from .engine.definition import _dump, _id, _public
from .engine.reviews import item_basis

_MAX_ACTIVE_CRITERIA = 100
_MAX_ACTIVE_CHARS = 4_000_000


# A change never rewrites the first comparison. The same store backup covers all
# revisions, including procedures which predate this optional, additive table.
def initialize(work):
    with work._db(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS work_criteria (
            workflow_id TEXT NOT NULL REFERENCES work_definitions(id),
            criterion_id TEXT NOT NULL, revision INTEGER NOT NULL,
            actor_id TEXT NOT NULL, saved_at TEXT NOT NULL,
            basis TEXT NOT NULL, reason TEXT NOT NULL, spec TEXT,
            PRIMARY KEY(workflow_id,criterion_id,revision)
        )""")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


Key = Annotated[str, Field(min_length=1, max_length=240)]
# A stand-in can encode four 160-character identifiers, or a quoted field name.
InputID = Annotated[str, Field(min_length=1, max_length=1024)]
Name = Annotated[str, Field(min_length=1, max_length=72)]
# Never accept raw request/response documents, file descriptors or evidence notes.
Scalar = str | int | float | bool | None
Cell = Scalar | list[Scalar]
Choice = Literal["", "completed", "action_required", "unchecked"]
CriterionID = Annotated[str, Field(pattern=r"^case-[0-9a-f]{24}$")]


class Scope(Strict):
    kind: Literal["all", "stage", "job", "api"]
    key: Key
    connectionId: Key | None = None


class Replacement(Strict):
    line: int = Field(ge=1)
    values: dict[Key, Cell]


class Hint(Strict):
    job: Key
    label: str
    value: str


class Batch(Strict):
    rows: list[dict[Key, Cell]] = Field(max_length=1000)
    failed: bool = False


class Answer(Strict):
    job: Key
    id: Key
    api: Key
    version: int = Field(ge=1)
    title: str
    state: Literal["ok", "empty", "fail"]
    batches96: list[Batch] = Field(max_length=100)
    labels: list[list[str]]


class Groups(Strict):
    path: bool
    data: bool
    human: bool


class Checkpoint(Strict):
    job: Key
    name: str
    no: str
    to: str
    state: Literal["manual", "ok", "empty", "fail"]
    wait: bool
    calls: list[Key]
    title: str


class ReviewSource(Strict):
    job_id: Key
    connection_id: Key
    field: str | None = None
    label: str | None = None
    whenMissing: Literal["skip", "note"] | None = None
    columns: list[Key] | None = None


class Review(ReviewSource):
    additional: list[ReviewSource] | None = Field(default=None, max_length=99)


class ContextInput(Strict):
    job_id: Key
    input: Key


class CheckField(Strict):
    job_id: Key
    connection_id: Key
    field: Key


class CheckBasis(Strict):
    id: Key
    sources: list[CheckField]


class ReviewOptions(Strict):
    guide: str
    draft: bool
    hidden: bool
    caption: str
    input: ContextInput | None
    basis: list[CheckBasis]


class Confirmation(Strict):
    job: Key
    name: str
    wait: bool
    required: bool
    decision: Choice
    judge: bool
    checks: list[list[str]]
    review: Review | None
    reviewOptions: ReviewOptions | None = None


class Binding(Strict):
    job: Key
    id: Key
    field: Key
    label: str
    title: str
    origin: str
    type: Literal["input", "shared", "result", "constant"]
    substitute: bool
    signature: list[str | None]
    values: list[Cell]
    sourceRows: list[list[str]]
    each: bool


class Spec(Strict):
    format_version: Literal[96] = Field(alias="schema")
    id: CriterionID
    name: Name
    promise: str
    scope: str
    pick: Scope
    stageKey: Key | None = None
    start: Key
    next: Key
    test: Key | None = None
    inputs: dict[Key, dict[InputID, Cell | list[Replacement]]]
    hints: list[Hint]
    answers: list[Answer]
    decisions: dict[Key, Choice]
    groups: Groups
    path: list[Checkpoint] = Field(min_length=1)
    human: list[Confirmation]
    data: list[Binding]
    forbid: list[Key]
    require: list[Key]
    names: dict[Key, str] = Field(default_factory=dict)
    waiting: str
    incomplete: bool
    outside: str
    atSave: Literal["match", "miss", "unknown"]


class Change(Strict):
    workflow_id: Key
    expected_revision: int = Field(ge=0)
    workflow_revision: int = Field(ge=1)
    published_version: int | None = Field(default=None, ge=1)
    criterion_id: CriterionID
    action: Literal["save", "archive"] = "save"
    reason: str = Field(default="", max_length=180)
    spec: Spec | None = None


# Check identifiers as well as labels: secrets can be supplied in a value even
# if the field name itself is innocuous. Never include rejected values in errors.
_SENSITIVE = re.compile(
    r"password|passwd|secret|api[-_ ]?key|token|authorization|credential|cookie|비밀번호|인증키|인증번호|접근키|암호|토큰",
    re.I,
)
_CREDENTIAL = re.compile(
    r"\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]{4,}|-----BEGIN .*PRIVATE KEY-----|"
    r"(?:authorization|passw(?:or)?d|api[_-]?key|token|secret)\s*[:=]\s*\S+|"
    r"^[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}$",
    re.I,
)


def _reject():
    _fail("criterion_invalid", "시험 범위와 가정값을 확인해 주세요. 파일과 인증 정보는 저장할 수 없습니다.")


def _guard(value):
    if isinstance(value, dict):
        for name, child in value.items():
            if name in {"__proto__", "constructor", "prototype"} or _SENSITIVE.search(name):
                _reject()
            _guard(child)
    elif isinstance(value, list):
        for child in value:
            _guard(child)
    elif isinstance(value, str) and (len(value) > 4096 or _CREDENTIAL.search(value)):
        _reject()


def _resolve(work, db, groups, api, version, cache):
    key = (api, version)
    if key not in cache:
        cache[key] = work.api_catalog.resolve(db, api, version, groups=groups)
    return cache[key]


def _visible(work, db, groups, spec, cache):
    try:
        for answer in spec["answers"]:
            _resolve(work, db, groups, answer["api"], answer["version"], cache)
        return True
    except WorkflowError:
        return False


def _latest(db, key):
    return db.execute(
        """SELECT c.* FROM work_criteria c
        JOIN (SELECT criterion_id, MAX(revision) AS rev FROM work_criteria
        WHERE workflow_id=? GROUP BY criterion_id) l
        ON c.criterion_id=l.criterion_id AND c.revision=l.rev
        WHERE c.workflow_id=? AND c.spec IS NOT NULL
        ORDER BY c.saved_at DESC,c.rowid DESC""",
        (key, key),
    )


def _check_binding(wire, link, n, kind, allowed):
    """Bind evidence to the saved port, not just to a matching literal value."""
    source = link.get("inputs", {}).get(wire.field)
    if not source or "table" in source:
        _reject()
    ref = source.get("result")
    shared = source.get("shared")
    via = "result" if ref else "shared" if shared else "input" if "input" in source else "constant"
    if ref:
        signature = [ref["job_id"], ref["connection_id"], ref["field"], ref["mode"], link.get("per", "")]
    elif shared:
        signature = [source["input"], shared["job_id"], via, shared["connection_id"], shared["name"]]
    else:
        signature = [source.get("input"), None, via]
    origin = (ref or shared or {}).get("job_id")
    substitute = bool(origin and (kind == "api" or origin not in allowed))
    if (
        _SENSITIVE.search(wire.field + " " + wire.label)
        or len(wire.values) != n
        or len(wire.sourceRows) != n
        or wire.type != via
        or wire.signature != signature
        or wire.substitute != substitute
        or wire.each != ((ref or {}).get("mode") == "each")
        or not ref
        and any(wire.sourceRows)
    ):
        _reject()


def _check_scope(spec, definition):
    jobs = {k: v for k, v in definition["nodes"].items() if v["type"] == "j"}
    start = spec.start
    if start not in jobs or start != spec.pick.key or spec.path[0].job != start:
        _reject()
    kind = spec.pick.kind
    allowed = set(jobs)
    if kind == "stage":
        if not spec.stageKey or jobs[start]["parent"] != spec.stageKey:
            _reject()
        allowed = {k for k, v in jobs.items() if v["parent"] == spec.stageKey}
    if kind in {"job", "api"}:
        allowed = {start}
    order = [row.job for row in spec.path]
    reached = set(order)
    references = {*spec.inputs, *spec.decisions, *(h.job for h in spec.human), *(h.job for h in spec.hints)}
    if (
        len(order) != len(reached)
        or not reached <= allowed
        or not references <= reached
        or not set(spec.require + spec.forbid) <= allowed
        or spec.next != order[-1]
        or spec.waiting not in ("", order[-1])
        or spec.outside
        and spec.outside not in jobs
    ):
        _reject()
    if (
        spec.path[-1].wait != bool(spec.waiting)
        or any(step.wait for step in spec.path[:-1])
        or spec.path[-1].to
        and spec.path[-1].to not in jobs
        or len({h.job for h in spec.human}) != len(spec.human)
        or spec.decisions != {h.job: h.decision for h in spec.human if h.decision}
        or {h.job for h in spec.human if not h.decision} != ({spec.waiting} if spec.waiting else set())
        or kind == "api"
        and spec.human
    ):
        _reject()
    if any(step.to != following for step, following in zip(spec.path, order[1:], strict=False)):
        _reject()
    for checkpoint in spec.human:
        node = jobs[checkpoint.job]
        reference = checkpoint.review
        if (reference.model_dump(exclude_unset=True) if reference else None) != node.get("review_source"):
            _reject()
        options = checkpoint.reviewOptions
        # Older 96 criteria have no options. A new assertion may copy only
        # the published or draft configuration, never a person's response.
        if options and options.model_dump() != {
            "guide": node.get("confirmation_notes", ""),
            "draft": bool(node.get("review_draft")),
            "hidden": bool(node.get("review_hidden")),
            "caption": node.get("review_caption", ""),
            "input": node.get("context_input"),
            "basis": [
                {"id": c["id"], "sources": item_basis(c)}
                for c in node.get("confirmation_items", [])
                if c.get("basis")
            ],
        }:
            _reject()
    links = {(job, c["id"]): c for job in reached for c in jobs[job].get("api_connections") or []}
    calls = [(item.job, call) for item in spec.path for call in item.calls]
    if (
        calls != [(a.job, a.id) for a in spec.answers]
        or len(calls) != len(set(calls))
        or not set(calls) <= links.keys()
        or (kind == "api" and calls != [(start, spec.pick.connectionId)])
    ):
        _reject()
    for job, inputs in spec.inputs.items():
        node = jobs[job]
        fields = {f["id"]: f for f in node.get("inputs") or []}
        for name, value in inputs.items():
            field = fields.get(name)
            if field is not None:
                if (
                    field.get("type") == "files"
                    or field.get("columns")
                    or _SENSITIVE.search(field.get("name", ""))
                ):
                    _reject()
            else:
                # Only explicitly supplied values can stand in for out-of-scope sources.
                matches = False
                for j, call in calls:
                    if j != job:
                        continue
                    for param, source in links[j, call].get("inputs", {}).items():
                        ref = source.get("result")
                        if source.get("shared") and source.get("input") == name:
                            matches = True
                        if not ref or (kind != "api" and ref["job_id"] in allowed):
                            continue
                        suffix = [ref["job_id"], ref["connection_id"]] if ref["mode"] == "each" else [param]
                        if name == _dump([j, call, *suffix]):
                            matches = True
                if not matches:
                    _reject()
            if field is not None and isinstance(value, list) and any(isinstance(v, Replacement) for v in value):
                _reject()
    sizes = {}
    for a in spec.answers:
        link = links[a.job, a.id]
        sizes[a.job, a.id] = len(a.batches96)
        keys = set(link.get("outputs", []))
        if (
            a.api != link["operation_id"]
            or a.version != link["version"]
            or any(
                len(pair) != 2 or pair[0] not in keys or _SENSITIVE.search(" ".join(pair)) for pair in a.labels
            )
            or len(a.labels) != len(keys)
            or {pair[0] for pair in a.labels} != keys
            or any(row.keys() != keys for batch in a.batches96 for row in batch.rows)
            or any(batch.failed for batch in a.batches96[:-1])
            or (a.state == "fail") != bool(a.batches96 and a.batches96[-1].failed)
            or any(batch.rows for batch in a.batches96 if batch.failed)
        ):
            _reject()
    expected = {(j, c, key) for j, c in calls for key in links[j, c].get("inputs", {})}
    if expected != {(w.job, w.id, w.field) for w in spec.data} or len(expected) != len(spec.data):
        _reject()
    for wire in spec.data:
        port = (wire.job, wire.id)
        _check_binding(wire, links[port], sizes[port], kind, allowed)


def _validate(spec):
    compact = spec.model_dump(by_alias=True, exclude_unset=True)
    _public(compact)
    _guard(compact)
    serialized = _dump(compact)
    if (
        not spec.name.strip()
        or len(serialized.encode()) > 245760
        or not (spec.groups.path or spec.groups.human or spec.groups.data or spec.require or spec.forbid)
        or spec.groups.data
        and not spec.data
        or spec.groups.human
        and not spec.human
        or set(spec.require).intersection(spec.forbid)
        or any(len(pair) != 2 for item in spec.human for pair in item.checks)
    ):
        _reject()
    return compact, serialized


def _check_capacity(db, key, criterion, serialized):
    # Only the latest, unarchived revisions count. A replacement occupies its
    # predecessor's slot. SQLite length(TEXT) and len(str) both count characters.
    count, size = db.execute(
        """SELECT count(*),coalesce(sum(length(spec)),0) FROM work_criteria
        WHERE workflow_id=? AND (criterion_id,revision) IN (SELECT criterion_id,max(revision)
        FROM work_criteria WHERE workflow_id=? AND criterion_id<>? GROUP BY criterion_id)
        AND spec IS NOT NULL""",
        (key, key, criterion),
    ).fetchone()
    if count >= _MAX_ACTIVE_CRITERIA or size + len(serialized) > _MAX_ACTIVE_CHARS:
        _fail("criteria_limit", "기준의 개수나 크기가 한도에 도달했습니다. 더 쓰지 않는 기준을 정리하세요.")


def _present(row):
    return {
        "spec": json.loads(row["spec"]),
        "basis": json.loads(row["basis"]),
        "revision": row["revision"],
        "saved_at": row["saved_at"],
        "reason": row["reason"],
    }


async def read(work, user, workflow_id):
    actor, _, groups = await work._work_actor(user)
    with work._db() as db:
        w = work._work_definition(db, actor, groups, workflow_id, manage=True)
        cases = []
        cache = {}
        for row in _latest(db, workflow_id):
            item = _present(row)
            if _visible(work, db, groups, item["spec"], cache):
                cases.append(item)
        inspection = workflow_id == work.starters.get("inspection")
        if inspection:
            try:
                for key in training.INSPECTION:
                    _resolve(work, db, groups, training.api_id(key), 1, cache)
            except WorkflowError:
                inspection = False
        return {"items": cases, "inspection": inspection, "workflow_revision": w["revision"]}


# Metadata may be corrected and requirements may be revised explicitly.
# A new recording always gets a new identity. The first verdict and the
# fixed path, values and human decisions never follow later draft edits.
_LABELS = {"name", "names", "promise"}
_POLICY = {"require", "forbid", "groups"}


def _update(old, new, reason, definition):
    def fixed(doc):
        return {k: v for k, v in doc.items() if k not in _LABELS | _POLICY}

    if _hash(fixed(old)) != _hash(fixed(new)):
        _reject()
    if any(new[k] != old[k] for k in _POLICY):
        if not reason:
            _fail("criterion_reason", "기대를 바꾸는 이유를 남겨 주세요.")
        prior = set(old["require"] + old["forbid"])
        for key in set(new["require"] + new["forbid"]) - prior:
            node = definition.get("nodes", {}).get(key, {})
            pick = old["pick"]
            if (
                node.get("type") != "j"
                or (pick["kind"] in ("api", "job") and key != old["start"])
                or pick["kind"] == "stage"
                and node["parent"] != old.get("stageKey")
            ):
                _reject()


async def change(work, user, request: Change):
    actor, _, groups = await work._work_actor(user)
    key = request.workflow_id
    criterion = request.criterion_id
    reason = request.reason.strip()
    _guard(reason)
    if not _id(key):
        _reject()
    spec = request.spec
    if request.action == "archive":
        if spec or not request.expected_revision:
            _reject()
        new = serialized = None
    else:
        if not spec or spec.id != criterion:
            _reject()
        new, serialized = _validate(spec)
    with work._db(write=True) as db:
        w = work._work_definition(db, actor, groups, key, manage=True)
        prior = db.execute(
            """SELECT * FROM work_criteria WHERE workflow_id=? AND criterion_id=?
                  ORDER BY revision DESC LIMIT 1""",
            (key, criterion),
        ).fetchone()
        cache = {}
        if prior and (not prior["spec"] or not _visible(work, db, groups, json.loads(prior["spec"]), cache)):
            _fail("criterion_not_found", "사용할 수 있는 기준이 없습니다.")
        rev = prior["revision"] if prior else 0
        version = request.published_version
        if (version is None and w["revision"] != request.workflow_revision) or (
            version is not None and w["published_version"] != version
        ):
            _fail("revision_conflict", "절차가 변경됐습니다. 최신 절차에서 확인하세요.")
        if rev != request.expected_revision:
            # Idempotent retry after the connection was lost just after commit.
            if (
                prior
                and new
                and rev == request.expected_revision + 1
                and prior["actor_id"] == _value(actor, "id")
                and _hash(json.loads(prior["spec"])) == _hash(new)
            ):
                return _present(prior)
            _fail("revision_conflict", "기준이 변경됐습니다. 다시 열어 최신 기준을 확인하세요.")
        definition = (
            json.loads(w["draft"])
            if version is None
            else json.loads(
                db.execute(
                    "SELECT definition FROM work_versions WHERE workflow_id=? AND version=?", (key, version)
                ).fetchone()[0]
            )
        )
        now = _now()
        if prior:
            basis = json.loads(prior["basis"])
            if new:
                _update(json.loads(prior["spec"]), new, reason, definition)
        else:
            _check_scope(spec, definition)
            for a in spec.answers:
                api = _resolve(work, db, groups, a.api, a.version, cache)
                if any(f.get("in") == "file" for f in api.get("inputs", [])):
                    _reject()
            basis = {
                "created_at": now,
                "workflow_revision": w["revision"],
                "published_version": version,
                "hash": _hash(definition),
            }
        if serialized is not None and (not prior or len(serialized) > len(prior["spec"])):
            _check_capacity(db, key, criterion, serialized)
        db.execute(
            """INSERT INTO work_criteria
            (workflow_id,criterion_id,revision,actor_id,saved_at,basis,reason,spec) VALUES(?,?,?,?,?,?,?,?)""",
            (
                key,
                criterion,
                rev + 1,
                _value(actor, "id"),
                now,
                _dump(basis),
                reason,
                serialized,
            ),
        )
        return {"revision": rev + 1, "basis": basis, "saved_at": now, "reason": reason, "spec": new}
