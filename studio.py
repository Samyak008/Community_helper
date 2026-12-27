import http.server as server, http.client, socket, ipaddress, urllib.parse as url
from html.parser import HTMLParser
from pathlib import Path
import json, ssl

class Gallery(HTMLParser):
    def __init__(self, base):
        super().__init__()
        self.base = base
        self.links = {}
        self.start = None
        self.in_schema = False
    def handle_endtag(self, tag):
        if tag == "script":
            self.in_schema = False
    def handle_data(self, text):
        if self.in_schema:
            try:
                schema = json.loads(text)
                if isinstance(schema, dict) and schema.get("startDate"):
                    self.start = schema["startDate"]
            except ValueError:
                pass
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script":
            self.in_schema = a.get("type") == "application/ld+json"
        if tag == 'meta' and a.get('property') in ('og:image','og:video','og:video:url'):
            src = a.get('content')
        elif tag in ('img','video','source'):
            src = a.get('data-src') or a.get('src') or (a.get('srcset') or ' ').split(',')[0].strip().split(' ')[0]
        else:
            return
        if src:
            link = url.urljoin(self.base, src).split('#')[0]
            if link.startswith('https://'):
                self.links[link] = None

def fetch(link, page, redirects=4, metadata=False, parser=Gallery):
    u = url.urlsplit(link)
    if u.scheme != 'https' or u.port not in (443,None) or u.username is not None or not u.hostname:
        raise ValueError('Use a public HTTPS link.')
    host = u.hostname.encode('idna').decode()
    ip = socket.gethostbyname(host)
    addr = ipaddress.ip_address(ip)
    if not addr.is_global or addr.is_multicast:
        raise ValueError('Public sites only.')
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.load_default_certs()
    conn = http.client.HTTPSConnection(host, timeout=15, context=context)
    conn._create_connection = lambda *args, **kw: socket.create_connection((ip,443),12)
    try:
        conn.request('GET',url.quote(url.urlunsplit(('','',u.path or '/',u.query,'')),safe="/?&=%:+,;@!$()~"),headers={'User-Agent':'RallyEventStudio/1.0'})
        r = conn.getresponse()
        if r.status in (301,302,303,307,308) and redirects:
            return fetch(url.urljoin(link,r.getheader('Location')),page,redirects-1,metadata,parser)
        if r.status != 200:
            raise ValueError(f'Site returned HTTP {r.status}')
        mime = r.headers.get_content_type()
        if page and mime != 'text/html' or not page and mime not in ('image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime'):
            raise ValueError('Unsupported content type')
        limit = (3 if page else 40)*1024**2
        data = r.read(limit+1)
        if len(data)>limit:
            raise ValueError('File too large')
        if page:
            gallery = parser(link)
            gallery.feed(data.decode('utf8','replace'))
            if metadata:
                return gallery
            return 'application/json',json.dumps(list(gallery.links)).encode()
        return mime,data
    finally:
        conn.close()

class Studio(server.BaseHTTPRequestHandler):
    def reply(self,mime,data,status=200):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob:; media-src blob:; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)
    def valid(self):
        return self.headers.get('Host')==f"127.0.0.1:{self.server.server_port}"
    def do_GET(self):
        if self.valid() and self.path=='/':
            return self.reply('text/html; charset=utf-8',Path(__file__).with_name('index.html').read_bytes())
        self.send_error(404)
    def do_POST(self):
        if not self.valid() or self.headers.get('Origin')!=f"http://127.0.0.1:{self.server.server_port}" or self.path not in ('/scan','/asset','/discover'):
            return self.send_error(403)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=8192: raise ValueError('Invalid link length')
            body=self.rfile.read(n).decode().strip()
            if self.path=='/discover':
                from discovery import discover
                result=('application/json',json.dumps(discover(**json.loads(body))).encode())
            elif self.path=='/scan':
                from discovery import attachments, canonical
                if canonical(body):
                    result=('application/json',json.dumps(attachments(body)).encode())
                else:
                    result=fetch(body,True)
            else:
                result=fetch(body,False)
        except Exception as e:
            return self.reply('text/plain',str(e).encode(),400)
        self.reply(*result)

if __name__=='__main__':
    import argparse
    cli=argparse.ArgumentParser()
    cli.add_argument('--port',type=int,default=8765)
    port=cli.parse_args().port
    with server.ThreadingHTTPServer(('127.0.0.1',port),Studio) as service:
        print(f'Community Helper http://127.0.0.1:{service.server_port}/',flush=True)
        service.serve_forever()
