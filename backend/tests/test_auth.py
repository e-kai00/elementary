from collections.abc import Iterator
import os
from pathlib import Path
from runpy import run_path
from time import time

import jwt
import pytest
from dotenv import load_dotenv
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from fastapi.security import HTTPAuthorizationCredentials

from app import main
from app.auth import _get_jwks_client, get_current_user_id
from app.main import app

ISSUER = "https://example.auth0.com/"
AUDIENCE = "https://api.elementary.local"
SUBJECT = "auth0|test-user"
PRIVATE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PUBLIC_JWK = {
    **jwt.algorithms.RSAAlgorithm.to_jwk(PRIVATE_KEY.public_key(), as_dict=True),
    "kid": "test-key",
    "use": "sig",
    "alg": "RS256",
}


def make_token(key: rsa.RSAPrivateKey = PRIVATE_KEY, **overrides: object) -> str:
    claims: dict[str, object] = {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "sub": SUBJECT,
        "exp": int(time()) + 300,
        **overrides,
    }
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "test-key"})


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Iterator[TestClient]:
    monkeypatch.setenv("AUTH0_DOMAIN", "example.auth0.com")
    monkeypatch.setenv("AUTH0_AUDIENCE", AUDIENCE)
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda self: {"keys": [PUBLIC_JWK]})
    _get_jwks_client.cache_clear()
    with TestClient(app) as test_client:
        yield test_client
    _get_jwks_client.cache_clear()


@pytest.mark.parametrize("authorization", [None, "Basic example", "Bearer", "Bearer not-a-jwt"])
def test_rejects_missing_or_malformed_bearer(client: TestClient, authorization: str | None) -> None:
    headers = {"Authorization": authorization} if authorization is not None else {}
    response = client.get("/api/me", headers=headers)

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize(
    "claims",
    [
        {"exp": 0},
        {"iss": "https://other.auth0.com/"},
        {"aud": "https://another-api.example"},
        {"sub": ""},
    ],
)
def test_rejects_invalid_claims(client: TestClient, claims: dict[str, object]) -> None:
    response = client.get("/api/me", headers={"Authorization": f"Bearer {make_token(**claims)}"})

    assert response.status_code == 401


def test_rejects_incorrect_signature(client: TestClient) -> None:
    wrong_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    response = client.get("/api/me", headers={"Authorization": f"Bearer {make_token(wrong_key)}"})

    assert response.status_code == 401


def test_requires_expiration(client: TestClient) -> None:
    token = jwt.encode(
        {"iss": ISSUER, "aud": AUDIENCE, "sub": SUBJECT},
        PRIVATE_KEY,
        algorithm="RS256",
        headers={"kid": "test-key"},
    )
    response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_rejects_other_signing_algorithms(client: TestClient) -> None:
    token = jwt.encode({"sub": SUBJECT}, "test-secret-for-unsupported-algorithm", algorithm="HS256")
    response = client.get("/api/me", headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 401


def test_returns_verified_subject(client: TestClient) -> None:
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=make_token())
    assert get_current_user_id(credentials) == SUBJECT
