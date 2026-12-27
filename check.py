"""Local integration test using the project Playwright browser."""
from pathlib import Path
import sys, threading, subprocess, tempfile, json
from playwright.sync_api import sync_playwright
from studio import Gallery, Studio, server

gallery = Gallery("https://example.org/a/")
gallery.feed("<img src=x><img src=x><video src=/v.mp4>")
assert list(gallery.links) == ["https://example.org/a/x","https://example.org/v.mp4"]
with server.ThreadingHTTPServer(("127.0.0.1",0), Studio) as http, sync_playwright() as pw, tempfile.TemporaryDirectory() as d:

    threading.Thread(target=http.serve_forever,daemon=True).start()
    browser=pw.chromium.launch()
    page=browser.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror",lambda error:print(error))
    page.goto(f"http://127.0.0.1:{http.server_port}/")
    if "--social" in sys.argv:
        page.click("#find")
        page.locator("#progress").filter(has_text="new files").wait_for(timeout=180000)
        print(page.inner_text("#progress"))
        print(page.inner_text("#results"))
        assert page.locator("#tray img").count()>0
        assert page.locator("#tray video").count()>0
        assert page.locator("#tray [aria-pressed=true]").count()==0
        if "--draft" in sys.argv:
            page.select_option("#size","1920")
            page.click("#draft")
            assert page.locator("#tray button[aria-pressed=true]").count()==10
            assert page.locator("#tray button[aria-pressed=true] video").count()
            page.set_default_timeout(90000)
        else:
            page.locator("#tray video").first.click()
    else:
        page.locator("#files").set_input_files("bengaluru/_preview/instagram-story-t002.00.png")
    page.wait_for_selector("#tray button")
    page.click("#save")
    assert "permission" in page.inner_text("#notice")
    page.check("#rights")
    page.select_option("#size","1920")
    for button in ("save","movie"):
        with page.expect_download() as download:
            page.click("#"+button)
        output=Path(d)/download.value.suggested_filename
        download.value.save_as(output)
        stream=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-of","json",str(output)]))["streams"][0]
        print(button,stream["codec_name"],stream["width"],stream["height"])
        assert (stream["width"],stream["height"])==(1080,1920)
    page.locator("#tray button[aria-pressed=true]").first.click()
    assert not page.is_checked("#rights")
    browser.close()
    http.shutdown()

