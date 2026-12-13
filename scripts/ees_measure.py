"""Time a development task and summarize only reported usage and rework."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from statistics import median
import sys

DIRECTORY = Path(__file__).resolve().parents[1] / "dist" / "sessions"


def usage_counts(usage):
    if isinstance(usage, dict):
        usage = usage.get("usage", usage)
    if not isinstance(usage, dict):
        raise ValueError("Expected a single usage object")
    counts = [usage.get(k) for k in ("input_tokens", "output_tokens")]
    if not all(type(n) is int and n >= 0 for n in counts):
        raise ValueError("Both input_tokens and output_tokens must be nonnegative integers")
    return counts


def summary(rows):
    seconds = [row["seconds"] for row in rows]
    tokens = [sum(row["tokens"]) for row in rows if row["tokens"] is not None]
    known = [row["rework"] for row in rows if row["rework"] is not None]
    return {"finished": len(rows), "median_seconds": median(seconds) if seconds else None,
            "usage_samples": len(tokens), "median_tokens": median(tokens) if tokens else None,
            "rework_samples": len(known), "reworked": known.count("yes"),
            "rework_percent": round(100 * known.count("yes") / len(known), 1) if known else None}


def measure(args):
    key = args.key
    if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,62}", key) and not (args.action == "report" and not key):
        raise ValueError("Use a short lowercase task ID, e.g. api-174")
    if DIRECTORY.resolve() != DIRECTORY:
        raise ValueError("Redirected session directory")
    if args.action == "report":
        entries = sorted(DIRECTORY.glob(f"task-{key}*.start"))
        rows = []
        for start in entries:
            result = start.with_suffix(".json")
            if result.is_symlink():
                raise ValueError("Redirected session record")
            if result.is_file():
                rows.append(json.loads(result.read_text(encoding="utf-8")))
        return {**summary(rows), "pending": len(entries) - len(rows)}

    start = DIRECTORY / f"task-{key}.start"
    now = datetime.now(timezone.utc)
    if args.action == "start":
        DIRECTORY.mkdir(parents=True, exist_ok=True)
        with start.open("x", encoding="utf-8") as stream:
            stream.write(now.isoformat())
        return {"task": key, "started": now.isoformat()}

    if start.is_symlink():
        raise ValueError("Redirected session record")
    started = datetime.fromisoformat(start.read_text(encoding="utf-8"))
    if started.tzinfo is None or now < started:
        raise ValueError("Invalid start time")
    tokens = args.tokens
    if args.usage_stdin:
        tokens = usage_counts(json.load(sys.stdin))
    if tokens and min(tokens) < 0:
        raise ValueError("Negative token count")
    row = {"task": key, "started": started.isoformat(), "finished": now.isoformat(),
           "seconds": round((now - started).total_seconds(), 2),
           "tokens": tokens, "rework": args.rework}
    with start.with_suffix(".json").open("x", encoding="utf-8") as stream:
        json.dump(row, stream, indent=2)
        stream.write("\n")
    return row


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    sub.add_parser("start").add_argument("key")
    finish = sub.add_parser("finish")
    finish.add_argument("key")
    finish.add_argument("--rework", choices=("yes", "no"), help="Did an error require correction?")
    source = finish.add_mutually_exclusive_group()
    source.add_argument("--tokens", type=int, nargs=2, metavar=("INPUT", "OUTPUT"))
    source.add_argument("--usage-stdin", action="store_true", help="One JSON object with session totals")
    sub.add_parser("report").add_argument("key", nargs="?", default="", help="Task prefix")
    try:
        print(json.dumps(measure(parser.parse_args(argv)), ensure_ascii=False))
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
