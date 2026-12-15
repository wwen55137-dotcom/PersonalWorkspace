"""Run from the project root. Uses only a fresh temporary database."""
from pathlib import Path
import sys,os,tempfile,unittest
from datetime import date,timedelta
from fastapi import HTTPException
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
folder=tempfile.TemporaryDirectory()
os.environ["PW_HOME"]=folder.name
from backend import ledger as l,finance as api
from backend.database import connect
from backend.ledger import Entry as E

with connect() as c:
    c.execute("insert into account values(1,'test','{}')")
    c.execute("insert into items(kind,day,payload) values('work','2026-01-01','{}')")
l.migration()
l.migration()

class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.cash=E(kind='account',amount=10000,name='A')
        self.card=E(kind='account',amount=2000,name='B',debt=True)
        self.cat=E(kind='category',name='餐饮',type='支出')
        self.cost=E(kind='bill',type='支出',category=self.cat.id,account=self.card.id,amount=1001,at='2025-03-01T09:10:00')
        self.budget=E(kind='budget',at='2025-03-01',until='2025-03-31',amount=1000,category=self.cat.id)
        with connect() as c:l.replace(c,[self.cash,self.card,self.cat,self.cost,self.budget])

    def bill(self,typ,n,**opts):
        return E(kind='bill',type=typ,amount=n,account=self.cash.id,at='2025-04-01T10:00:00',**opts)

    def test_migration(self):
        with connect() as c:
            self.assertEqual(c.execute('select count(*) from items').fetchone()[0],1)
            self.assertEqual(c.execute('pragma user_version').fetchone()[0],1)

    def test_transfer(self):
        x=self.bill('转账',3000,target=self.card.id)
        api.save(x)
        data=api.state()
        self.assertEqual(data['balances'],{self.cash.id:7000,self.card.id:-1})
        self.assertEqual(sum(data['costs'].values()),1001)
        api.save(x.model_copy(update={'amount':2000}))
        self.assertEqual(api.state()['balances'][self.card.id],-1001)
        api.remove(x.id)
        self.assertEqual(api.state()['balances'][self.cash.id],10000)
        with self.assertRaises(HTTPException):api.save(self.bill('转账',3,target=self.cash.id))

    def test_budget_and_refunds(self):
        refund=self.bill('退款',201,original=self.cost.id)
        api.save(refund)
        self.assertEqual(api.state()['used'][self.budget.id],800)
        self.assertEqual(api.state()['balances'][self.cash.id],10201)
        with self.assertRaises(HTTPException):api.save(self.bill('退款',801,original=self.cost.id))
        with self.assertRaises(HTTPException):api.remove(self.cost.id)
        api.save(self.bill('退款',800,original=self.cost.id))
        self.assertEqual(api.state()['used'][self.budget.id],0)
        api.remove(refund.id)
        self.assertEqual(api.state()['used'][self.budget.id],201)

    def test_duplicates_and_rollback(self):
        x=self.bill('调整',101,external='X')
        api.batch([x])
        with self.assertRaises(HTTPException):api.batch([self.bill('调整',1),self.bill('调整',101)])
        with self.assertRaises(HTTPException):api.batch([self.bill('调整',4,external='X')])
        self.assertEqual(api.state()['balances'][self.cash.id],10101)

    def test_recurring(self):
        d=(date.today()-timedelta(days=2)).isoformat()
        x=self.bill('调整',1,repeat='每天')
        x.at=d+'T00:00:00'
        api.save(x)
        for _ in range(2):self.assertEqual(api.state()['balances'][self.cash.id],10003)
        x.at='2024-01-31T00:00:00'
        x.repeat='每月'
        self.assertEqual(l.occurrence(x).day,29)

    def test_restore(self):
        saved=api.archive()
        api.save(self.bill('调整',12))
        api.recover(saved)
        self.assertEqual(api.state()['balances'][self.cash.id],10000)

if __name__=='__main__':unittest.main()
