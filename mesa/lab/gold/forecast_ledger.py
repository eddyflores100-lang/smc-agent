"""Prospective paper predictions; hash chain requires external head pinning."""
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import sqlite3
import time

GENESIS = "0" * 64


def _digest(previous, event):
    return hashlib.sha256((previous+json.dumps(event,sort_keys=True,
                            separators=(",",":"),allow_nan=False)).encode()).hexdigest()


class Ledger:
    def __init__(self, file):
        file = Path(file)
        file.touch(mode=0o600, exist_ok=True)
        self.db = sqlite3.connect(file)
        self.db.execute("CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, payload TEXT NOT NULL, digest TEXT NOT NULL)")

    def _read(self, pinned=None):
        forecasts = {}
        outcomes = {}
        previous = GENESIS
        saw_pin = pinned == GENESIS
        for seq, (number, payload, digest) in enumerate(self.db.execute(
                "SELECT seq,payload,digest FROM events ORDER BY seq"), 1):
            event = json.loads(payload)
            if number != seq or _digest(previous,event) != digest:
                raise ValueError("Invalid ledger chain")
            previous = digest
            saw_pin |= pinned == digest
            key = tuple(event["key"])
            if event["kind"]=="forecast":
                forecasts[key] = event
            else:
                outcomes[key] = event
        if pinned is not None and not saw_pin:
            raise ValueError("External checkpoint missing")
        return previous, forecasts, outcomes

    def _append(self, event, head):
        digest = _digest(head,event)
        self.db.execute("INSERT INTO events(payload,digest) VALUES (?,?)",
                        (json.dumps(event,allow_nan=False),digest))
        return digest

    def record(self, model, horizon, entry, probability, *, data_through, acted):
        now = int(time.time())
        if (not isinstance(model,str) or not model or horizon not in (1,4)
                or type(entry) is not int or entry%(3600*horizon)
                or type(data_through) is not int or data_through>now or not now<entry
                or not math.isfinite(probability) or not 0<=probability<=1
                or type(acted) is not bool):
            raise ValueError("Invalid or nonprospective forecast")
        key = [model,horizon,entry]
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            head, forecasts, _ = self._read()
            if tuple(key) in forecasts:
                raise ValueError("Duplicate forecast")
            return self._append(dict(kind="forecast",key=key,recorded=now,
                data_through=data_through,probability=probability,acted=acted),head)

    def settle(self, model, horizon, entry, open_mid, close_mid, *, source):
        if (type(entry) is not int or horizon not in (1,4)
                or not isinstance(source,str) or not source.strip()
                or any(not math.isfinite(x) or x<=0 for x in (open_mid,close_mid))
                or entry+3600*horizon>time.time()):
            raise ValueError("Invalid settlement or window still open")
        key = [model,horizon,entry]
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            head, forecasts, outcomes = self._read()
            if tuple(key) not in forecasts or tuple(key) in outcomes:
                raise ValueError("No open forecast")
            return self._append(dict(kind="settlement",key=key,recorded=int(time.time()),
                 source=source,open_mid=open_mid,close_mid=close_mid),head)

    def report(self, pinned_head=None):
        head, forecasts, outcomes = self._read(pinned_head)
        result = {}
        for model,horizon in sorted({key[:2] for key in forecasts}):
            keys=[k for k in forecasts if k[:2]==(model,horizon)]
            pairs=[(forecasts[k],outcomes[k]) for k in keys if k in outcomes]
            vals=[(f["probability"],int(o["close_mid"]>o["open_mid"]),f["acted"]) for f,o in pairs]
            acts=[((p>.5)==y) for p,y,a in vals if a]
            bins=[]
            for i in range(10):
                values=[(p,y) for p,y,a in vals if min(9,int(p*10))==i]
                if values:
                    count=len(values)
                    bins.append(dict(bin=i,n=count,mean_forecast=sum(p for p,_ in values)/count,
                                     observed_up_fraction=sum(y for _,y in values)/count))
            n=len(vals)
            result.setdefault(model,{})[f"H{horizon}"] = dict(total=len(keys),settled=n,
                signals=len(acts),accuracy=sum(acts)/len(acts) if acts else None,
                coverage=len(acts)/n if n else None,calibration=bins,
                brier=sum((p-y)**2 for p,y,_ in vals)/n if n else None)
        return dict(head=head,external_checkpoint_verified=pinned_head is not None,scores=result)
