"""Additive account namespace: public exploration endpoints are unchanged."""

import asyncio
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from starlette.concurrency import run_in_threadpool

from app.schemas.account import (AccountProgress, CircuitCreate, CircuitUpdate, LessonCompletion,
                                 Profile, ProfileUpdate, SavedCircuit)
from app.schemas.challenges import GradeRequest, GradeResponse
from app.services.accounts import AccountFailure, Identity
from app.services.challenge_catalog import CATALOG
from app.services.challenges import grade_submission
from app.services.qiskit_simulator import SimulationExecutionError

logger = logging.getLogger(__name__)

SAVED_CIRCUIT_SELECT = (
    "id,user_id,title,description,circuit_data,version,created_at,updated_at"
)


def failure(status, code, message):
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}},
                        headers={"Cache-Control": "no-store", **({"WWW-Authenticate": "Bearer"} if status == 401 else {})})


class AccountRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def bounded(request: Request):
            service = request.app.state.accounts
            if service.active >= 8:
                return failure(429, "account_busy", "Account service is busy. Retry shortly.")
            service.active += 1
            try:
                async with asyncio.timeout(5):
                    body = bytearray()
                    async for chunk in request.stream():
                        if len(body) + len(chunk) > 64 * 1024:
                            return failure(413, "request_too_large", "Keep account requests under 64 KiB.")
                        body.extend(chunk)
                    request._body = bytes(body)
                async with asyncio.timeout(25):
                    response = await handler(request)
                response.headers["Cache-Control"] = "no-store"
                return response
            except AccountFailure as exc:
                return failure(exc.status, exc.code, exc.message)
            except RequestValidationError:
                return failure(422, "invalid_account_request", "Check the record ID, title, version and canonical circuit fields. Owner IDs and scores are not accepted.")
            except ResponseValidationError:
                # Validation exceptions contain the offending database records.
                # Never print/return their repr(), errors(), or response body.
                logger.error("Account response schema validation failed")
                return failure(502, "invalid_account_response", "Account data does not match the required response schema. Ask the operator to check the account migration.")
            except TimeoutError:
                return failure(504, "account_timeout", "Account request timed out. Check saved records before retrying.")
            except Exception:
                logger.error("Account request failed unexpectedly")
                return failure(503, "account_unavailable", "Account storage is temporarily unavailable. Your local work is safe.")
            finally:
                service.active -= 1
        return bounded


router = APIRouter(prefix="/account", tags=["account"], route_class=AccountRoute)


async def identity(request: Request):
    return await request.app.state.accounts.identity(request.headers.get("Authorization"))


@router.get("/config")
async def config(request: Request):
    settings = request.app.state.accounts.settings
    return {"configured": settings.auth_ready, "storageConfigured": settings.ready,
            "url": settings.url if settings.auth_ready else None,
            "publishableKey": settings.publishable_key.get_secret_value() if settings.auth_ready else None}


@router.get("/profile", response_model=Profile)
async def profile(request: Request, user: Identity = Depends(identity)):
    service = request.app.state.accounts
    rows = await service.read("profiles", user)
    if not rows:
        await service.insert("profiles", user, {"display_name": ""}, conflict="id")
        rows = await service.read("profiles", user)
    return rows[0]


@router.patch("/profile", response_model=Profile)
async def update_profile(body: ProfileUpdate, request: Request, user: Identity = Depends(identity)):
    await profile(request, user)
    rows = await request.app.state.accounts.mutate("PATCH", "profiles", user, body=body.model_dump())
    return rows[0]


@router.get("/circuits", response_model=list[SavedCircuit])
async def circuits(request: Request, offset: int = Query(default=0, ge=0, le=100), user: Identity = Depends(identity)):
    return await request.app.state.accounts.read(
        "saved_circuits",
        user,
        params={
            "select": SAVED_CIRCUIT_SELECT,
            "order": "updated_at.desc,id.asc",
            "limit": 20,
            "offset": offset,
        },
    )


@router.get("/circuits/{record_id}", response_model=SavedCircuit)
async def circuit(record_id: UUID, request: Request, user: Identity = Depends(identity)):
    rows = await request.app.state.accounts.read(
        "saved_circuits",
        user,
        params={
            "select": SAVED_CIRCUIT_SELECT,
            "id": f"eq.{record_id}",
        },
    )
    if not rows:
        raise AccountFailure(404, "record_not_found", "Saved circuit not found in this account.")
    return rows[0]


