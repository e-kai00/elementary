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

## Production deployment

Elementary uses GitHub Actions to deploy its frontend and backend:

| Workflow | Purpose |
|---|---|
| `deploy-frontend.yaml` | Tests and deploys Angular to GitHub Pages. |
| `deploy-backend.yaml` | Runs backend tests, applies pending Alembic migrations to Neon, and triggers deployment to Render. |
| `migrate-database.yaml` | Allows database migrations to be run manually without deploying the backend. |

### GitHub secrets

Configure these secrets in **GitHub → Settings → Secrets and variables → Actions**:

- `NEON_DATABASE_URL` — Production Neon PostgreSQL connection string (`postgresql+psycopg://`), using a direct connection.
- `RENDER_DEPLOY_HOOK_URL` — Backend deployment hook URL from Render.

### Render configuration

- **Root Directory:** `backend`
- **Auto-Deploy:** Off (deployments are triggered by GitHub Actions)
- **Health Check Path:** `/api/health`
- **Start Command:**

  ```bash
  exec python -m uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
  ```

### Deployment process

Backend deployments run automatically when relevant changes are pushed to `main`:

1. Run backend tests against a temporary PostgreSQL database.
2. Apply pending Alembic migrations to Neon.
3. Trigger Render deployment of the tested commit.

If tests or migrations fail, deployment stops.

Workflows can also be started manually from the **GitHub Actions** tab. A successful backend workflow confirms that Render accepted the deployment request; check Render to verify that deployment completed.

**Note:** Database migrations should remain backward-compatible with the currently running backend. Migrations are not automatically rolled back if deployment fails.
