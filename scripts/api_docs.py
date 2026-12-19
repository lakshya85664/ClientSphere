"""Regenerate OpenAPI and Postman artifacts from the documented contract."""
import json
from pathlib import Path
S=lambda **kw:{"type":"string",**kw}
I=lambda **kw:{"type":"integer",**kw}
B={"type":"boolean"}
U=S(format="uuid")
V=I(minimum=1)
ST=S(enum=["Discovery","Qualified","Proposal","Won","Lost"])
K=S(enum=["deal","lead","contact","company"])
def obj(props,required=()):
    return {"type":"object","properties":props,"required":list(required)}
P={"name":S(),"discovery":I(minimum=0,maximum=100),"qualified":I(minimum=0,maximum=100),"proposal":I(minimum=0,maximum=100)}
paths={}
examples={}
def add(method,path,summary,fields=None,required=(),public=False,params=(),sample=None):
    op={"summary":summary,"responses":{"200":{"description":"Success","content":{"application/json":{"schema":{}}}}}}
    for code,desc in {400:"Invalid input",401:"Missing or invalid authentication",403:"Permission denied",404:"Unavailable resource",409:"Conflict or stale version",422:"Invalid business transition",429:"Rate limited",503:"Dependency unavailable"}.items():
        op["responses"][str(code)]={"description":desc}
    if public:op["security"]=[]
    parameters=[{"name":part[1:-1],"in":"path","required":True,"schema":S()} for part in path.split("/") if part.startswith("{")]
    for n,schema,need in params:
        parameters.append({"name":n,"in":"query","required":need,"schema":schema})
    if parameters:op["parameters"]=parameters
    if fields is not None:op["requestBody"]={"required":True,"content":{"application/json":{"schema":obj(fields,required)}}}
    paths.setdefault(path,{})[method]=op
    if sample is not None:examples[(method,path)]=sample
for path in ['/health','/ready']:add('get',path,'Service check',public=True)
add('post','/login','Create expiring session',{"org":S(),"id":S(),"secret":S()},("org","id","secret"),True,sample={"org":"atlas","id":"admin","secret":"{{password}}"})
for path in ['/logout','/refresh']:add('post',path,'Revoke or rotate current session')
add('get','/me','Session identity')
add('get','/records','Scoped paginated list',params=[("type",K,True),("page",I(minimum=1),False),("search",S(),False),("pipeline",S(),False)])
add('post','/records','Create CRM record',{"kind":K,"name":S(),"email":S(format="email"),"amount":I(minimum=0),"plan":S(),"pipeline":S()},("kind","name"),sample={"kind":"deal","name":"Demo opportunity","amount":1000})
add('get','/records/{id}','Record, relationships and timeline')
add('patch','/records/{id}','Optimistic edit',{"version":V,"name":S(),"email":S(),"amount":I(minimum=0),"plan":S(),"stage":ST},("version",))
add('delete','/records/{id}','Versioned removal',{"version":V},("version",))
add('post','/records/{id}/events','Log activity',{"action":S(enum=["Note","Call","Email","Task"]),"body":S()},("action","body"))
add('post','/records/{id}/link','Manage contact / company association',{"company":U,"remove":B},("company",))
add('post','/records/{id}/share','Manage same-team deal collaborator',{"member":S(),"remove":B},("member",))
add('post','/records/{id}/assign','Manager/admin reassignment',{"owner":S(),"version":V},("owner","version"))
add('get','/forecast','Scoped forecast',params=[("pipeline",S(),False)])
add('get','/priority','Top scored visible leads')
add('post','/imports','Atomic CSV preview or commit',{"csv_text":S(),"commit":B},("csv_text","commit"),sample={"csv_text":"name,email\nSample Person,sample@example.test","commit":False})
add('get','/pipelines','List organization pipelines')
add('post','/pipelines','Admin create pipeline',{"slug":S(),**P},("slug",*P.keys()),sample={"slug":"renewals","name":"Renewals","discovery":20,"qualified":50,"proposal":80})
add('patch','/pipelines/{id}','Admin configure pipeline',P,tuple(P.keys()))
add('delete','/pipelines/{id}','Admin delete empty non-default pipeline')
add('get','/owners','Eligible owner names and roles')
add('get','/operations','Open tasks and admin automation history')
add('get','/diagnostics','Admin scoped audit and queue counts')
add('post','/rules','Admin add automation',{"stage":ST,"minimum":I(),"delay":I(),"title":S()},("stage","minimum","delay","title"))
add('patch','/rules/{id}','Admin enable or pause rule',{"enabled":B},("enabled",))
add('delete','/rules/{id}','Admin delete rule and queued jobs')
add('post','/jobs/{id}/retry','Admin resume exhausted job')
add('get','/records/{id}/actions','List tasks and agent proposals')
add('post','/records/{id}/tasks','Create idempotent task',{"title":S(),"key":U,"due":S(format="date-time")},("title","key","due"))
add('post','/records/{id}/consent','Store owner/admin consent',{"consent":B},("consent",))
add('post','/records/{id}/suggest','Create bounded proposal',{"question":S()},("question",),sample={"question":"Suggest a follow up task"})
add('patch','/records/{id}/actions/{action}','Approve/reject/complete/cancel/feedback',{"command":S(enum=["approve","reject","complete","cancel","feedback"]),"note":S()},("command",))
for endpoint,props in [('capture',{"id":U,"name":S(),"email":S(format="email")}),('call',{"id":U,"parent":U,"body":S()})]:
    add('post','/hooks/'+endpoint,'Signed sandbox '+endpoint,props,tuple(props.keys()),True)
    paths['/hooks/'+endpoint]['post']['parameters']=[{"name":n,"in":"header","required":True,"schema":S()} for n in ['x-time','x-signature']]
