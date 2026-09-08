"""Personal-data envelopes reuse the single canonical circuit contract."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import Field, StrictInt, field_validator

from app.schemas.simulation import RequestModel, ResponseModel, SimulationRequest
from app.schemas.tutor import LessonId


class ProfileUpdate(RequestModel):
    display_name: str = Field(max_length=80)


class Profile(ResponseModel):
    id: UUID
    display_name: str = ""
    username: str | None = None
    avatar_url: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

    @field_validator("display_name", mode="before")
    @classmethod
    def blank_legacy_display_name(cls, value):
        # Legacy profiles can store NULL. The public API represents an unset
        # display name as an empty string; never invent a name or timestamp.
        return "" if value is None else value

class CircuitSave(RequestModel):
    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    circuit_data: SimulationRequest

    @field_validator("title")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("A circuit title is required.")
        return value.strip()


class CircuitCreate(CircuitSave):
    # Idempotent retry ID, NOT an owner ID. Ownership always comes from Auth.
    id: UUID


class CircuitUpdate(CircuitSave):
    version: Annotated[StrictInt, Field(ge=1, le=2147483646)]


class SavedCircuit(ResponseModel):
    id: UUID
    user_id: UUID
    title: str
    description: str
    circuit_data: SimulationRequest
    version: int
    created_at: datetime
    updated_at: datetime


class LessonCompletion(RequestModel):
    lesson_id: LessonId


class LessonProgress(ResponseModel):
    lesson_id: LessonId
    completed_at: datetime
    source: str


class ChallengeAttempt(ResponseModel):
    submission_id: str
    challenge_id: str
    score: int
    target_achieved: bool
    created_at: datetime


class AccountProgress(ResponseModel):
    lessons: list[LessonProgress]
    attempts: list[ChallengeAttempt]
