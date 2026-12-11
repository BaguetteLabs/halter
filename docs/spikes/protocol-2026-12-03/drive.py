import sys,json,subprocess,threading,time
out,cwd,prompt,mode,decision=sys.argv[1:6]
args=["claude","--output-format","stream-json","--input-format","stream-json","--verbose","--model","haiku","--permission-mode",mode]
if "--stdio" in sys.argv: args+=["--permission-prompt-tool","stdio"]
p=subprocess.Popen(args,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
log=open(out,"w")
def send(o): p.stdin.write(json.dumps(o)+"\n");p.stdin.flush()
send({"type":"user","message":{"role":"user","content":prompt}})
t0=time.time()
def err():
    for l in p.stderr: log.write("STDERR "+l);log.flush()
threading.Thread(target=err,daemon=True).start()
for line in p.stdout:
    log.write(line);log.flush()
    try:o=json.loads(line)
    except:continue
    if o.get("type")=="control_request" and o["request"].get("subtype")=="can_use_tool":
        r=o["request"]
        if decision=="allow": resp={"behavior":"allow","updatedInput":r.get("input",{})}
        else: resp={"behavior":"deny","message":"Denied by Halter spike"}
        send({"type":"control_response","response":{"subtype":"success","request_id":o["request_id"],"response":resp}})
        log.write("SENT "+decision+"\n");log.flush()
    if o.get("type")=="result" or time.time()-t0>150: break
p.terminate()