openapi={"openapi":"3.0.3","info":{"title":"ClientSphere API","version":"1.0.0","description":"Synthetic data CRM. Use scoped session token or signed sandbox webhook."},"servers":[{"url":"http://127.0.0.1:3500/api/v1"}],"components":{"securitySchemes":{"bearerAuth":{"type":"http","scheme":"bearer"}}},"security":[{"bearerAuth":[]}],"paths":paths}
Path('docs/openapi.json').write_text(json.dumps(openapi,indent=2))
items=[]
for path,methods in paths.items():
 for method,op in methods.items():
    url='{{baseUrl}}'+path.replace('{','{{').replace('}','}}')
    if path=='/records' and method=='get':url+='?type=deal'
    request={"method":method.upper(),"header":[],"url":url}
    if op.get('security')==[]:request['auth']={"type":"noauth"}
    if 'requestBody' in op:
        fields=op['requestBody']['content']['application/json']['schema']['properties']
        sample=examples.get((method,path),{k:(v.get('enum') or [True if v.get('type')=='boolean' else 1 if v.get('type')=='integer' else '{{id}}' if v.get('format')=='uuid' else "example"])[0] for k,v in fields.items() if k in op['requestBody']['content']['application/json']['schema']['required']})
        request['header']=[{"key":"Content-Type","value":"application/json"}]
        request['body']={"mode":"raw","raw":json.dumps(sample,indent=2)}
    item={"name":method.upper()+" "+path,"request":request}
    if path=='/login':item['event']=[{"listen":"test","script":{"exec":["if (pm.response.code === 200) pm.collectionVariables.set('token', pm.response.json().token);"]}}]
    items.append(item)
postman={"info":{"name":"ClientSphere","schema":"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},"auth":{"type":"bearer","bearer":[{"key":"token","value":"{{token}}","type":"string"}]},"variable":[{"key":k,"value":v} for k,v in [("baseUrl","http://127.0.0.1:3500/api/v1"),("token",""),("password",""),("id",""),("action","")]],"item":items}
Path('docs/postman.json').write_text(json.dumps(postman,indent=2))
print('Documented',len(items),'operations')
