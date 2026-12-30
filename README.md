# Events API

A Flask API for browsing events and managing event registrations. Event data is stored in Supabase.

## API routes

| Method | Route | Notes |
| --- | --- | --- |
| `GET` | `/api/events` | List events |
| `GET` | `/api/events/<id>` | Get one event |
| `POST` | `/api/registrations` | Create a registration; send `user_id` and `event_id` as JSON |
| `DELETE` | `/api/registrations/<id>` | Cancel one matching booking; send `user_id` and `event_id` as JSON |
| `GET` | `/api/me/registrations?user_id=<uuid>` | List registrations for the supplied user ID |
| `GET` | `/api/events/<id>/registrations` | List an event's registrations and public user fields |
| `GET` | `/healthz` | Render health check |

The API has no authentication or authorization. CORS allows requests from any origin. The `user_id` query parameter is caller supplied and does not establish identity.

## Demo cancellation setup

Run [the cancellation SQL](backend/sql/cancel_registration.sql) once in the Supabase SQL Editor for the project's database. This creates a function that deletes a booking only when the registration, student and event IDs all match. It leaves table policies unchanged.

Use only with demo data. The public roster exposes these IDs, so anyone with access to it can cancel a listed booking. For real attendees, require authentication and verify ownership in the database before enabling cancellation.

## Run locally

From the repository root:

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `backend/.env`, then start the server:

```powershell
python -m flask --app app run --debug
```

The local server is available at `http://127.0.0.1:5000`.

## Deploy to Render

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and connect the repository. Render reads `render.yaml` from the repository root.
3. Enter `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` when prompted. Use the public/publishable key intended for client access; never put a service-role key in this app's environment.
4. Create the service. Render installs `backend/requirements.txt` and runs the app with Gunicorn.

The `.env` file and Python virtual environments are excluded by `.gitignore`. Configure secrets in Render's environment settings rather than committing them.
