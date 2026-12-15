import sqlite3, json, os, re, base64
from pathlib import Path
from contextlib import contextmanager
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict
from typing import Literal
from datetime import date as Day

root = Path(os.getenv("PW_HOME", Path(__file__).resolve().parents[1]))
db = root / "data/workspace.sqlite"
copies = root / "backups"
for folder in (db.parent, copies):
    folder.mkdir(parents=True, exist_ok=True)

class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=500000)

class Settings(Model):
    name: str = Field(min_length=1,max_length=50)
    dark: bool = False
    hideMoney: bool = False
    view: Literal["月","周","日","列表"] = "月"
    study: list[str] = "Python 数据结构与算法 深度学习 大语言模型 Agent 强化学习 论文阅读 专业知识 面试准备 其他".split()
    work: list[str] = "科研论文 实验任务 代码开发 学位论文 实习求职 实验室工作 其他".split()
    event: list[str] = "个人安排 科研任务 会议 学习计划".split()

class Step(Model):
    text: str
    done: bool

class NoteImages(BaseModel):
    model_config = ConfigDict(extra="forbid")
    files: dict[str,str]

    def model_post_init(self,context):
        if len(self.files)>16 or sum(map(len,self.files.values()))>12000000:
            raise ValueError("图片总量超过上限")
        for key,data in self.files.items():
            if not re.fullmatch(r"[1-9][0-9]{0,5}",key) or not data.startswith("data:image/webp;base64,"):
                raise ValueError("无效图片")
            raw=base64.b64decode(data.split(",",1)[1],validate=True)
            if raw[:4]!=b"RIFF" or raw[8:12]!=b"WEBP":
                raise ValueError("图片格式错误")

class Item(Model):
    pictures: NoteImages | None = None
    kind: Literal["study","work","task","event","diary"]
    mood: str = Field(default="",max_length=24)
    moment: str = Field(default="",pattern=r"^(?:([01][0-9]|2[0-3]):[0-5][0-9])?$")
    title: str = Field(min_length=1,max_length=200)
    day: Day
    group: str = ""
    body: str = ""
    points: str = ""
    issues: str = ""
    plan: str = ""
    links: str = ""
    tags: str = ""
    notes: str = ""
    minutes: int = Field(default=0,ge=0,le=1440)
    favorite: bool = False
    review: bool = False
    status: Literal["待完成","进行中","已完成"] = "待完成"
    priority: Literal["高","中","低"] = "中"
    steps: list[Step] = []
    start: str = ""
    end: str = ""
    remind: str = ""
    full: bool = False
    repeat: Literal["不重复","每天","每周","每月","每年"] = "不重复"
    created: datetime = Field(default_factory=lambda:datetime.now().replace(microsecond=0))

    def model_post_init(self,context):
        for t in (self.start,self.end,self.remind):
            if t and datetime.strptime(t,"%Y-%m-%dT%H:%M").isoformat(timespec="minutes") != t:
                raise ValueError()
        if self.kind=="event" and not (self.start and self.end):
            raise ValueError()
        if self.start and self.end and self.start>self.end or not self.title.strip():
            raise ValueError()
        if self.kind in ("event","task") and (self.start or self.end):
            self.day=Day.fromisoformat((self.start or self.end)[:10])

class Archive(Model):
    settings: Settings
    items: list[Item]
    finance: list[dict] | None = None

@contextmanager
def connect():
    c=sqlite3.connect(db,timeout=15)
    try:
        with c:
            yield c
    finally:
        c.close()

with connect() as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS account(id INTEGER PRIMARY KEY CHECK(id=1),hash TEXT,settings TEXT);
    CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,day TEXT,payload TEXT);
    CREATE INDEX IF NOT EXISTS timeline ON items(kind,day);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,expires REAL);
    """)

def values(x):
    return x.kind,x.day.isoformat(),x.model_dump_json()

def snapshot(c,compact=False):
    payload="json_remove(payload, '$.pictures')" if compact else "payload"
    return dict(settings=json.loads(c.execute("select settings from account").fetchone()[0]),
        items=[dict(json.loads(v),id=i) for i,v in c.execute(f"select id,{payload} from items order by day desc,id desc")])

def backup():
    path=copies/datetime.now().strftime("%Y%m%d-%H%M%S-%f.sqlite")
    with connect() as source:
        target=sqlite3.connect(path)
        try:
            source.backup(target)
        finally:
            target.close()
    return path.name
