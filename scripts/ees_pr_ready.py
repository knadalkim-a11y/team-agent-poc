"""Read-only PR and review snapshot. Check manual CI runs separately."""

import argparse
import json
import re
import subprocess
import sys

if __package__:
    from . import ees_changes
else:
    import ees_changes


REPO = "knadalkim-a11y/team-agent-poc"
BOT = "chatgpt-codex-connector[bot]"
SUMMARY = "<!-- codex-pull-request-review-summary -->"
QUERY = """
query($number: Int!) {
  repository(owner: "knadalkim-a11y", name: "team-agent-poc") {
    pullRequest(number: $number) {
      number headRefOid baseRefName baseRefOid state isDraft mergeable mergeStateStatus reviewDecision
      reviewThreads(first: 100) { totalCount nodes { isResolved } }
      latestOpinionatedReviews(first: 100) { totalCount nodes { state } }
    }
  }
}
"""


def review_problem(comments, sha):
    """Use only the official bot's structured code review, never replies or prose."""
    summaries = []
    for comment in comments:
        author = comment.get("user") or {}
        if author.get("id") == 199175422 and author.get("login") == BOT:
            body = comment.get("body") or ""
            if body.startswith(SUMMARY):
                summaries.append(body)
    if len(summaries) != 1:
        return "Codex 공식 리뷰 요약이 없거나 여러 개입니다."
    match = re.search(r"^<!-- codex-review-state:v1 (.+) -->\r?$", summaries[0], re.MULTILINE)
    try:
        review = json.loads(match[1])["code_review"] if match else None
    except (KeyError, ValueError, TypeError):
        review = None
    if not isinstance(review, dict):
        return "Codex 리뷰 요약 형식을 확인할 수 없습니다."
    if review.get("status") != "completed":
        return "Codex 코드 리뷰가 완료되지 않았습니다."
    if review.get("commit_sha") != sha:
        return "Codex가 리뷰한 커밋이 현재 PR HEAD와 다릅니다."
    if review.get("has_unresolved_findings") is not False:
        return "Codex 미해결 지적이 있거나 처리 여부를 확인할 수 없습니다."
    return ""


def _nodes(connection):
    nodes = connection["nodes"]
    if not isinstance(nodes, list) or len(nodes) != connection["totalCount"]:
        raise ValueError("incomplete review data")
    return nodes


def blockers(pr, comments, final_sha):
    """Evaluate a GitHub snapshot without using gh or the network."""
    reasons = []
    sha = pr["headRefOid"]
    if not re.fullmatch("[0-9a-f]{40}", sha) or sha != final_sha:
        reasons.append("확인 중 PR HEAD가 바뀌었거나 유효하지 않습니다. 다시 확인하세요.")
    if pr["state"] != "OPEN" or pr["isDraft"] is not False:
        reasons.append("열린 상태의 검토 가능한 PR이 아닙니다.")
    if pr["mergeable"] != "MERGEABLE" or pr["mergeStateStatus"] != "CLEAN":
        reasons.append("GitHub 병합 상태가 CLEAN이 아니거나 아직 계산 중입니다.")
    if pr["reviewDecision"] not in (None, "APPROVED") or any(
        r["state"] not in ("APPROVED", "COMMENTED", "DISMISSED")
        for r in _nodes(pr["latestOpinionatedReviews"])
    ):
        reasons.append("변경 요청 또는 필수 리뷰를 확인하세요.")
    if any(t["isResolved"] is not True for t in _nodes(pr["reviewThreads"])):
        reasons.append("미해결 리뷰 대화가 있습니다.")
    problem = review_problem(comments, sha)
    if problem:
        reasons.append(problem)

    return reasons


def _api(*args):
    result = subprocess.run(["gh", "api", "--hostname", "github.com", *args],
                            capture_output=True, check=True, timeout=30)
    return json.loads(result.stdout.decode("utf-8"))


def check(number, checks=None):
    endpoint = f"repos/{REPO}"
    first = _api("graphql", "-f", f"query={QUERY}", "-F", f"number={number}")
    if first.get("errors"):
        raise ValueError("partial GraphQL response")
    pr = first["data"]["repository"]["pullRequest"]
    sha = pr["headRefOid"]
    if pr["number"] != number or not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("invalid PR or HEAD")
    comments = _api(f"{endpoint}/issues/{number}/comments?per_page=100")
    if not isinstance(comments, list) or len(comments) >= 100:
        raise ValueError("cannot establish complete comment history")
    local = []
    if checks is not None:
        base = pr["baseRefOid"]
        if (pr["baseRefName"] != "main" or not re.fullmatch("[0-9a-f]{40}", base)
                or not ees_changes.verified_report(checks, sha, base)):
            local.append("현재 main과 PR 커밋에 일치하는 깨끗한 작업 트리의 전체 변경 검사 결과가 필요합니다.")
    last = _api(f"{endpoint}/pulls/{number}")
    if checks is not None and (last["base"]["ref"] != "main" or last["base"]["sha"] != base):
        local.append("확인 중 병합 기준이 변경되었습니다.")
    if last["state"] != "open" or last["draft"] is not False:
        pr = dict(pr, state="CLOSED")
    return sha, blockers(pr, comments, last["head"]["sha"]) + local


def main(argv=None):
    parser = argparse.ArgumentParser(description="EES PR 상태와 리뷰를 조회합니다. 수동 CI 결과는 별도로 확인하세요.")
    parser.add_argument("pr", type=int)
    parser.add_argument("--checks", metavar="DIR", help="같은 커밋에서 완료한 dist/change-... 결과도 대조")
    args = parser.parse_args(argv)
    if args.pr < 1:
        parser.error("PR 번호는 양수여야 합니다.")
    try:
        sha, reasons = check(args.pr, args.checks)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        # Never echo raw API bodies, review text, or gh diagnostics.
        print("CHECK_FAILED · 로컬 결과, gh 로그인, GitHub 조회 권한 및 응답 누락·목록 한도를 확인하세요.", file=sys.stderr)
        return 2
    print(f"{'HOLD' if reasons else 'READY'} · PR #{args.pr} · HEAD {sha}")
    if not reasons:
        if args.checks is not None:
            print("동일 커밋의 변경별 로컬 검사 통과")
        print("수동 CI 실행 결과는 별도로 확인하세요.")
    for reason in reasons:
        print(f"- {reason}")
    return int(bool(reasons))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    raise SystemExit(main())
