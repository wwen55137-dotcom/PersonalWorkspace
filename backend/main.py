from fastapi import FastAPI,Request,Response,Depends,HTTPException,APIRouter
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from pathlib import Path
import time,secrets,re
from .database import connect,Settings,Item,Archive,values,snapshot,backup,copies
from . import ledger,finance
ledger.migration()
from .security import digest,key,session,verify

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
api=APIRouter(prefix="/api",dependencies=[Depends(session)])

@app.middleware("http")
async def guard(req:Request,call_next):
    host=req.headers.get("host","")
    if not re.fullmatch(r"(127\.0\.0\.1|localhost)(:\d+)?",host) or req.client.host!="127.0.0.1":
        return Response(status_code=403)
    if req.method!="GET" and (req.headers.get("x-workspace")!="1" or req.headers.get("origin","http://"+host)!="http://"+host):
        return Response(status_code=403)
    r=await call_next(req)
    r.headers["Content-Security-Policy"]="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    r.headers["Referrer-Policy"]="no-referrer"
    r.headers["Cache-Control"]="no-store" if not req.url.path.startswith("/vendor/") else "private,max-age=86400"
    return r

@app.exception_handler(RequestValidationError)
async def invalid(req,err):
    return JSONResponse({"detail":"请检查必填项、日期顺序、时长及数据格式"},422)

DAY = 86400
SESSION_TTL = 365 * DAY

def remember(response, token):
    response.set_cookie("pw", token, max_age=SESSION_TTL, httponly=True, samesite="strict")

@app.get("/ready")
def ready(request:Request,response:Response):
    try:
        token = session(request)
        now = time.time()
        with connect() as c:
            row = c.execute("select expires from sessions where token=?", (token,)).fetchone()
            # Renew at most once a day, including still-valid legacy sessions.
            if row and row[0] <= now + SESSION_TTL - DAY:
                updated = c.execute("update sessions set expires=? where token=? and expires>? and expires=?",
                                    (now + SESSION_TTL, token, now, row[0]))
                if updated.rowcount:
                    remember(response, request.cookies["pw"])
        return "active"
    except HTTPException:
        pass
    with connect() as c:
        return bool(c.execute("select 1 from account").fetchone())

@app.post("/auth/{mode}")
def login(mode:str,data:dict,response:Response):
    p=str(data.get("password",""))
    with connect() as c:
        c.execute("begin immediate")
        if mode=="setup" and not c.execute("select 1 from account").fetchone():
            name=str(data.get("name","")).strip()
            if not 10<=len(p)<=256 or not 1<=len(name)<=50:
                raise HTTPException(400,"请填写昵称及至少 10 位密码")
            c.execute("insert into account values(1,?,?)",(digest(p),Settings(name=name).model_dump_json()))
        elif mode=="login" and (row:=c.execute("select hash from account").fetchone()):
            verify(p,row[0])
        else:
            raise HTTPException(409,"账户状态已变化，请刷新")
        token=secrets.token_urlsafe(32)
        c.execute("delete from sessions where expires<=?",(time.time(),))
        c.execute("insert into sessions values(?,?)",(key(token),time.time()+SESSION_TTL))
        remember(response, token)

@api.get("/state")
def state():
    with connect() as c:
        c.execute("begin")
        return dict(snapshot(c,compact=True),backups=sorted([p.name for p in copies.glob("*.sqlite")],reverse=True))

@api.post("/logout")
def logout(response:Response,t=Depends(session)):
    response.delete_cookie("pw", httponly=True, samesite="strict")
    with connect() as c:
        c.execute("delete from sessions where token=?",(t,))

@api.post("/password")
def change(data:dict,t=Depends(session)):
    with connect() as c:
        c.execute("begin immediate")
        verify(str(data.get("old","")),c.execute("select hash from account").fetchone()[0])
        p=str(data.get("password",""))
        if not 10<=len(p)<=256:
            raise HTTPException(400,"密码需 10 到 256 位")
        c.execute("update account set hash=?",(digest(p),))
        c.execute("delete from sessions where token<>?",(t,))

