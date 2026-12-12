from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.auth import get_current_user_id
from app.main import app


@pytest.fixture
def authenticated_client() -> Iterator[TestClient]:
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|learner"
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)


def save_session(client: TestClient, answers: list[tuple[int, bool]], day: int = 1) -> None:
    completed = {
        "id": str(uuid4()),
        "levelId": 3,
        "completedAt": f"2026-01-{day:02d}T12:00:00Z",
        "answers": [
            {
                "elementId": element_id,
                "cardType": "name-to-atomic-number",
                "selectedAnswer": str(element_id if correct else 99),
                "correctAnswer": str(element_id),
                "isCorrect": correct,
            }
            for element_id, correct in answers + [(20, False)] * (10 - len(answers))
        ],
    }
    assert client.post("/api/learning-sessions", json=completed).status_code == 200

def test_discoveries_are_sorted_unique_and_survive_later_incorrect_answers(
    postgres_database, authenticated_client
) -> None:
    save_session(authenticated_client, [(8, False)])
    assert authenticated_client.get("/api/elements/discoveries").json() == {
        "discoveredElementIds": []
    }

    save_session(authenticated_client, [(8, True), (1, True), (8, True), (6, False)], day=2)
    save_session(authenticated_client, [(8, False), (12, True), (1, True), (6, True), (118, True)], day=3)
    response = authenticated_client.get("/api/elements/discoveries")
    assert response.status_code == 200
    assert response.json() == {"discoveredElementIds": [1, 6, 8, 12, 118]}


def test_discoveries_are_restricted_to_the_authenticated_user(
    postgres_database, authenticated_client
) -> None:
    save_session(authenticated_client, [(8, True)])
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|other-user"
    assert authenticated_client.get("/api/elements/discoveries").json() == {
        "discoveredElementIds": []
    }
    save_session(authenticated_client, [(6, True)])
    assert authenticated_client.get("/api/elements/discoveries").json() == {
        "discoveredElementIds": [6]
    }
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|learner"
    response = authenticated_client.get(
        "/api/elements/discoveries", params={"user_id": "auth0|other-user"}
    )
    assert response.json() == {"discoveredElementIds": [8]}


@pytest.mark.parametrize("authorization", [None, "Bearer not-a-jwt"])
def test_discoveries_require_authentication(authorization, monkeypatch) -> None:
    monkeypatch.setenv("AUTH0_DOMAIN", "example.auth0.com")
    monkeypatch.setenv("AUTH0_AUDIENCE", "https://api.elementary.local")
    headers = {"Authorization": authorization} if authorization else {}
    with TestClient(app) as client:
        response = client.get("/api/elements/discoveries", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
