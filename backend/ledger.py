"""CNY ledger. Positive account balance is money owned, negative is owed."""
from collections import Counter
from datetime import datetime, date, timedelta
from typing import Literal
from uuid import uuid4
from calendar import monthrange
import re
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from .database import connect,backup

class Entry(BaseModel):
    model_config=ConfigDict(extra="forbid",str_max_length=6000000)
    id:str=Field(default_factory=lambda:uuid4().hex,pattern="^[a-zA-Z0-9_-]{1,80}$")
    kind:Literal["account","category","bill","budget","goal","saving"]
    name:str=""
    type:str=""
    currency:Literal["CNY"]="CNY"
    amount:int=Field(default=0,strict=True,ge=-10**13,le=10**13)
    plan:int=Field(default=0,strict=True,ge=0,le=10**13)
    debt:bool=False
    due:int=Field(default=0,ge=0,le=31)
    account:str=""
    target:str=""
    category:str=""
    original:str=""
    at:str=""
    until:str=""
    note:str=""
    tags:str=""
    partner:str=""
    icon:str="●"
    color:str=Field(default="#5266d7",pattern="^#[0-9a-fA-F]{6}$")
    receipt:str=""
    repeat:Literal["不重复","每天","每周","每月","每年"]="不重复"
    calendar:bool=False
    external:str=""
    cursor:int=Field(default=1,ge=1,le=1000000)

def require(ok,msg):
    if not ok:
        raise HTTPException(422,msg)

def migration():
    with connect() as c:
        c.execute("begin immediate")
        if c.execute("pragma user_version").fetchone()[0]>=1:
            return
        if c.execute("select 1 from account").fetchone(): backup()
        c.execute("create table finance(id text primary key,kind text,at text,currency text,amount integer,payload text)")
        c.execute("create index finance_timeline on finance(kind,at)")
        for typ,labels,icons in [
            ("支出","餐饮美食 日常购物 交通出行 房租水电 学习教育 数码电子 娱乐休闲 服饰美妆 医疗健康 人情往来 旅游出行 软件订阅 其他支出","🍚 🛒 🚇 🏠 📚 💻 🎬 👕 🩺 🎁 ✈️ 📱 📦"),
            ("收入","工资收入 研究生补贴 奖学金 助教津贴 实习收入 兼职收入 家庭支持 投资收益 其他收入","💼 🎓 🏅 📖 🏢 ⏱ 🏡 📈 💰")]:
            for i,name in enumerate(labels.split()):
                put(c,Entry(kind="category",type=typ,name=name,icon=icons.split()[i],color=["#5271d8","#139780","#df8b37","#9965d9","#cc5682"][i%5]))
        c.execute("pragma user_version=1")

def put(c,x):
    c.execute("insert or replace into finance values(?,?,?,?,?,?)",(x.id,x.kind,x.at,x.currency,x.amount,x.model_dump_json()))

def load(c):
    return [Entry.model_validate_json(s) for s, in c.execute("select payload from finance order by at desc,rowid desc")]

def checkdate(v,time=False):
    try:
        d=datetime.strptime(v,"%Y-%m-%dT%H:%M:%S" if time else "%Y-%m-%d")
        require(1900<=d.year<=2200 and (d.isoformat() if time else d.date().isoformat())==v,"日期格式错误")
    except ValueError:
        raise HTTPException(422,"请检查交易日期和时间")

