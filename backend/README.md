# Elementary Backend

The backend for **Elementary** is built with Python, FastAPI, SQLAlchemy, and PostgreSQL. It provides authentication, learning-session persistence, progress tracking, and element discoveries.

## Tech Stack

- Python 3.12+
- FastAPI and Pydantic
- PostgreSQL and SQLAlchemy
- Alembic for database migrations
- Auth0 for authentication

## Local Development

### 1. Set up Python

From the repository root:

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

### 2. Configure PostgreSQL and Auth0

Make sure PostgreSQL is installed and running, and create a database for Elementary.

Copy the example configuration:

```bash
cp .env.example .env
```

Update `.env` with your PostgreSQL connection URL and Auth0 settings:

```dotenv
DATABASE_URL=postgresql+psycopg://elementary:your-password@localhost:5432/elementary
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_AUDIENCE=https://api.elementary.local
```

The Auth0 audience must match the API identifier configured in your Auth0 tenant.

### 3. Apply database migrations

From `backend/`, load the environment variables and apply migrations:

```bash
set -a
source .env
set +a

python -m alembic upgrade head
```

### 4. Start the server

```bash
python -m uvicorn app.main:app --reload
```

The backend is available at:

- **API:** http://localhost:8000
- **Interactive API documentation:** http://localhost:8000/docs
- **Health check:** http://localhost:8000/api/health

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check backend availability |
| GET | `/api/me` | Retrieve or create the authenticated user's profile |
| DELETE | `/api/me` | Delete the user's Elementary profile and learning data |
| GET | `/api/learning-sessions` | Retrieve completed learning sessions |
| POST | `/api/learning-sessions` | Save a completed learning session |
| GET | `/api/elements/discoveries` | Retrieve discovered chemical elements |

All endpoints except the health check require a valid Auth0 access token.

**Profile deletion** removes the user's data from PostgreSQL but preserves their Auth0 identity. Signing in again creates a fresh Elementary profile.

## Tests

Run backend tests:

```bash
python -m pytest
```

PostgreSQL integration tests require a separate test database. Set `TEST_DATABASE_URL` before running them:

```bash
export TEST_DATABASE_URL='postgresql+psycopg://elementary:your-password@localhost:5432/elementary_test'
python -m pytest
```

Create the `elementary_test` database first and ensure the test user can create schemas.

Tests cover authentication, API behavior, user isolation, learning-session persistence, and database integrity.

## Database Migrations

After changing SQLAlchemy models, generate and apply a migration:

```bash
python -m alembic revision --autogenerate -m "Describe the change"
python -m alembic upgrade head
```

Database tables are managed through Alembic migrations rather than created automatically at application startup.
