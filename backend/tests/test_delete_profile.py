from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.exc import SQLAlchemyError

from app.auth import get_current_user_id
from app.main import app
from app.models.learning_session import LearningSession, LearningSessionAnswer
from app.models.user import User


@pytest.fixture
def client():
    app.dependency_overrides[get_current_user_id] = lambda: "auth0|learner"
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.pop(get_current_user_id, None)


@pytest.fixture
def profiles(postgres_database):
    _, factory = postgres_database
    with factory.begin() as session:
        for subject in ("auth0|learner", "auth0|other"):
            session.add(
                User(
                    auth0_user_id=subject,
                    learning_sessions=[
                        LearningSession(
                            id=uuid4(),
                            level_id=1,
                            completed_at=datetime.now(UTC),
                            answers=[
                                LearningSessionAnswer(
                                    position=position,
                                    element_id=8,
                                    card_type="name-to-symbol",
                                    selected_answer="O",
                                    correct_answer="O",
                                    is_correct=True,
                                )
                                for position in range(10)
                            ],
                        )
                    ],
                )
            )
    return factory


def test_unauthenticated_requests_cannot_delete_a_profile(monkeypatch):
    delete = Mock()
    monkeypatch.setattr("app.routers.users.delete_user", delete)
    with TestClient(app) as client:
        response = client.delete("/api/me")
    assert response.status_code == 401
    delete.assert_not_called()

def test_failed_database_deletion_rolls_back_without_reporting_success(client, profiles):
    def fail_commit(session):
        raise SQLAlchemyError("Simulated commit failure")

    event.listen(profiles.class_, "before_commit", fail_commit)
    try:
        response = client.delete("/api/me")
    finally:
        event.remove(profiles.class_, "before_commit", fail_commit)
    assert response.status_code == 503
    with profiles() as session:
        assert len(session.scalars(select(User)).all()) == 2
        assert len(session.scalars(select(LearningSession)).all()) == 2
        assert len(session.scalars(select(LearningSessionAnswer)).all()) == 20
    assert client.get("/api/me").status_code == 200