def validate(entries):
    index={x.id:x for x in entries}
    require(len(entries)==len(index),"编号重复")
    names=set()
    refunds=Counter()
    saved=Counter()
    budgets=set()
    def link(key,kind):
        require(key in index and index[key].kind==kind,"关联记录不存在或仍被引用，请先处理关联流水")
        return index[key]
    for x in entries:
        if x.kind in ("account","category","goal"):
            key=(x.kind,x.name.strip())
            require(0<len(key[1])<=80 and key not in names,"名称不能为空或重复")
            names.add(key)
        if x.kind=="category":
            require(x.type in ("收入","支出"),"无效分类")
        if x.kind=="goal":
            checkdate(x.until)
            require(x.amount>0,"目标金额需为正")
            if x.account: link(x.account,"account")
        if x.kind=="saving":
            link(x.target,"goal")
            checkdate(x.at)
            require(x.at<=date.today().isoformat() and x.amount,"请检查储蓄日期和金额")
            saved[x.target]+=x.amount
        if x.kind=="budget":
            checkdate(x.at)
            checkdate(x.until)
            key=(x.at,x.until,x.category)
            require(key not in budgets and x.at<=x.until and x.amount>0,"预算重复、金额无效或日期顺序错误")
            budgets.add(key)
            if x.category: require(link(x.category,"category").type=="支出","请选择支出分类")
        if x.kind!="bill": continue
        checkdate(x.at,True)
        if x.repeat!="不重复":
            require(x.cursor<=50000 and (x.repeat not in ("每月","每年") or x.cursor<=6000 and (x.repeat!="每年" or x.cursor<=500)),"重复日期超出范围")
            if x.repeat=="每天": require((date.today()-date.fromisoformat(x.at[:10])).days<49999,"重复跨度过长")
        require(x.type in ("收入","支出","转账","退款","调整") and (x.amount>0 or x.type=="调整" and x.amount!=0),"金额或交易类型无效")
        link(x.account,"account")
        if x.type=="转账":
            link(x.target,"account")
            require(x.account!=x.target,"转入和转出账户不能相同")
        if x.type in ("收入","支出"):
            require(link(x.category,"category").type==x.type,"收支分类不匹配")
        if x.type=="退款":
            orig=link(x.original,"bill")
            require(orig.type=="支出" and orig.at<=x.at and x.repeat=="不重复","退款须关联更早的支出，不能重复")
            refunds[orig.id]+=x.amount
            require(refunds[orig.id]<=orig.amount,"累计退款超过原支出")
        if x.receipt:
            require(re.fullmatch(r"data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*",x.receipt),"仅支持 PNG、JPEG、WebP")
    require(all(v>=0 for v in saved.values()),"取出金额超过已储蓄金额")
    require(sum(abs(x.amount) for x in entries)<2**52,"超过安全汇总范围")

def project(entries,clock):
    validate(entries)
    balances={x.id:(-x.amount if x.debt else x.amount) for x in entries if x.kind=="account"}
    bills=[x for x in entries if x.kind=="bill" and x.at<=clock]
    refunds=Counter()
    for x in bills:
        if x.type=="退款": refunds[x.original]+=x.amount
        balances[x.account]+=(-1 if x.type in ("转账","支出") else 1)*x.amount
        if x.type=="转账": balances[x.target]+=x.amount
    costs={x.id:x.amount-refunds[x.id] for x in bills if x.type=="支出"}
    used={p.id:sum(costs[x.id] for x in bills if x.id in costs and p.at<=x.at[:10]<=p.until and (not p.category or p.category==x.category)) for p in entries if p.kind=="budget"}
    return dict(balances=balances,costs=costs,used=used,clock=clock)

def occurrence(x):
    t=datetime.fromisoformat(x.at)
    if x.repeat in ("每天","每周"):
        return t+timedelta(days=x.cursor*(7 if x.repeat=="每周" else 1))
    y,m=divmod(t.month-1+x.cursor*(12 if x.repeat=="每年" else 1),12)
    return t.replace(year=t.year+y,month=m+1,day=min(t.day,monthrange(t.year+y,m+1)[1]))

def accrue(c,entries,clock):
    extra=[]
    for x in entries:
        if x.kind!="bill" or x.repeat=="不重复": continue
        before=x.cursor
        while (t:=occurrence(x))<=clock:
            extra.append(x.model_copy(update=dict(id=uuid4().hex,at=t.isoformat(),repeat="不重复",receipt="",calendar=False,external="",cursor=1)))
            x.cursor+=1
            require(len(extra)<=50000,"重复周期过长，请缩短范围")
        if x.cursor!=before: put(c,x)
    for x in extra: put(c,x)
    return entries+extra

def replace(c,records):
    validate(records)
    c.execute("delete from finance")
    for x in records: put(c,x)

