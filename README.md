# Elementary

**Elementary** is an interactive chemistry learning web app. The goal is to make learning chemistry simple and interactive, starting with the periodic table and expanding to more advanced topics.

[Try Elementary](https://e-kai00.github.io/elementary/)

## Features

- Six learning levels with randomized multiple-choice questions covering all 118 chemical elements.
- Practice chemical symbols, names, atomic numbers, groups, and categories.
- Track session results, accuracy, and learning progress.
- Explore an interactive periodic table and discover elements through correct answers.
- Learn as a guest without registration.
- Create an account to save learning history and progress.

## Tech Stack

- Angular, TypeScript 
- Python, FastAPI 
- PostgreSQL 
- SQLAlchemy 
- Alembic 
- Pydantic 
- Auth0 

## Local Development

Elementary is containerized and can be run locally using Docker Compose.

**Requirements:** Docker with Compose v2 or newer and an Auth0 application.

From the repository root:

```bash
cp .env.example .env
```

Configure your PostgreSQL password and Auth0 credentials in `.env`, then start the services and apply database migrations:

```bash
docker compose up --build -d
docker compose exec backend python -m alembic upgrade head
```

Open [http://localhost:4200](http://localhost:4200).

To stop the application:

```bash
docker compose down
```

## Deployment

- **Frontend:** GitHub Pages
- **Backend:** Render
- **Database:** Neon PostgreSQL

Frontend publishing and backend releases use separate GitHub Actions workflows. See the [backend deployment setup](backend/README.md#production-deployment).
