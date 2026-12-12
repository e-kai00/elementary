from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, func, select
from sqlalchemy.exc import IntegrityError

from app.auth import get_current_user_id
from app.main import app
from app.models.learning_session import LearningSession, LearningSessionAnswer
from app.models.user import User
from app.services.users import get_or_create_user


@pytest.fixture
def completed_session() -> dict:
    return {
        "id": str(uuid4()),
        "levelId": 1,
        "completedAt": "2026-01-01T12:00:00Z",
        "answers": [
            {
                "elementId": 8,
                "cardType": "name-to-symbol",
                "selectedAnswer": "N" if position == 0 else "O",
                "correctAnswer": "O",
                "isCorrect": position != 0,
            }
            for position in range(10)
        ],
    }


@pytest.fixture
def authenticated_client() -> Iterator[TestClient]:
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|learner"
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)

@pytest.mark.parametrize("method", ["get", "post"])
def test_learning_sessions_require_authentication(method, completed_session) -> None:
    with TestClient(app) as client:
        response = client.request(method, "/api/learning-sessions", json=completed_session)
    assert response.status_code == 401    


@pytest.mark.parametrize(
    "changes",
    [
        {"levelId": 0},
        {"levelId": 7},
        {"completedAt": "2026-01-01T12:00:00"},
        {"userId": str(uuid4())},
    ],
)
def test_rejects_invalid_session_fields(authenticated_client, completed_session, changes) -> None:
    response = authenticated_client.post(
        "/api/learning-sessions", json=completed_session | changes
    )
    assert response.status_code == 422


@pytest.mark.parametrize("answer_count", [9, 11])
def test_requires_exactly_ten_answers(authenticated_client, completed_session, answer_count) -> None:
    completed_session["answers"] = [completed_session["answers"][0]] * answer_count
    response = authenticated_client.post("/api/learning-sessions", json=completed_session)
    assert response.status_code == 422


@pytest.mark.parametrize(
    "changes",
    [
        {"elementId": 0},
        {"elementId": 119},
        {"cardType": "unsupported"},
        {"selectedAnswer": " "},
        {"position": 0},
    ],
)
def test_rejects_invalid_answer_fields(authenticated_client, completed_session, changes) -> None:
    completed_session["answers"][0].update(changes)
    response = authenticated_client.post("/api/learning-sessions", json=completed_session)
    assert response.status_code == 422

def test_rejects_changed_content_for_an_existing_session(
    postgres_database, authenticated_client, completed_session
) -> None:
    assert authenticated_client.post("/api/learning-sessions", json=completed_session).status_code == 200
    changed_answer = deepcopy(completed_session)
    changed_answer["answers"][0]["selectedAnswer"] = "Ne"
    for changed in (
        completed_session | {"levelId": 6},
        completed_session | {"completedAt": "2026-01-03T12:00:00Z"},
        changed_answer,
    ):
        response = authenticated_client.post("/api/learning-sessions", json=changed)
        assert response.status_code == 409
    assert authenticated_client.get("/api/learning-sessions").json() == [completed_session]


def test_users_cannot_read_or_claim_other_users_sessions(
    postgres_database, authenticated_client, completed_session
) -> None:
    assert authenticated_client.post("/api/learning-sessions", json=completed_session).status_code == 200
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|other-user"
    assert authenticated_client.get("/api/learning-sessions").json() == []
    conflict = authenticated_client.post("/api/learning-sessions", json=completed_session)
    assert conflict.status_code == 409
    assert conflict.json() == {"detail": "Session ID is already in use"}

    other_session = completed_session | {"id": str(uuid4())}
    assert authenticated_client.post("/api/learning-sessions", json=other_session).status_code == 200
    assert authenticated_client.get("/api/learning-sessions").json() == [other_session]
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|learner"
    assert authenticated_client.get("/api/learning-sessions").json() == [completed_session]