@router.post("/circuits", response_model=SavedCircuit, status_code=201)
async def save_circuit(body: CircuitCreate, request: Request, user: Identity = Depends(identity)):
    await request.app.state.accounts.insert("saved_circuits", user,
        {**body.model_dump(mode="json", exclude={"circuit_data"}), "circuit_data": body.circuit_data.model_dump(mode="json", by_alias=True)}, conflict="id")
    saved = await circuit(body.id, request, user)
    if saved["title"] != body.title or saved["description"] != body.description or saved["circuit_data"] != body.circuit_data.model_dump(mode="json", by_alias=True):
        raise AccountFailure(409, "save_conflict", "This save ID already belongs to another version. Reload your library.")
    return saved


@router.patch("/circuits/{record_id}", response_model=SavedCircuit)
async def update_circuit(record_id: UUID, body: CircuitUpdate, request: Request, user: Identity = Depends(identity)):
    await circuit(record_id, request, user)
    rows = await request.app.state.accounts.mutate("PATCH", "saved_circuits", user,
        params={
            "select": SAVED_CIRCUIT_SELECT,
            "id": f"eq.{record_id}",
            "version": f"eq.{body.version}",
        },
        body={"title": body.title, "description": body.description,
              "circuit_data": body.circuit_data.model_dump(mode="json", by_alias=True)})
    if not rows:
        raise AccountFailure(409, "save_conflict", "This circuit changed in another tab. Reload it or save a new copy; your draft is safe.")
    return rows[0]


@router.delete("/circuits/{record_id}", status_code=204)
async def delete_circuit(record_id: UUID, request: Request, version: int = Query(ge=1, le=2147483646), user: Identity = Depends(identity)):
    await circuit(record_id, request, user)
    rows = await request.app.state.accounts.mutate("DELETE", "saved_circuits", user, params={"id": f"eq.{record_id}", "version": f"eq.{version}"})
    if not rows:
        raise AccountFailure(409, "save_conflict", "This circuit changed. Reload your library before deleting it.")
    return Response(status_code=204)


@router.get("/progress", response_model=AccountProgress)
async def progress(request: Request, user: Identity = Depends(identity)):
    service = request.app.state.accounts
    lessons, attempts = await asyncio.gather(
        service.read("lesson_progress", user, params={"select": "lesson_id,completed_at,source", "limit": 4}),
        service.read("challenge_progress", user, params={"select": "submission_id,challenge_id,score,target_achieved,created_at", "order": "created_at.desc", "limit": 100}),
    )
    return {"lessons": lessons, "attempts": attempts}


@router.post("/progress/lessons", status_code=204)
async def complete_lesson(body: LessonCompletion, request: Request, user: Identity = Depends(identity)):
    # Lesson checks remain client-side, as before. Explicitly labelled self-reported;
    # never promoted to a server-graded score. Existing completion rules are unchanged.
    await request.app.state.accounts.insert("lesson_progress", user, {"lesson_id": body.lesson_id}, conflict="user_id,lesson_id")
    return Response(status_code=204)


@router.post("/progress/challenges", response_model=GradeResponse)
async def save_attempt(body: GradeRequest, request: Request, user: Identity = Depends(identity)):
    if body.challenge_id not in CATALOG:
        raise AccountFailure(404, "challenge_not_found", "Challenge not found.")
    if not request.app.state.accounts.settings.ready:
        raise AccountFailure(503, "account_not_configured", "Account storage is not configured.")
    try:
        grade = await run_in_threadpool(grade_submission, body)
    except SimulationExecutionError:
        raise AccountFailure(503, "grading_unavailable", "Unable to verify this attempt. No account progress was saved.") from None
    service = request.app.state.accounts
    rows = await service.insert("challenge_progress", user, {"submission_id": body.submission_id,
        "challenge_id": body.challenge_id, "score": grade.score, "target_achieved": grade.valid and grade.target_achieved,
        "circuit_data": body.circuit.model_dump(mode="json", by_alias=True), "circuit_digest": grade.circuit_digest},
        conflict="user_id,submission_id")
    if not rows:
        existing = await service.read("challenge_progress", user, params={"submission_id": f"eq.{body.submission_id}", "select": "challenge_id,circuit_digest"})
        if not existing or existing[0]["challenge_id"] != body.challenge_id or existing[0]["circuit_digest"] != grade.circuit_digest:
            raise AccountFailure(409, "save_conflict", "This attempt ID was already saved with different evidence.")
    return grade
