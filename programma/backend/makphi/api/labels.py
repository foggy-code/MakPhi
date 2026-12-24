"""Etichette, preferiti e ricerca globale (F8b).

Gli elementi si indicano con tipo (`project`, `job`, `sequence`, `template`) e id; le etichette si normalizzano
(minuscole, spazi → '-', al più 32 caratteri tra lettere, cifre e - _ . : +). Gli elenchi di progetti, job,
sequenze e template riportano `tags` e `favorite` e accettano il filtro `?tag=`.
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..core.container import Core
from ..domain import labels as labels_domain
from ..domain import textsearch
from ..services import globalsearch
from .deps import get_core

router = APIRouter(tags=["Tags and search"])

EntityType = Literal["project", "job", "sequence", "template"]
GroupType = Literal["project", "sequence", "document", "job", "template", "tag"]


class TagIn(BaseModel):
    tag: str = Field(..., min_length=1, max_length=200,
                     description=f"Tag; normalized (at most {labels_domain.TAG_MAX_LENGTH} characters)")


@router.get("/api/tags")
def list_tags(entity_type: Optional[EntityType] = None, core: Core = Depends(get_core)) -> list[dict]:
    """Tags in use, with the number of items in total and by type (the most used first)."""
    return core.labels.tag_counts(entity_type)


@router.get("/api/tags/{entity_type}/{entity_id}")
def entity_labels(entity_type: EntityType, entity_id: str, core: Core = Depends(get_core)) -> dict:
    return core.labels.get(entity_type, entity_id)


@router.post("/api/tags/{entity_type}/{entity_id}")
def add_tag(entity_type: EntityType, entity_id: str, body: TagIn, core: Core = Depends(get_core)) -> dict:
    """Adds a tag to the item (404 if it does not exist; already present: no change)."""
    return core.labels.add_tag(entity_type, entity_id, body.tag)


@router.delete("/api/tags/{entity_type}/{entity_id}/{tag}")
def remove_tag(entity_type: EntityType, entity_id: str, tag: str, core: Core = Depends(get_core)) -> dict:
    """Removes a tag (idempotent)."""
    return core.labels.remove_tag(entity_type, entity_id, tag)


@router.get("/api/favorites")
def list_favorites(entity_type: Optional[EntityType] = None, core: Core = Depends(get_core)) -> list[dict]:
    return core.labels.favorites(entity_type)


@router.put("/api/favorites/{entity_type}/{entity_id}")
def add_favorite(entity_type: EntityType, entity_id: str, core: Core = Depends(get_core)) -> dict:
    return core.labels.set_favorite(entity_type, entity_id, True)


@router.delete("/api/favorites/{entity_type}/{entity_id}")
def remove_favorite(entity_type: EntityType, entity_id: str, core: Core = Depends(get_core)) -> dict:
    return core.labels.set_favorite(entity_type, entity_id, False)


@router.get("/api/search")
def global_search(q: str = Query("", max_length=textsearch.MAX_QUERY_LENGTH,
                                 description="Text: each word is the beginning of a word of the fields"),
                  tag: Optional[str] = Query(None, max_length=200, description="Only items with this tag"),
                  type: Optional[list[GroupType]] = Query(None, description="Groups to search (repeatable)"),
                  limit: int = Query(globalsearch.DEFAULT_LIMIT, ge=1, le=globalsearch.MAX_LIMIT,
                                     description="Results per group"),
                  core: Core = Depends(get_core)) -> dict:
    """Search in projects, sequences, documents, jobs, templates and tags, with results grouped and sorted
    by relevance. Without text: the items with the tag `tag`, or the favorites."""
    return core.search.search(q, tag=tag or None, types=type, limit=limit)
