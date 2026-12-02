from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..audit import log_action
from ..database import get_db
from ..deps import require_permission
from ..models import KnowledgeDocument, User
from ..services.rag import SUGGESTIONS, answer_question

router = APIRouter(prefix="/assistant", tags=["Asistente documental"])


class Question(BaseModel):
    question: str = Field(min_length=3, max_length=800)
    language: Literal["es", "en"] = "es"
    channel: Literal["text", "voice"] = "text"


@router.post("/query")
def query(
    payload: Question,
    request: Request,
    user: User = Depends(require_permission("assistant", "read")),
    db: Session = Depends(get_db),
):
    try:
        result = answer_question(db, user, payload.question, language=payload.language)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    action_names = ",".join(a.get("type", "") for a in result.get("actions", []))
    action_note = f" [actions: {action_names}]" if action_names else ""
    log_action(
        db,
        user=user,
        action="consulta_voz" if payload.channel == "voice" else "consulta_asistente",
        module="assistant",
        entity="consulta",
        detail=f"[{payload.language}/{payload.channel}]{action_note} {payload.question[:160]}",
        request=request,
    )
    db.commit()
    return result


@router.get("/documents")
def documents(
    user: User = Depends(require_permission("assistant", "read")),
    db: Session = Depends(get_db),
):
    docs = db.query(KnowledgeDocument).order_by(KnowledgeDocument.title).all()
    return [
        {
            "id": d.id,
            "title": d.title,
            "source": d.source,
            "url": d.url,
            "year": d.year,
            "tags": d.tags.split(",") if d.tags else [],
        }
        for d in docs
    ]


@router.get("/suggestions")
def suggestions(
    lang: Literal["es", "en"] = "es",
    user: User = Depends(require_permission("assistant", "read")),
):
    return {"language": lang, "suggestions": SUGGESTIONS[lang]}
