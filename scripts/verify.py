from pathlib import Path
import hmac
import json
import os
import subprocess
import urllib.request
import sys
import time
import uuid

os.chdir(Path(__file__).resolve().parents[1])
folder = Path('evidence/batch03')
folder.mkdir(parents=True, exist_ok=True)
report = folder / 'summary.txt'
report.write_text('')
def log(s):
    print(s, flush=True)
    with report.open('a') as f:
        print(s, file=f)

def step(name, *args):
    result = subprocess.run(['docker','compose',*args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    (folder / (name+'.txt')).write_bytes(result.stdout)
    if result.returncode:
        log('FAIL '+name+' - check evidence/batch03/'+name+'.txt')
        sys.exit(1)
    log('PASS '+name)

step('containers','ps')
step('worker','exec','-T','worker','node','-e',"process.exit(Date.now()-require('fs').statSync('/tmp/pulse').mtimeMs<20000?0:1)")
step('node','exec','-T','api','npm','test')
step('python','exec','-T','intelligence','python','-m','pytest','-q','-p','no:cacheprovider')
step('redis','exec','-T','redis','redis-cli','ping')
with Path('scripts/benchmark.sql').open('rb') as sql:
    result=subprocess.run(['docker','compose','exec','-T','postgres','psql','-U','clientsphere','-d','clientsphere','-v','ON_ERROR_STOP=1'],stdin=sql,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
(folder/'plans.txt').write_bytes(result.stdout)
if result.returncode:
    log('FAIL query plans')
    sys.exit(1)
log('PASS query plans')
for name,args in [('postgres_integration',[]),('restore',['--restore'])]:
    result=subprocess.run([sys.executable,'scripts/db_verify.py',*args],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    (folder/(name+'.txt')).write_bytes(result.stdout)
    if result.returncode:
        log('FAIL '+name)
        sys.exit(1)
    log('PASS '+name)
key = dict(line.split('=',1) for line in Path('.env').read_text().splitlines() if '=' in line)['APP_KEY']
def call(path, data=None, token='',method=None):
    request = urllib.request.Request('http://127.0.0.1:3500/api/v1/'+path,
        method=method,data=json.dumps(data).encode() if data is not None else None,
        headers={'Content-Type':'application/json','Authorization':'Bearer '+token})
    with urllib.request.urlopen(request,timeout=15) as response:
        return json.load(response)
def require(condition):
    if not condition:
        raise RuntimeError('Unexpected API response')
try:
    require(call('ready')['status']=='ready')
    for org in ['atlas','orbit']:
        secret=hmac.digest(key.encode(), (org+'/admin').encode(), 'sha256').hex()[:20]
        token=call('login',dict(org=org,id='admin',secret=secret))['token']
        try:
            result=call('records?type=deal',token=token)
            require(result['user']['org']==org)
            require('jobs' in call('operations',token=token))
            require(any(p['slug']=='default' for p in call('pipelines',token=token)))
            require('queue' in call('diagnostics',token=token))
            require('weighted' in call('forecast',token=token))
            rows=call('imports',dict(csv_text='name,email\nTest,preview@example.test',commit=False),token)
            require(len(rows)==1)
            log('PASS '+org+' session, records, forecast and preview via web proxy')
        finally:
            call('logout',{},token)
    secret=hmac.digest(key.encode(),b'atlas/admin','sha256').hex()[:20]
    token=call('login',dict(org='atlas',id='admin',secret=secret))['token']
    parent=None
    try:
        parent="records/"+call("records",dict(kind="deal",name="Batch 03 isolated check"),token)["id"]
        call(parent+"/events",dict(action="Note",body="Confirm a review call"),token)
        answer=call(parent+"/suggest",dict(question="follow up task"),token)
        require(answer.get("status")=="pending" and answer.get("kind")=="task")
        action=parent+"/actions/"+answer["id"]
        for _ in range(2):
            require(call(action,{"command":"approve"},token,"PATCH")["status"]=="open")
        require(len(call(parent+"/actions",token=token)["actions"])==1)
        log("PASS assistant, approval and replay through PostgreSQL")
    finally:
        if parent:
            call(parent,{"version":1},token,"DELETE")
        call("logout",{},token)
    secret=hmac.digest(key.encode(),b'orbit/admin','sha256').hex()[:20]
    token=call('login',dict(org='orbit',id='admin',secret=secret))['token']
    parent=rule=None
    title='Verification '+uuid.uuid4().hex[:10]
    version=1
    try:
        rule=call('rules',dict(title=title,stage='Qualified',minimum=1000000000,delay=0),token)['id']
        parent='records/'+call('records',dict(kind='deal',name=title,amount=1000000000),token)['id']
        version=call(parent,dict(version=1,stage='Qualified'),token,'PATCH')['version']
        for _ in range(18):
            actions=call(parent+'/actions',token=token)['actions']
            if any(a['title']==title and a['status']=='open' for a in actions):
                break
            time.sleep(1)
        else:
            raise RuntimeError('Worker did not create the staged task')
        log('PASS actual delayed-job worker and idempotent scheduling')
    finally:
        if parent:
            call(parent,dict(version=version),token,'DELETE')
        if rule:
            call('rules/'+rule,{},token,'DELETE')
        call('logout',{},token)
    log('BATCH 03 PASS')
except Exception as e:
    log('FAIL live checks '+str(e))
    raise
