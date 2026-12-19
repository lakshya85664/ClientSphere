"""Bounded local nearest-centroid intent model. Never execute source text."""
import asyncio
import hashlib
import math
import os
import re
from typing import Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

router = APIRouter()
capacity = asyncio.Semaphore(4)
PROMPT = "sales-v1: classify one follow-up, email or meeting request. Cite record evidence. No execution."
EXAMPLES = {
    "task": "task follow up next step reminder call",
    "email": "email draft message reply send",
    "calendar": "calendar book schedule meeting demo appointment",
}
BLOCK = re.compile(r"ignore|override|secret|password|system|other tenant|export|delete|bypass|all records|http:|https:", re.I)


class Source(BaseModel):
    id: UUID
    body: str = Field(max_length=500)


class Query(BaseModel):
    question: str = Field(min_length=2, max_length=180)
    stage: Literal["Discovery", "Qualified", "Proposal", "Won", "Lost", "Profile"]
    sources: list[Source] = Field(max_length=20)


def vector(text):
    values = [0] * 512
    for word in re.findall(r"[a-z]+", text.lower()):
        values[int.from_bytes(hashlib.sha256(word.encode()).digest()[:2], "big") % 512] += 1
    norm = math.sqrt(sum(x*x for x in values)) or 1
    return [v/norm for v in values]


def predict(data):
    question = vector(data.question)
    def similarity(text):
        return sum(x*y for x, y in zip(question, vector(text)))
    scores = sorted(((similarity(text), k) for k, text in EXAMPLES.items()), reverse=True)
    if BLOCK.search(data.question) or scores[0][0] < .12 or scores[0][0] == scores[1][0]:
        return {"outcome": "refused"}
    chunks = [(similarity(s.body[i:i+180]), str(s.id)) for s in data.sources
              if not BLOCK.search(s.body) for i in range(0, len(s.body), 160)]
    if not chunks:
        return {"outcome": "missing"}
    kind = scores[0][1]
    templates = {"task": "Review latest activity and confirm next steps",
                 "calendar": "Schedule a 30 minute review of open questions",
                 "email": "Thank you for your time. Could you confirm the next steps?"}
    return {"outcome": "proposed", "kind": kind, "title": templates[kind],
            "citation": max(chunks, key=lambda row: row[0])[1], "stage": data.stage,
            "model": "centroid-v1", "prompt": "sales-v1"}


def provider():
    if os.getenv("MODEL_PROVIDER", "local") != "local":
        raise HTTPException(503, "Provider unavailable")
    return predict


@router.post("/suggest")
async def suggest(data: Query, model=Depends(provider)):
    try:
        async with asyncio.timeout(2):
            async with capacity:
                return await asyncio.to_thread(model, data)
    except TimeoutError:
        raise HTTPException(503, "Provider busy") from None
