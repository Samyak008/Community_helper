---
name: community-helper
description: Plan community event announcements, promotional reels, recaps and retrospectives using verified event details and approved historical media.
---

# Community Helper

## Workflow

1. Establish community name, event title, date, timezone,
   venue, call to action and requested deliverables.
2. Discover previous events using authorized tools.
   Separate announcements from verified recaps.
3. Record source URLs, access status and reuse permissions.
   Never assume public media is approved for reuse.
4. Inventory local media using scripts/campaign.py.
5. Curate relevant assets, removing duplicates.
6. Create a campaign JSON using the provided schema.
7. Obtain explicit organizer approval of selected media.
8. Generate a deterministic storyboard.
9. If Explainer Studio is available, inspect its documentation
   before translating the storyboard into its native format.
10. Validate actual rendered outputs before delivery.

## Rules

- Never invent event facts, attendance or endorsements.
- Never bypass restricted galleries or authentication.
- Never reuse unapproved historical media.
- Use original graphics when approved media is unavailable.
- Keep campaign data separate from rendering.
- Never publish automatically.
- Never describe a storyboard as a completed video.
- Report unavailable sources and incomplete coverage.

## Commands

python scripts/campaign.py inventory MEDIA_FOLDER -o inventory.json
python scripts/campaign.py approve campaign.json --confirm -o approved.json
python scripts/campaign.py plan approved.json -o storyboard.json

Resolve script paths relative to the installed plugin root.

Rendering integration is not implemented in this version.
