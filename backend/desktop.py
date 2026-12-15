"""Desktop-only listener. Parent keeps stdin open until the tray application exits."""
import sys
import threading
import json
import uvicorn
from fastapi import Depends, HTTPException
from pydantic import BaseModel
from .main import app
from .database import connect
from .security import session

# Insert these two routes before the existing static-files mount.
static = app.router.routes.pop()

@app.get("/desktop/state", dependencies=[Depends(session)])
def overview():
    with connect() as c:
        c.execute("begin")
        settings=json.loads(c.execute("select settings from account").fetchone()[0])
        items=[]
        for i,payload in c.execute("select id,payload from items where kind in ('task','event') order by day,id"):
            record=json.loads(payload)
            items.append(dict(id=i,**{k:record.get(k) for k in (
                'title','kind','start','end','status','priority','day','repeat','full','group')}))
        finance=[]
        for i,kind,payload in c.execute("""select id,kind,payload from finance where
          (kind='account' and json_extract(payload,'$.due')>0) or
          (kind='bill' and json_extract(payload,'$.calendar')=1)"""):
            row=json.loads(payload)
            finance.append(dict(id=i,kind=kind,**{k:row.get(k) for k in (
                'name','at','type','due','repeat','calendar','partner')}))
        return dict(settings=dict(dark=settings['dark'] if 'dark' in settings else False,event=settings.get('event',[])),
                    items=items,finance=finance)

class Completion(BaseModel):
    completed:bool

@app.post("/desktop/task/{key}", dependencies=[Depends(session)])
def complete(key:int, data:Completion):
    with connect() as c:
        cur=c.execute("""update items set payload=json_set(payload,'$.status',?)
                         where id=? and kind='task'""",("已完成" if data.completed else "待完成",key))
        if not cur.rowcount:
            raise HTTPException(404,"任务不存在")
    return True

app.router.routes.append(static)

if __name__=="__main__":
    class DesktopServer(uvicorn.Server):
        async def startup(self,*args,**kwargs):
            await super().startup(*args,**kwargs)
            print("READY",flush=True)
    server=DesktopServer(uvicorn.Config(app,host="127.0.0.1",port=18761,proxy_headers=False,access_log=False))
    def watch():
        sys.stdin.buffer.read(1)
        server.should_exit=True
    threading.Thread(target=watch,daemon=True).start()
    server.run()
