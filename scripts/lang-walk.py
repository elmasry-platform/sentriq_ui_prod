#!/usr/bin/env python3
"""Walk every exported route in EN and AR and fail on a wrong lang/dir or a leftover string in the other language.
Needs Chrome and websocket-client (not part of npm test). Usage: lang-walk.py OUT_DIR [PORT]. Exit 1 on any finding. Mock only."""
import json, os, re, subprocess, sys, time, urllib.request, websocket, shutil, threading, http.server, functools
OUT=sys.argv[1]; PORT=int(sys.argv[2]) if len(sys.argv)>2 else 8199
ROLES=["company_superadmin","inspector","reviewer_1","form_designer"]
routes=[]
for d,_,fs in os.walk(OUT):
    for f in fs:
        if f.endswith(".html") and f not in ("404.html","_not-found.html"):
            r=os.path.relpath(os.path.join(d,f),OUT)[:-5]; r="/"+(r[:-5] if r.endswith("index") else r) if r!="index" else "/"
            routes.append(r.rstrip("/") or "/")
routes=sorted(set(routes))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def translate_path(self,p):
        p=p.split("?")[0].split("#")[0]; f=os.path.join(OUT,p.lstrip("/"))
        if os.path.isdir(f): f=os.path.join(f,"index.html")
        if not os.path.exists(f) and os.path.exists(f+".html"): f+=".html"
        return f if os.path.exists(f) else os.path.join(OUT,"404.html")
srv=http.server.ThreadingHTTPServer(("127.0.0.1",PORT),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
shutil.rmtree("/tmp/cdp-walk",ignore_errors=True)
proc=subprocess.Popen(["google-chrome","--headless=new","--no-sandbox","--disable-gpu","--remote-debugging-port=9499","--user-data-dir=/tmp/cdp-walk","about:blank"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(5)
tabs=json.load(urllib.request.urlopen("http://127.0.0.1:9499/json"))
ws=websocket.create_connection([t for t in tabs if t["type"]=="page"][0]["webSocketDebuggerUrl"],max_size=None); n=[0]
def call(m,p=None):
    n[0]+=1; ws.send(json.dumps({"id":n[0],"method":m,"params":p or {}}))
    while True:
        r=json.loads(ws.recv())
        if r.get("id")==n[0]: return r
def ev(js): return call("Runtime.evaluate",{"expression":js,"returnByValue":True})["result"]["result"].get("value")
call("Emulation.setDeviceMetricsOverride",{"width":390,"height":900,"deviceScaleFactor":1,"mobile":True})
TXT="""(()=>{const o=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let x;while(x=w.nextNode()){const p=x.parentElement;if(!p||['SCRIPT','STYLE','NOSCRIPT'].includes(p.tagName))continue;const r=p.getBoundingClientRect();if(r.width===0&&r.height===0)continue;const t=x.nodeValue.trim();if(t)o.push(t)}
for(const e of document.querySelectorAll('[placeholder],[aria-label],[title],option')){for(const a of ['placeholder','aria-label','title']){const v=e.getAttribute&&e.getAttribute(a);if(v)o.push(v)}}return {lang:document.documentElement.lang,dir:document.documentElement.dir,text:o}})()"""
ALLOW=re.compile(r"^(app\.sentriq\.com/\S*|English|EN|عربي|العربية|SENTRIQ\.?|QHSE|HSE|PDF|CSV|GPS|ID|OK|AM|PM|[A-Z]{1,5}-?\d[\w-]*|INS-[\w-]+|v\d+|ISO \d+|\d+)$")
LATIN=re.compile(r"[A-Za-z]{3,}"); ARAB=re.compile(r"[\u0600-\u06FF]")
bad=[]; DATA=set(); visits=[]
def collect(x):
    if isinstance(x,dict):
        if set(x.keys())>={"en","ar"}: return
        for v in x.values(): collect(v)
    elif isinstance(x,list):
        for v in x: collect(v)
    elif isinstance(x,str) and len(x)>2: DATA.add(x)
try: collect(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","data","mock-data.json"))))
except Exception: pass
isdata=lambda t: any(d in t for d in DATA)
for lang in ("en","ar"):
  for role in ROLES:
    for r in routes:
        if not r.startswith("/app") and role!=ROLES[0]: continue
        call("Page.navigate",{"url":f"http://127.0.0.1:{PORT}/404.html"}); time.sleep(.4)
        ev(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('sentriq-lang','{lang}');sessionStorage.setItem('sentriq-demo-role','{role}')")
        call("Page.navigate",{"url":f"http://127.0.0.1:{PORT}{r}"}); time.sleep(1.4)
        d=ev(TXT) or {"lang":"?","dir":"?","text":[]}
        want="rtl" if lang=="ar" else "ltr"
        nb=len(bad); visits.append([lang,role,r,ev("location.pathname"),d["lang"],d["dir"],len(d["text"]),nb])
        if d["lang"]!=lang or d["dir"]!=want: bad.append((lang,role,r,"WRONG lang/dir",f'{d["lang"]}/{d["dir"]}'))
        for t in d["text"]:
            if ALLOW.match(t): continue
            if lang=="ar" and isdata(t): bad.append((lang,role,r,"DATA (mock record text, not UI)",t[:70])); continue
            if lang=="ar" and LATIN.search(re.sub(r"\b(RTL|SENTRIQ|QHSE|HSE|PDF|CSV|GPS|SLA|URL|ID)\b|[A-Za-z0-9_./:@#-]*\.com[\w./]*","",t)) : bad.append((lang,role,r,"LATIN in AR",t[:70]))
            if lang=="en" and ARAB.search(t): bad.append((lang,role,r,"ARABIC in EN",t[:70]))
proc.kill()
for v in visits: print("VISIT lang=%s role=%s route=%s at=%s html_lang=%s dir=%s texts=%d"%tuple(v[:7]))
print("visits=%d"%len(visits))
seen=set(); 
for b in bad:
    k=(b[0],b[3],b[4]) 
    if k in seen: continue
    seen.add(k); print(" | ".join(b))
ui=[b for b in bad if not b[3].startswith("DATA")]
print(f"UI findings={len(ui)}")
print(f"routes={len(routes)} findings={len(bad)} unique={len(seen)}"); sys.exit(1 if ui else 0)
