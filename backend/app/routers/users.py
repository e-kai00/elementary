from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Response

from app.auth import get_current_user_id
from app.services.users import delete_user, get_or_create_user

router = APIRouter()


@router.delete("/api/me", status_code=204)
def delete_me(user_id: Annotated[str, Depends(get_current_user_id)]) -> Response:
    delete_user(user_id)
    return Response(status_code=204)


@router.get("/api/me")
def me(
    user_id: Annotated[str, Depends(get_current_user_id)],
) -> dict[str, UUID | str | datetime | None]:
    user = get_or_create_user(user_id)
    return {
        "id": user.id,
        "username": user.username,
        "name": user.name,
        "email": user.email,
        "created_at": user.created_at.astimezone(UTC),
    }