@api.post("/settings")
def settings(s:Settings):
    with connect() as c:
        c.execute("update account set settings=?",(s.model_dump_json(),))

@api.get("/pictures/{i}")
def pictures(i:int):
    import json
    with connect() as c:
        row=c.execute("select json_extract(payload,'$.pictures.files') from items where id=? and kind in ('study','diary')",(i,)).fetchone()
        if not row:
            raise HTTPException(404,"笔记不存在")
        return json.loads(row[0]) if row[0] else {}

from datetime import timedelta, datetime
from pydantic import BaseModel, Field

class CalendarMove(BaseModel):
    days: int = Field(ge=-3652058, le=3652058)
    start: str
    end: str
    repeat: str

@api.post("/move/{i}")
def move_item(i:int, move:CalendarMove):
    with connect() as c:
        c.execute("begin immediate")
        row = c.execute("select payload from items where id=? and kind in ('event','task')", (i,)).fetchone()
        if not row:
            raise HTTPException(404,"安排不存在")
        item = Item.model_validate_json(row[0])
        if (item.start,item.end,item.repeat) != (move.start,move.end,move.repeat):
            raise HTTPException(409,"日期已变化，请刷新后重试")
        delta = timedelta(days=move.days)
        try:
            for field in ("start","end","remind"):
                value = getattr(item,field)
                if value:
                    setattr(item,field,(datetime.fromisoformat(value)+delta).isoformat(timespec="minutes"))
            item.day += delta
            if not item.start and not item.end:
                item.start = item.day.isoformat()+"T00:00"
        except OverflowError:
            raise HTTPException(400,"超出可用日期范围")
        c.execute("update items set kind=?,day=?,payload=? where id=?",(*values(item),i))
    return True

@api.post("/save/{i}")
def save(i:int,x:Item):
    with connect() as c:
        c.execute("begin immediate")
        if not i:
            return c.execute("insert into items(kind,day,payload) values(?,?,?)",values(x)).lastrowid
        if x.kind in ("study","diary") and x.pictures is None:
            row=c.execute("select payload from items where id=?",(i,)).fetchone()
            if row: x.pictures=Item.model_validate_json(row[0]).pictures
        if not c.execute("update items set kind=?,day=?,payload=? where id=?",(*values(x),i)).rowcount:
            raise HTTPException(409,"记录已删除")

@api.post("/delete/{i}")
def delete(i:int):
    with connect() as c:
        c.execute("delete from items where id=?",(i,))

@api.post("/backup")
def copy_db():
    return backup()

@api.post("/restore")
def restore(data:Archive):
    with connect() as c:
        c.execute("begin immediate")
        backup()
        if data.finance is not None:
            try:
                ledger.replace(c,[ledger.Entry.model_validate(x) for x in data.finance])
            except ValueError:
                raise HTTPException(422,"财务记录格式无效，未恢复")
        c.execute("delete from items")
        c.executemany("insert into items(kind,day,payload) values(?,?,?)",map(values,reversed(data.items)))
        c.execute("update account set settings=?",(data.settings.model_dump_json(),))

@api.post("/recover/{name}")
def recover(name:str):
    if not re.fullmatch(r"\d{8}-\d{6}-\d{6}\.sqlite",name) or not (copies/name).is_file():
        raise HTTPException(404,"备份不存在")
    import sqlite3
    c=sqlite3.connect(copies/name)
    try:
        data=snapshot(c)
        if c.execute("pragma user_version").fetchone()[0]>=1:
            data["finance"]=[x.model_dump() for x in ledger.load(c)]
        for x in data["items"]:
            del x["id"]
        restore(Archive(**data))
    finally:
        c.close()

api.include_router(finance.router)
app.include_router(api)
app.mount("/",StaticFiles(directory=Path(__file__).resolve().parents[1]/"frontend",html=True))

