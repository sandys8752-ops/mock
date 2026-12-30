"""Public event and registration API backed by Supabase."""

import os
from uuid import UUID

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_PUBLISHABLE_KEY")
supabase: Client | None = (
    create_client(supabase_url, supabase_key)
    if supabase_url and supabase_key
    else None
)


@app.after_request
def allow_cross_origin_requests(response):
    # Public API: permit browser clients from any origin. Credentials are not enabled.
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
    response.headers["Access-Control-Expose-Headers"] = "X-Registration-Count"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return response


@app.route("/api/<path:_path>", methods=["OPTIONS"])
def cors_preflight(_path):
    return ("", 204)


def database_not_configured():
    if supabase is None:
        return jsonify({"error": "Supabase is not configured; set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY."}), 503
    return None


def api_error(error: APIError):
    """Return a stable JSON error without exposing database credentials."""
    message = getattr(error, "message", None) or "Database request failed."
    code = getattr(error, "code", None)
    status = 409 if code == "23505" else 400
    return jsonify({"error": message, "code": code}), status


@app.get("/")
def index():
    return jsonify({"service": "events-api", "endpoints": [
        "GET /api/events",
        "GET /api/events/<id>",
        "POST /api/registrations",
        "DELETE /api/registrations/<id>",
        "GET /api/me/registrations?user_id=<uuid>",
        "GET /api/events/<id>/registrations",
    ]})


@app.get("/healthz")
def health_check():
    return jsonify({"status": "ok"})


@app.get("/api/events")
def list_events():
    unavailable = database_not_configured()
    if unavailable:
        return unavailable
    try:
        result = supabase.table("events").select("*").execute()
        return jsonify(result.data)
    except APIError as error:
        return api_error(error)


@app.get("/api/events/<event_id>")
def get_event(event_id):
    unavailable = database_not_configured()
    if unavailable:
        return unavailable
    try:
        result = supabase.table("events").select("*").eq("id", event_id).limit(1).execute()
        if not result.data:
            return jsonify({"error": "Event not found."}), 404
        return jsonify(result.data[0])
    except APIError as error:
        return api_error(error)


@app.post("/api/registrations")
def create_registration():
    unavailable = database_not_configured()
    if unavailable:
        return unavailable

    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({"error": "Request body must be a JSON object."}), 400
    user_id = body.get("user_id")
    event_id = body.get("event_id")
    if not user_id or not event_id:
        return jsonify({"error": "Both user_id and event_id are required."}), 400

    try:
        event_result = supabase.table("events").select("id,capacity,status").eq("id", event_id).limit(1).execute()
        if not event_result.data:
            return jsonify({"error": "Event not found."}), 404
        event = event_result.data[0]

        user_result = supabase.table("users").select("id").eq("id", user_id).limit(1).execute()
        if not user_result.data:
            return jsonify({"error": "User not found."}), 404

        existing = (
            supabase.table("registrations")
            .select("id")
            .eq("user_id", user_id)
            .eq("event_id", event_id)
            .limit(1)
            .execute()
        )
        if existing.data:
            return jsonify({"error": "User is already registered for this event."}), 409

        if event.get("status") and str(event["status"]).lower() not in {"open", "published", "active"}:
            return jsonify({"error": "This event is not open for registration."}), 409

        if event.get("capacity") is not None:
            count_result = (
                supabase.table("registrations")
                .select("id", count="exact")
                .eq("event_id", event_id)
                .execute()
            )
            if count_result.count is not None and count_result.count >= event["capacity"]:
                return jsonify({"error": "Event is at capacity."}), 409

        result = supabase.table("registrations").insert({"user_id": user_id, "event_id": event_id}).execute()
        return jsonify(result.data[0]), 201
    except APIError as error:
        return api_error(error)


@app.delete("/api/registrations/<uuid:registration_id>")
def cancel_registration(registration_id):
    unavailable = database_not_configured()
    if unavailable:
        return unavailable
    body = request.get_json(silent=True)
    try:
        user_id = str(UUID(str(body["user_id"])))
        event_id = str(UUID(str(body["event_id"])))
    except (KeyError, TypeError, ValueError):
        return jsonify(error="Valid user_id and event_id are required."), 400

    # Match the original booking so a delayed retry cannot delete a rebooking.
    try:
        booking = {"id": str(registration_id), "user_id": user_id, "event_id": event_id}
        try:
            deleted = supabase.table("registrations").delete().match(booking).execute()
            if deleted.data:
                return jsonify(deleted.data[0])
        except APIError as error:
            if error.code != "42501":
                raise

        # Row-level security can silently filter DELETE while allowing SELECT.
        existing = supabase.table("registrations").select("id").match(booking).limit(1).execute()
        if not existing.data:
            return jsonify(error="No matching registration found."), 404
        return jsonify(error="Supabase blocked cancellation. Your registration is still active."), 403
    except APIError as error:
        return api_error(error)


@app.get("/api/me/registrations")
def my_registrations():
    unavailable = database_not_configured()
    if unavailable:
        return unavailable
    # No auth is configured by request; user_id is therefore caller supplied.
    user_id = request.args.get("user_id")
    if not user_id:
        return jsonify({"error": "Query parameter user_id is required."}), 400
    try:
        result = supabase.table("registrations").select("*").eq("user_id", user_id).execute()
        return jsonify(result.data)
    except APIError as error:
        return api_error(error)


@app.get("/api/events/<event_id>/registrations")
def event_registrations(event_id):
    unavailable = database_not_configured()
    if unavailable:
        return unavailable
    try:
        event = supabase.table("events").select("id").eq("id", event_id).limit(1).execute()
        if not event.data:
            return jsonify({"error": "Event not found."}), 404
        result = (
            supabase.table("registrations")
            .select("*", count="exact")
            .eq("event_id", event_id)
            .execute()
        )
        registrations = result.data
        user_ids = list({row["user_id"] for row in registrations if row.get("user_id")})
        users = []
        if user_ids:
            users = supabase.table("users").select("id,email,role").in_("id", user_ids).execute().data
        users_by_id = {user["id"]: user for user in users}
        attendees = [
            {**row, "user": users_by_id.get(row.get("user_id"))}
            for row in registrations
        ]
        response = jsonify(attendees)
        response.headers["X-Registration-Count"] = str(
            result.count if result.count is not None else len(attendees)
        )
        return response
    except APIError as error:
        return api_error(error)


if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG", "false").lower() == "true")
