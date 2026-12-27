# Social recap workflow

Run `python studio.py` on Python 3.11+ and visit http://127.0.0.1:8765/. Use `--port 8770` to choose another loopback port.

1. Set the event details and choose Story for a vertical Reel.
2. Enter a community and city under Find social recaps. The search box is separate from the new event name so it can match older editions. Optional public post links go one per line.
3. Select Find photos & clips. The server queries Bing RSS by default. Set BRAVE_SEARCH_API_KEY on the server for Brave Search instead. Web searches send the community and city to that provider. Uncheck web search to use only supplied and saved links. Fetching the posts still requires network access.
4. Review the source links. The labels distinguish matching live results, manual links and the saved Bengaluru index. The collector only sees public HTML. LinkedIn galleries and direct video sources are supported. Instagram and X depend on public social preview tags and can return no results. There is no login, account automation or guarantee of exhaustive coverage. Posts may include announcements, unrelated pictures and older footage.
5. Use Suggest a 30s sequence or click thumbnails in order. The picker favors video, resolution, aspect ratio and variety across posts. It has no semantic understanding or rights verification. Ten items make 30 seconds. Remove unsuitable shots and confirm permission before exporting. Browser exports are silent. Source media are cleared on reload.

## Rebuilding the edited pilot

The scored MP4 uses a separate curated edit with the generated instrumental. Keep a copy of the original review file. Use Windows, Arial, Consolas and FFmpeg 9 with drawtext. From the project root in PowerShell after installing Pillow into .deps, run

```powershell
$env:PYTHONPATH=(Resolve-Path .deps).Path
python social.py --saved-only --output media/rebuild
python reel.py bengaluru media/rebuild
```

Review media/rebuild/contact.jpg against the cut before rendering. Posts and attachment order can change. The cut uses post and attachment indices, starting from zero. Each entry in bengaluru/cut.json gives seconds, file key, source video offset, headline and accent line. The project soundtrack is optional. A missing .deps/beat.wav produces a silent review cut. The renderer strips all source audio. Output credits list source, hash and start time. Check permission before publication.

For new events, run `python social.py --community "Name" --city "City" --output media/new`. Use a fresh output directory. Supply optional URLs with `--posts links.txt`. Review the manifest before creating a custom cut. The app can instead suggest a sequence without any local campaign files.

## Verification

With the browser setup from README.md, run `python check.py --social --draft` to exercise the real public sources, automatic selection, rights gate, PNG and video exports. This integration test depends on the public posts remaining available.
