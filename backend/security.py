import hashlib,secrets,time
from fastapi import HTTPException,Request
from .database import connect

def digest(password,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+":"+hashlib.scrypt(password.encode(),salt=bytes.fromhex(salt),n=32768,r=8,p=3,maxmem=67108864).hex()

def verify(password,saved):
    if not secrets.compare_digest(saved,digest(password,saved.split(":")[0])):
        raise HTTPException(403,"密码不正确")

def key(token):
    return hashlib.sha256(token.encode()).hexdigest()

def session(request:Request):
    token=key(request.cookies.get("pw",""))
    with connect() as c:
        if not c.execute("select 1 from sessions where token=? and expires>?",(token,time.time())).fetchone():
            raise HTTPException(401,"请重新登录")
    return token
