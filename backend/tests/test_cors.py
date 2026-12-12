from runpy import run_path

import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture(autouse=True)
def ignore_local_environment_file(monkeypatch) -> None:
    monkeypatch.setattr("dotenv.load_dotenv", lambda *args, **kwargs: False)


@pytest.mark.parametrize(
    ("configured", "origin", "status"),
    [
        (None, "http://localhost:4200", 200),
        (None, "https://unrelated.example", 400),
        ("https://learn.example", "https://learn.example", 200),
        ("https://learn.example", "http://localhost:4200", 400),
    ],
)
def test_cors_preflight_uses_only_configured_origins(monkeypatch, configured, origin, status) -> None:
    if configured is None:
        monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)
    else:
        monkeypatch.setenv("CORS_ALLOWED_ORIGINS", configured)
    # Evaluate startup configuration without replacing the app used by other tests.
    app = run_path(main.__file__)["app"]
    with TestClient(app) as client:
        response = client.options(
            "/api/me",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "DELETE",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
    assert response.status_code == status
    assert response.headers.get("access-control-allow-origin") == (origin if status == 200 else None)


def test_authentication_errors_are_readable_from_the_allowed_origin(monkeypatch) -> None:
    monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)
    app = run_path(main.__file__)["app"]
    with TestClient(app) as client:
        response = client.get("/api/me", headers={"Origin": "http://localhost:4200"})
    assert response.status_code == 401
    assert response.headers["access-control-allow-origin"] == "http://localhost:4200"


def test_wildcard_origins_are_rejected(monkeypatch) -> None:
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "*")
    with pytest.raises(ValueError, match="explicit origins"):
        run_path(main.__file__)
