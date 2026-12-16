# Elementary Frontend

The frontend for **Elementary** is built with Angular, TypeScript, and Angular Material. It provides interactive chemistry exercises, learning progress tracking, and an interactive periodic table.

## Tech Stack

- Angular 22
- TypeScript
- Angular Material
- Auth0 for authentication

## Local Development

**Requirements:** Node.js 22 (a version supported by Angular 22) and npm.

### 1. Install dependencies

From the repository root:

```bash
cd frontend
npm ci
```

### 2. Configure the environment

Copy the example environment file:

```bash
cp .env.example .env
```

Configure the Auth0 settings in `.env`:

```dotenv
AUTH0_DOMAIN=your-tenant.auth0.com
AUTH0_CLIENT_ID=your-client-id
AUTH0_AUDIENCE=https://api.elementary.local
API_BASE_URL=http://localhost:8000
```

Create an Auth0 **Single Page Application**, enable Universal Login, and configure `http://localhost:4200` as an allowed callback URL, logout URL, and web origin.

The API audience must match the identifier configured in Auth0 and the backend.

These frontend values are public configuration. Never include an Auth0 Client Secret.

### 3. Start the development server

```bash
npm start
```

Open [http://localhost:4200](http://localhost:4200).

Guest learning is available without signing in. To use authenticated features such as saved progress and element discoveries, the FastAPI backend and PostgreSQL database must also be running.

## Tests and Build

Run frontend tests:

```bash
npm test -- --watch=false
```

Create a production build:

```bash
npm run build
```

## Configuration

Frontend environment variables are used to generate the Angular authentication configuration before development, testing, and builds.

The generated configuration file is not committed to Git and should not be edited manually.
