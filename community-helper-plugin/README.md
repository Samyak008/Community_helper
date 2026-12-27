# Community Helper Plugin v0.1.0

A reusable, skills-first prototype for community marketing.

## Implemented

- Codex and Claude-style manifests
- Community, event, media and campaign schemas
- Local media inventory
- SHA-256 deduplication
- Explicit campaign approval
- Deterministic storyboard generation
- Automated tests

## Quick start

Requires Python 3.11 or newer.

On Windows, install timezone data:

    py -m pip install tzdata

Run tests:

    py -m unittest discover -s tests -v

Generate a sample campaign:

    py scripts/campaign.py approve examples/campaign.json --confirm -o approved.json
    py scripts/campaign.py plan approved.json -o storyboard.json

## Pending

- Luma event discovery
- Public recap media collection
- Media quality assessment
- Explainer Studio rendering adapter
- End-to-end host installation testing
- Actual poster and video rendering

No automatic publication, paid APIs or database.
The sample event is fictional.
