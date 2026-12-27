# Community Helper

[Product requirements](PRD.md) · [Bengaluru storyboard](bengaluru/STORY.md) · [Event sources](bengaluru/sources.json) · [Social discovery and Reel export](SOCIAL.md) · [Community Helper plugin](community-helper-plugin/README.md)

## Local editor

Run `python studio.py` with Python 3.11+ and visit http://127.0.0.1:8765/ in Chrome or Edge. Replace the sample announcement. Add a local folder of approved files or scan an individual public HTTPS recap page. The editor considers the first 30 candidates per batch. Click a thumbnail to remove it and click again to append it to the sequence. Confirm rights and download the feed or story PNG or silent browser video. Browser recording formats vary. Refreshing clears the session.

## Campaign workflow

1. Copy the bengaluru project for a new campaign. Replace the rows in sources.json with a date, event label and public page URL per row. Run `python collect.py bengaluru/sources.json` to generate the candidate inventory. Check start times and source pages. The list is curated and cannot enumerate private events. Inventory results can contain avatars or platform icons. They confer no permission to publish.
2. Edit campaign.js to change the headline, footer, milestone labels and six five-second beats. The current story.js uses four milestones and a paper boat motif for One Last Ship. Replace that motif for other concepts. Keep the bundled Explainer Studio engine and fonts alongside index.html. The animated Reel uses event facts. Use the separate local editor for approved photography or footage.
3. Run the following from the repository root in PowerShell with Python and FFmpeg available. The plugin is a ZIP archive. Review its contents before running a different version.

```powershell
python -m zipfile -e explainer-studio-v2.2.0.plugin .deps/explainer
Copy-Item -Recurse -Path .deps/explainer/skills/explainer-studio/assets/fonts -Destination bengaluru/fonts -Force
python -m pip install --target .deps playwright Pillow imageio-ffmpeg
$env:PYTHONPATH=(Resolve-Path .deps).Path
$env:PLAYWRIGHT_BROWSERS_PATH="$env:PYTHONPATH\browsers"
python -m playwright install chromium --only-shell
$renderer='.deps/explainer/skills/explainer-studio/scripts/render.py'
python $renderer bengaluru --platform ig-reel --preview 2,7,12,17,22,27
python $renderer bengaluru --platform ig-reel --fps 30 --workers 2
python check.py
```

Review all preview stills, the timeline audit and the final MP4 before posting. The test checks the local editor's selection, rights gate and generated downloads using a preview as fixture.

