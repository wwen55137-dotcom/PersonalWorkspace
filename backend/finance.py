import base64,csv,io,json,zipfile
from datetime import datetime
from fastapi import APIRouter,Response,HTTPException
from pydantic import BaseModel
from openpyxl import load_workbook,Workbook
import xlrd
from .database import connect,backup
from .ledger import Entry,require,load,put,project,accrue,validate,replace

router=APIRouter(prefix="/finance")

def signature(x):
    return (x.at,x.type,x.account,x.amount,x.partner.strip(),x.target,x.original)

@router.get("")
def state():
    with connect() as c:
        c.execute("begin immediate")
        clock=datetime.now().replace(microsecond=0)
        entries=accrue(c,load(c),clock)
        return dict(entries=[x.model_dump(exclude={"receipt"})|{"attached":bool(x.receipt)} for x in entries],**project(entries,clock.isoformat()))

@router.get("/receipt/{key}")
def receipt(key:str):
    with connect() as c:
        r=c.execute("select payload from finance where id=?",(key,)).fetchone()
        require(r,"凭证不存在")
        return json.loads(r[0])["receipt"]

@router.post("/save")
def save(x:Entry,keep:bool=False):
    with connect() as c:
        c.execute("begin immediate")
        old=c.execute("select payload from finance where id=?",(x.id,)).fetchone()
        if old:
            prev=Entry.model_validate_json(old[0])
            require(x.kind==prev.kind,"类型冲突")
            if keep: x.receipt=prev.receipt
            if prev.repeat!="不重复" and prev.cursor>1:
                require(prev.at==x.at and x.repeat in (prev.repeat,"不重复"),"已生成流水，请先停止重复，再另建规则")
                x.cursor=prev.cursor
        put(c,x)
        validate(load(c))
        return x.id

@router.post("/delete/{key}")
def remove(key:str):
    with connect() as c:
        c.execute("begin immediate")
        c.execute("delete from finance where id=?",(key,))
        validate(load(c))

@router.post("/batch")
def batch(rows:list[Entry]):
    with connect() as c:
        c.execute("begin immediate")
        current=load(c)
        seen={signature(x) for x in current if x.kind=="bill"}
        external={x.external for x in current if x.external}
        ids={x.id for x in current}
        for i,x in enumerate(rows,1):
            require(x.kind=="bill" and x.id not in ids and signature(x) not in seen and not (x.external and x.external in external),f"第 {i} 笔疑似重复或类型无效，整批未导入")
            ids.add(x.id)
            seen.add(signature(x))
            if x.external: external.add(x.external)
        validate(current+rows)
        for x in rows: put(c,x)
        return len(rows)

@router.get("/archive")
def archive():
    with connect() as c:
        return load(c)

@router.post("/restore")
def recover(entries:list[Entry]):
    with connect() as c:
        c.execute("begin immediate")
        backup()
        replace(c,entries)

def grids(raw,ext):
    if ext=="csv":
        for encoding in ["utf-8-sig","gb18030","utf-16"]:
            try:
                s=raw.decode(encoding)
                break
            except UnicodeError: pass
        else: raise ValueError()
        return {"CSV":list(csv.reader(io.StringIO(s),delimiter="\t" if s.count("\t")>s.count(",") else ","))}
    if ext=="xls":
        wb=xlrd.open_workbook(file_contents=raw)
        def value(cell):
            if cell.ctype==xlrd.XL_CELL_DATE: return xlrd.xldate_as_datetime(cell.value,wb.datemode)
            return cell.value
        return {s.name:[[value(v) for v in s.row(i)] for i in range(s.nrows)] for s in wb.sheets()}
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        require(sum(f.file_size for f in z.infolist())<64000000,"解压后文件过大")
    wb=load_workbook(io.BytesIO(raw),read_only=True,data_only=True,keep_links=False)
    result={}
    for sheet in wb:
        require((sheet.max_column or 0)<=256 and (sheet.max_row or 0)<=50000,"工作表过大，请分批导入")
        result[sheet.title]=list(sheet.values)
    wb.close()
    return result

@router.post("/parse")
def parse(data:dict):
    try:
        require(len(data["file"])<=24000000,"文件过大，请分批导入")
        sheets=grids(base64.b64decode(data["file"],validate=True),data["ext"])
        return {name:[["" if v is None else str(v).strip() for v in row] for row in rows] for name,rows in sheets.items()}
    except HTTPException: raise
    except Exception: raise HTTPException(422,"文件无法解析，请先解压、解除加密或另存为 UTF-8 CSV")

@router.post("/excel")
def excel(rows:list[list[str]]):
    wb=Workbook()
    for row in rows:
        wb.active.append(row)
        for cell in wb[wb.active.title][wb.active.max_row]:
            cell.data_type="s"
    buf=io.BytesIO()
    wb.save(buf)
    return Response(buf.getvalue(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
