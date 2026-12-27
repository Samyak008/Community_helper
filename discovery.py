"""Discover indexed public recaps and extract gallery attachments without logins."""
import concurrent.futures as futures
import json, os, re, ssl
import urllib.parse as url
import urllib.request as http
import xml.etree.ElementTree as ET
from pathlib import Path
from studio import Gallery, fetch

ROOT=Path(__file__).parent
PATTERNS={
    "linkedin.com":r"/posts/[\w%-]+",
    "instagram.com":r"/(?:p|reel)/[\w-]+",
    "x.com":r"/\w+/status/\d+",
}

def canonical(link):
    u=url.urlsplit(link)
    host=(u.hostname or "").removeprefix("www.")
    path=u.path.rstrip("/")
    if u.scheme=="https" and host in PATTERNS and re.fullmatch(PATTERNS[host],path):
        return "https://"+("" if host=="x.com" else "www.")+host+path

class Post(Gallery):
    def handle_starttag(self,t,attrs):
        a=dict(attrs)
        if t=="img":
            link=a.get("data-delayed-url") or a.get("src") or ""
            if ("/feedshare-" in link or "/feedshare/" in link) and link.startswith("https://"):
                self.links[link]=None
        if t=="video":
            try:
                variants=json.loads(a.get("data-sources") or "[]")
            except ValueError:
                variants=[]
            for entry in variants:
                if isinstance(entry,dict) and "mp4" in str(entry.get("type")) and str(entry.get("src")).startswith("https://"):
                    self.links[entry["src"]]=None
                    break
        if t=="meta" and a.get("property") in ("og:image","og:video","og:video:url"):
            link=a.get("content") or ""
            if link.startswith("https://") and any(x in link for x in ("pbs.twimg.com/media/","cdninstagram.com/","video.twimg.com/")):
                self.links[link]=None

def attachments(link):
    post=canonical(link)
    if not post:
        raise ValueError("Expected a public social post")
    return list(fetch(post,True,metadata=True,parser=Post).links)

class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

def search(query):
    key=os.getenv("BRAVE_SEARCH_API_KEY")
    provider="https://api.search.brave.com/res/v1/web/search?" if key else "https://www.bing.com/search?format=rss&"
    req=http.Request(provider+url.urlencode({"q":query,"count":15}))
    if key:
        req.add_header("X-Subscription-Token",key)
    context=ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_default_certs()
    client=http.build_opener(NoRedirect(),http.HTTPSHandler(context=context))
    with client.open(req,timeout=12) as response:
        data=response.read(2_000_000)
    if key:
        return [(r["url"],r.get("title","")+" "+r.get("description","")) for r in json.loads(data).get("web",{}).get("results",[])]
    return [(item.findtext("link",""),item.findtext("title","")+" "+item.findtext("description","")) for item in ET.fromstring(data).findall(".//item")]

def discover(community,city,extra="",live=True):
    community,city=community.strip(),city.strip()
    if not community or not city or max(len(city),len(community))>80:
        raise ValueError("Enter a community and city.")
    cities=["bengaluru","bangalore"] if city.casefold() in ("bangalore","bengaluru") else [city.casefold()]
    pilot=community.casefold() in ("codex","codex community","codex community bengaluru") and "bengaluru" in cities
    terms=community.split()[0].casefold()
    found={}
    errors=[]
    for link in extra.splitlines():
        if link.strip():
            post=canonical(link.strip())
            if not post: raise ValueError("Use direct LinkedIn, Instagram or X post links.")
            found[post]="manual"
    if len(found)>12: raise ValueError("Up to 12 post links per search.")
    if live:
        queries=[f'site:{site} "{community}" "{city}" {word}' for site,word in [
            ("linkedin.com/posts","meetup attended"),("linkedin.com/posts","community recap"),
            ("instagram.com/p","meetup"),("x.com","meetup")]]
        with futures.ThreadPoolExecutor(3) as pool:
            for job in [pool.submit(search,q) for q in queries]:
                try:
                    for link,summary in job.result():
                        post=canonical(link)
                        text=(link+" "+summary).casefold()
                        if post and terms in text and any(c in text for c in cities):
                            found.setdefault(post,"search")
                except Exception as exc:
                    errors.append(type(exc).__name__)
    if pilot:
        for link in json.loads((ROOT/"bengaluru/posts.json").read_text()):
            found.setdefault(canonical(link),"saved")
    posts=[]
    seen=set()
    with futures.ThreadPoolExecutor(4) as pool:
        for link,job in [(p,pool.submit(attachments,p)) for p in list(found)[:20]]:
            row=dict(post=link,origin=found[link],media=[])
            try:
                for src in job.result():
                    key=src.partition("?")[0]
                    if key not in seen:
                        row["media"].append(src)
                        seen.add(key)
            except Exception as exc:
                row["error"]=type(exc).__name__
            posts.append(row)
    return dict(posts=posts,errors=errors,provider=("Brave" if os.getenv("BRAVE_SEARCH_API_KEY") else "Bing RSS") if live else "offline index")
