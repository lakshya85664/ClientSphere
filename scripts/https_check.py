"""Verify TLS and authenticated reads from the temporary demo tunnel."""
import hmac
import json
import sys
import urllib.request
import urllib.parse
from pathlib import Path
import ssl
import urllib.error

if len(sys.argv)!=2:
    raise SystemExit('Usage: python scripts/https_check.py https://YOUR-TUNNEL')
url=urllib.parse.urlsplit(sys.argv[1])
if url.scheme!='https' or not url.hostname or url.username or url.password or url.query or url.fragment or url.path not in ('','/'):
    raise SystemExit('HTTPS origin required')
origin=url.geturl().rstrip('/')
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        return None
# Default trust store checks TLS certificate and hostname. Disallow redirects with credentials.
opener=urllib.request.build_opener(urllib.request.HTTPSHandler(context=ssl.create_default_context()),NoRedirect())
def request(path,body=None,token=None):
    headers={'ngrok-skip-browser-warning':'true'}
    if token:
        headers['Authorization']='Bearer '+token
    if body is not None:
        headers['Content-Type']='application/json'
    return opener.open(urllib.request.Request(origin+path,headers=headers,data=json.dumps(body).encode() if body is not None else None),timeout=20)
def api(path,body=None,token=None):
    with request('/api/v1/'+path,body,token) as r:
        return json.load(r)
def check(value):
    if not value:raise RuntimeError('HTTPS assertion failed')
with request('/') as r:
    check(r.status==200 and b'ClientSphere' in r.read())
check(api('health')['status']=='ok')
check(api('ready')['status']=='ready')
try:
    api('records?type=deal')
except urllib.error.HTTPError as e:
    check(e.code==401)
else:
    raise RuntimeError('Authentication missing')
key=dict(line.split('=',1) for line in Path('.env').read_text().splitlines() if '=' in line)['APP_KEY']
secret=hmac.digest(key.encode(),b'orbit/admin','sha256').hex()[:20]
token=api('login',dict(org='orbit',id='admin',secret=secret))['token']
try:
    check(api('records?type=deal',token=token)['user']['org']=='orbit')
finally:
    api('logout',{},token)
line=f'HTTPS PASS {origin} TLS, UI, health, readiness, unauthenticated denial and tenant session'
evidence=Path('evidence/batch03')
evidence.mkdir(parents=True,exist_ok=True)
(evidence/'https.txt').write_text(line+'\n')
print(line)
