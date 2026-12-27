# Community Helper | Product requirements

Draft 2 · Bengaluru pilot · Proposed product decisions

## First campaign

Create a playable vertical MP4 for [One Last Ship, Codex Community Meetup Bengaluru](https://luma.com/123texdc) on 27 December 2026. Use the repository's Explainer Studio skill. Credit the community organizers and direct viewers to the community calendar for future events because registration has closed.

Collect publicly discoverable earlier Bengaluru Codex events and record the source URL, date when verified, media availability and reuse status for each. Start with the [first meetup](https://luma.com/7ykbld4i) and [Codex hackathon](https://luma.com/x495vdw1). Distinguish announcements from recaps. Document missing or inaccessible sources. Never claim complete coverage without a verified calendar export. Use cleared media and original graphics for gaps. Check playback, mobile readability, factual accuracy and attribution before sharing.

Keep event data, source collection, media selection and rendering separate. A second community should be able to replace the campaign configuration without changing the renderer. Future onboarding should let organizers upload their own folders, associate them with events and manage reuse permissions. No organizer folder is available for this pilot.

## Problem and outcome

A community organizer announces a meetup and has a folder of photos, clips and scattered links from earlier editions. Finding usable material and preparing different social sizes takes time. Community Helper should let one organizer produce a ready-to-review campaign in under five minutes once the source media is available.

A successful session ends with a downloaded, legible poster or short highlight reel that accurately identifies the event. The organizer retains editorial control and publishes manually.

## Pilot workflow

1. Enter the community, event name, date and time including local time zone, venue or online location, and call to action. Treat these fields as the source of truth for the new announcement.
2. Paste a previous event page URL or select local photos and clips. Repeat to combine sources. Show import progress, usable thumbnails and a count of skipped items. Keep existing work when a source fails.
3. Review the material, check provenance and exclude logos, irrelevant media or people without appropriate permissions. Confirm reuse rights before exporting. Public visibility alone does not establish permission.
4. Select a format, adjust the artwork and inspect the crop and text. Use a selected still or a video frame for a poster. For a reel, sequence chosen assets and keep event details visible throughout.
5. Download the result, review it and publish through the community account. Identify past footage as such in the accompanying post.

## Release requirements and acceptance tests

| Priority | Capability | Test for release |
| --- | --- | --- |
| P0 | Announcement editor | Editing any field updates the preview. Blank essential fields block export. Long titles wrap or shrink within bounds. |
| P0 | Media collection | A public HTTPS HTML fixture with repeated images, relative links and an MP4 produces unique media links. Restricted pages fail visibly. Local upload works independently. |
| P0 | Curation | An organizer can inspect source names, include or exclude assets and determine which asset appears on the poster. Excluded media never appear in the export. |
| P0 | Poster | Save a 1080 × 1080 feed PNG and a 1080 × 1920 story PNG with the same event details. Media fills the background without stretching. |
| P0 | Reel | On a supported desktop browser, export a silent, playable montage with three seconds per selected asset. Show a clear fallback when recording is unavailable. |
| P0 | Control | Require rights confirmation for imported media. Changing the media set clears confirmation. No automatic publication, account credentials or persistent media library. |
| P1 | Assisted selection | Rank near duplicates and poor crops, suggest highlights and let the organizer override all suggestions. |
| P1 | Distribution | Evaluate MP4 compatibility across target platforms, caption generation, saved brand presets and authorized gallery integrations. |

## Scope and safeguards

Start with deterministic templates and browser rendering. Preserve the actual people and setting in past footage. Do not fabricate attendance, speakers or endorsements. No generative model or paid service is required. The initial scraper reads one submitted static page at a time, including direct image and video references. No recursive crawling, login bypass, streaming extraction or JavaScript execution. Respect source permissions and site terms. Use local uploads for private galleries.

Use a loopback-only service. Validate public HTTPS destinations again on redirects, bound transfer sizes and limit parallel downloads. Keep media in session memory. Reloading clears the draft. The user is responsible for approved consent and removal requests. A hosted multi-user release would need authentication, retention controls and a separate security review.

## Validation and open decisions

Run five timed sessions with volunteer organizers using approved media. Target four completed exports without help, a median under five minutes and zero incorrect event details or excluded assets in outputs. Record results manually with consent. Check desktop and narrow layouts, offline uploads, corrupt files, expired URLs and unsupported codecs.

Before expanding, confirm which communities and platforms matter most and whether organizers want automatic announcement extraction or prefer manual entry. Defer scheduling, social sign-in and direct publishing until pilot feedback.

## Source decision | Luma

Separate finding past events from obtaining recap footage. A new Luma URL alone does not guarantee either. For the pilot, let organizers select an approved local folder of event photos and clips or scan a specific public recap page. If there are no matches, show that explicitly and offer uploads. Do not silently substitute another community's assets.

For a later authorized integration, use the [calendar events endpoint](https://docs.luma.com/reference/get_v1-calendars-events-list) with before and pagination, then filter for ended events. [Luma Plus and a calendar key](https://help.luma.com/p/luma-api) are required. Keep the key server-side. Request no guest data. Show past event names and dates for selection, then associate an organizer-approved album with each event. Test on a consenting calendar before promising coverage. Without calendar access, support named folders and individual recap links independently.
