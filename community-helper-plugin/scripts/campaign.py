import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

FORMATS = {
    "feed": [1080, 1080],
    "story": [1080, 1920],
    "reel": [1080, 1920]
}

IMAGE = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO = {".mp4", ".mov", ".webm"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def inventory(folder):
    root = Path(folder).resolve(strict=True)
    require(root.is_dir(), "Expected media directory")

    assets, skipped, seen = [], [], set()

    for p in sorted(root.rglob("*")):
        if p.is_symlink() or not p.is_file():
            continue

        ext = p.suffix.lower()

        if ext not in IMAGE | VIDEO:
            continue

        try:
            h = digest(p)

            if h in seen:
                skipped.append({
                    "path": str(p.relative_to(root)),
                    "reason": "duplicate bytes"
                })
                continue

            seen.add(h)

            assets.append({
                "id": h,
                "path": str(p.relative_to(root)),
                "sha256": h,
                "kind": "image" if ext in IMAGE else "video",
                "bytes": p.stat().st_size,
                "permission": "unknown"
            })

        except OSError as e:
            skipped.append({
                "path": str(p),
                "reason": str(e)
            })

    return {"assets": assets, "skipped": skipped}


def fingerprint(c):
    data = {k: v for k, v in c.items() if k != "approval"}
    raw = json.dumps(data, sort_keys=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def validate(c):
    for key in ("id", "name"):
        require(c["community"][key].strip(), "Missing community " + key)

    for key in ("title", "starts_at", "timezone", "venue", "cta"):
        require(c["event"][key].strip(), "Missing event " + key)

    dt = datetime.fromisoformat(c["event"]["starts_at"])
    tz = ZoneInfo(c["event"]["timezone"])

    require(dt.tzinfo is not None, "Missing timezone offset")
    require(
        dt.utcoffset() == dt.astimezone(tz).utcoffset(),
        "Timezone mismatch"
    )

    formats = c["formats"]
    require(
        bool(formats) and len(formats) == len(set(formats))
        and all(f in FORMATS for f in formats),
        "Invalid formats"
    )

    sources = {}

    for s in c["sources"]:
        require(s["id"] not in sources, "Duplicate source")
        require(
            s["kind"] in ("announcement", "recap", "local", "original"),
            "Invalid source kind"
        )
        require(
            s["access"] in ("available", "unavailable", "unknown"),
            "Invalid access"
        )
        require(
            s["reuse"] in ("approved", "unknown", "denied"),
            "Invalid reuse"
        )
        sources[s["id"]] = s

    ids, hashes = set(), set()

    for a in c["assets"]:
        h = a["sha256"]

        require(
            len(h) == 64 and all(x in "0123456789abcdef" for x in h),
            "Invalid SHA-256"
        )
        require(
            a["id"] not in ids and h not in hashes,
            "Duplicate asset"
        )
        require(a["kind"] in ("image", "video"), "Invalid media kind")
        require(a["path"].strip(), "Missing asset path")
        require(a["permission"] == "approved", "Unapproved asset")
        require(a["source_id"] in sources, "Unknown source")

        source = sources[a["source_id"]]

        require(
            source["reuse"] == "approved"
            and source["access"] == "available",
            "Source not approved or available"
        )

        ids.add(a["id"])
        hashes.add(h)

    poster = c.get("poster_asset_id")

    if poster is not None:
        require(poster in ids, "Invalid poster asset")

    if ids and any(f in formats for f in ("feed", "story")):
        require(poster in ids, "Select poster asset")


def approve(c):
    validate(c)
    c["approval"] = fingerprint(c)
    return c


def plan(c):
    validate(c)

    require(
        c.get("approval") == fingerprint(c),
        "Approval missing or stale"
    )

    scenes = [
        {
            "start_s": i * 3,
            "duration_s": 3,
            "asset_id": a["id"],
            "path": a["path"],
            "sha256": a["sha256"],
            "kind": a["kind"]
        }
        for i, a in enumerate(c["assets"])
    ]

    if not scenes:
        scenes = [{
            "start_s": 0,
            "duration_s": 3,
            "kind": "original_graphic",
            "asset_id": None
        }]

    return {
        "status": "plan_only",
        "community": c["community"],
        "event_overlay": c["event"],
        "sources": c["sources"],
        "outputs": [
            {
                "format": f,
                "dimensions": FORMATS[f],
                "poster_asset_id": c.get("poster_asset_id")
            }
            for f in c["formats"]
        ],
        "scenes": scenes,
        "duration_s": sum(s["duration_s"] for s in scenes),
        "approval": c["approval"],
        "review": [
            "Verify media hashes and reuse rights",
            "Check event facts and attribution",
            "Inspect crop, readability and playback"
        ]
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "command", choices=["inventory", "approve", "plan"]
    )
    parser.add_argument("input", type=Path)
    parser.add_argument("-o", "--output", type=Path, required=True)
    parser.add_argument("--confirm", action="store_true")
    args = parser.parse_args()

    try:
        if args.command == "inventory":
            result = inventory(args.input)
        else:
            data = json.loads(args.input.read_text(encoding="utf-8"))

            if args.command == "approve":
                require(args.confirm, "Explicit confirmation required")
                result = approve(data)
            else:
                result = plan(data)

        args.output.write_text(
            json.dumps(result, indent=2),
            encoding="utf-8"
        )

        print("Created:", args.output)

    except (ValueError, KeyError, TypeError, OSError) as e:
        parser.exit(2, f"Error: {e}")


if __name__ == "__main__":
    main()
