import csv
import io
import re
import os
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from typing import Literal

app = FastAPI(title="ClientSphere Intelligence", version="1.0")
bonus = min(60, max(0, int(os.getenv("BUSINESS_BONUS", "30"))))


class Upload(BaseModel):
    csv_text: str = Field(min_length=1, max_length=100000)


class Deal(BaseModel):
    amount: int = Field(ge=0)
    stage: Literal["Discovery", "Qualified", "Proposal", "Won", "Lost"]
    days: float = Field(ge=0)
    weight: int | None = Field(default=None, ge=0, le=100)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/preview")
def preview(data: Upload):
    reader = csv.DictReader(io.StringIO(data.csv_text.lstrip("\ufeff")), strict=True)
    seen, rows = set(), []
    try:
        if reader.fieldnames != ["name", "email"]:
            raise HTTPException(422, "Expected name,email")
        for row in reader:
            if len(rows) >= 250:
                raise HTTPException(422, "Maximum 250 rows")
            name = (row.get("name") or "").strip()
            email = (row.get("email") or "").strip().lower()
            valid = (None not in row and 0 < len(name) <= 100 and name[0] not in "=+-@"
                     and len(email) <= 200 and re.fullmatch(r"[a-z0-9_][a-z0-9._+%-]*@[a-z0-9.-]+\.[a-z]{2,}", email))
            status = "invalid" if not valid else "duplicate" if email in seen else "ready"
            if valid:
                seen.add(email)
            business = email.partition("@")[2] not in {"gmail.com", "outlook.com", "yahoo.com"}
            rows.append(dict(name=name, email=email, status=status,
                             score=40 + bonus * business if valid else 0))
    except csv.Error:
        raise HTTPException(422, "Malformed CSV") from None
    if not rows:
        raise HTTPException(422, "No rows")
    return rows


@app.post("/forecast")
def forecast(deals: list[Deal]):
    weights = {"Discovery": .2, "Qualified": .5, "Proposal": .8}
    active = [d for d in deals if d.stage in weights]
    closed = [d for d in deals if d.stage not in weights]
    wins = [d for d in closed if d.stage == "Won"]
    rate = len(wins) / len(closed) if closed else None
    cycle = sum(max(1, d.days) for d in closed) / len(closed) if closed else None
    volume = sum(d.amount for d in active)
    return dict(open=volume, weighted=round(sum(d.amount * (d.weight/100 if d.weight is not None else weights[d.stage]) for d in active)),
                conversion=rate, velocity=round(volume * rate / cycle) if cycle else None,
                won=sum(d.amount for d in wins))

from copilot import router
app.include_router(router)
