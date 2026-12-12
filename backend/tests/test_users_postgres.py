from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, local
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, func, select
from sqlalchemy.exc import IntegrityError

from app.auth import get_current_user_id
from app.main import app
from app.services.users import get_or_create_user
from app.models.user import User


def test_first_authenticated_request_creates_user_and_later_requests_reuse_it(postgres_database) -> None:
    _, factory = postgres_database

    subject = "auth0|new-user"
    app.dependency_overrides[get_current_user_id] = lambda: subject
    try:
        with TestClient(app) as client:
            first = client.get("/api/me")
            second = client.get("/api/me")
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)

    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert isinstance(UUID(first.json()["id"]), UUID)   
    with factory() as session:
        user = session.scalars(select(User)).one()
        assert user.auth0_user_id == subject
        assert str(user.id) == first.json()["id"]
        assert user.created_at.utcoffset() is not None


def test_postgres_enforces_unique_identities_and_usernames_but_allows_shared_email(postgres_database) -> None:
    _, factory = postgres_database

    with factory.begin() as session:
        session.add_all(
            [
                User(auth0_user_id="first", username="chosen", email="shared@example.test"),
                User(auth0_user_id="second", email="shared@example.test"),
                User(auth0_user_id="third", email="shared@example.test"),
            ]
        )

    for duplicate in [
        User(auth0_user_id="first"),
        User(auth0_user_id="fourth", username="chosen"),
    ]:
        with pytest.raises(IntegrityError):
            with factory.begin() as session:
                session.add(duplicate)
    with factory() as session:
        assert session.scalar(select(func.count()).select_from(User)) == 3
