from __future__ import annotations

import json
import os
import sqlite3
import uuid
from copy import deepcopy
from datetime import datetime, timedelta
from io import BytesIO
from math import atan2, cos, radians, sin, sqrt
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from flask import Flask, abort, g, jsonify, render_template, request, send_file, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "travel_planner.db"

app = Flask(
    __name__,
    static_folder=str(BASE_DIR),
    static_url_path="",
    template_folder=str(BASE_DIR / "templates"),
)
app.config["SECRET_KEY"] = os.environ.get("SMART_TRAVEL_SECRET", "smart-travel-dev-secret")


DESTINATION_CATALOG = {
    "paris": {
        "name": "Paris",
        "center": [48.8566, 2.3522],
        "country": "France",
        "spots": [
            {"name": "Louvre Museum", "type": "culture", "cost": 22, "duration": 3, "coords": [48.8606, 2.3376], "indoor": True, "popularity": 10},
            {"name": "Montmartre Walk", "type": "culture", "cost": 0, "duration": 2, "coords": [48.8867, 2.3431], "indoor": False, "popularity": 8},
            {"name": "Le Marais Food Tour", "type": "food", "cost": 35, "duration": 2, "coords": [48.8579, 2.3622], "indoor": False, "popularity": 9},
            {"name": "Seine River Cruise", "type": "nature", "cost": 28, "duration": 2, "coords": [48.8584, 2.2945], "indoor": False, "popularity": 7},
            {"name": "Jazz Night in Saint-Germain", "type": "nightlife", "cost": 24, "duration": 3, "coords": [48.8546, 2.3339], "indoor": True, "popularity": 7},
            {"name": "Passage des Panoramas", "type": "hidden_gem", "cost": 12, "duration": 1.5, "coords": [48.8713, 2.3412], "indoor": True, "popularity": 6},
        ],
    },
    "london": {
        "name": "London",
        "center": [51.5072, -0.1276],
        "country": "United Kingdom",
        "spots": [
            {"name": "British Museum", "type": "culture", "cost": 0, "duration": 2.5, "coords": [51.5194, -0.127], "indoor": True, "popularity": 10},
            {"name": "Borough Market Bites", "type": "food", "cost": 30, "duration": 2, "coords": [51.5055, -0.091], "indoor": True, "popularity": 9},
            {"name": "Sky Garden Sunset", "type": "nature", "cost": 0, "duration": 1.5, "coords": [51.5107, -0.0829], "indoor": True, "popularity": 8},
            {"name": "Camden Live Music", "type": "nightlife", "cost": 20, "duration": 3, "coords": [51.5416, -0.142], "indoor": True, "popularity": 8},
            {"name": "Little Venice Canal Walk", "type": "hidden_gem", "cost": 0, "duration": 1.5, "coords": [51.5235, -0.1832], "indoor": False, "popularity": 6},
            {"name": "Tower Bridge Visit", "type": "culture", "cost": 13, "duration": 1.5, "coords": [51.5055, -0.0754], "indoor": True, "popularity": 8},
        ],
    },
    "tokyo": {
        "name": "Tokyo",
        "center": [35.6762, 139.6503],
        "country": "Japan",
        "spots": [
            {"name": "Senso-ji Temple", "type": "culture", "cost": 0, "duration": 2, "coords": [35.7148, 139.7967], "indoor": False, "popularity": 10},
            {"name": "Tsukiji Food Crawl", "type": "food", "cost": 32, "duration": 2.5, "coords": [35.6655, 139.7708], "indoor": False, "popularity": 9},
            {"name": "Shinjuku Gyoen", "type": "nature", "cost": 4, "duration": 2, "coords": [35.6852, 139.7101], "indoor": False, "popularity": 8},
            {"name": "Golden Gai Evening", "type": "nightlife", "cost": 30, "duration": 3, "coords": [35.6938, 139.7046], "indoor": True, "popularity": 8},
            {"name": "Yanaka Old Town", "type": "hidden_gem", "cost": 10, "duration": 2, "coords": [35.7279, 139.7669], "indoor": False, "popularity": 6},
            {"name": "teamLab Planets", "type": "culture", "cost": 25, "duration": 2, "coords": [35.6491, 139.7898], "indoor": True, "popularity": 9},
        ],
    },
    "rome": {
        "name": "Rome",
        "center": [41.9028, 12.4964],
        "country": "Italy",
        "spots": [
            {"name": "Colosseum Tour", "type": "culture", "cost": 18, "duration": 2.5, "coords": [41.8902, 12.4922], "indoor": False, "popularity": 10},
            {"name": "Trastevere Street Dinner", "type": "food", "cost": 26, "duration": 2, "coords": [41.8897, 12.4708], "indoor": False, "popularity": 9},
            {"name": "Villa Borghese Ride", "type": "nature", "cost": 12, "duration": 2, "coords": [41.9142, 12.4923], "indoor": False, "popularity": 7},
            {"name": "Testaccio Night Scene", "type": "nightlife", "cost": 24, "duration": 3, "coords": [41.8765, 12.4769], "indoor": True, "popularity": 7},
            {"name": "Aventine Keyhole Stop", "type": "hidden_gem", "cost": 0, "duration": 1, "coords": [41.8826, 12.4822], "indoor": False, "popularity": 6},
            {"name": "Vatican Museums", "type": "culture", "cost": 20, "duration": 3, "coords": [41.9065, 12.4536], "indoor": True, "popularity": 10},
        ],
    },
}

DESTINATION_ALIASES = {
    "paris": "paris",
    "paris france": "paris",
    "london": "london",
    "london england": "london",
    "london uk": "london",
    "london united kingdom": "london",
    "tokyo": "tokyo",
    "tokyo japan": "tokyo",
    "rome": "rome",
    "rome italy": "rome",
}

WEATHER_TYPES = [
    {"label": "Sunny", "icon": "Sun", "outdoorBonus": 2},
    {"label": "Cloudy", "icon": "Cloud", "outdoorBonus": 1},
    {"label": "Rain", "icon": "Rain", "outdoorBonus": -3},
    {"label": "Windy", "icon": "Wind", "outdoorBonus": -1},
]

CURRENCY_RATES = {
    "GBP": 1,
    "USD": 1.27,
    "EUR": 1.17,
    "JPY": 197.4,
}


def get_db() -> sqlite3.Connection:
    if "db" not in g:
        connection = sqlite3.connect(DATABASE_PATH)
        connection.row_factory = sqlite3.Row
        g.db = connection
    return g.db


@app.teardown_appcontext
def close_db(_exception: BaseException | None) -> None:
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()


def init_db() -> None:
    db = get_db()
    db.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            is_admin INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS trips (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            destination TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            saved_at TEXT NOT NULL,
            trip_json TEXT NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id)
        );
        """
    )
    db.commit()


@app.before_request
def bootstrap() -> None:
    init_db()


def now_iso() -> str:
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"


def normalize_email(value: str) -> str:
    return value.strip().lower()


def current_user() -> sqlite3.Row | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    return get_db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def require_user() -> sqlite3.Row:
    user = current_user()
    if not user:
        abort(401)
    return user


def json_body() -> dict[str, Any]:
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        abort(400, description="Invalid JSON body.")
    return payload


def trip_summary(trip: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": trip["id"],
        "destination": trip["destination"],
        "startDate": trip["startDate"],
        "endDate": trip["endDate"],
        "currency": trip["currency"],
        "savedAt": trip["savedAt"],
        "budgetBreakdown": trip.get("budgetBreakdown", {"total": 0, "currency": trip["currency"]}),
    }


@app.get("/")
def index() -> Any:
    return send_from_directory(BASE_DIR, "index.html")


@app.post("/api/auth/signup")
def signup() -> Any:
    payload = request.get_json(silent=True) or {}
    name = str(payload.get("name", "")).strip()
    email = normalize_email(str(payload.get("email", "")))
    password = str(payload.get("password", ""))

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400

    db = get_db()
    existing = db.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
    if existing:
        return jsonify({"error": "An account with that email already exists."}), 409

    is_admin = 0 if db.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"] else 1
    db.execute(
        "INSERT INTO users (name, email, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, ?)",
        (name, email, generate_password_hash(password), is_admin, now_iso()),
    )
    db.commit()

    user = db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    session["user_id"] = user["id"]
    return jsonify({"user": public_user(user)})


@app.post("/api/auth/login")
def login() -> Any:
    payload = request.get_json(silent=True) or {}
    email = normalize_email(str(payload.get("email", "")))
    password = str(payload.get("password", ""))

    user = get_db().execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Incorrect email or password."}), 401

    session["user_id"] = user["id"]
    return jsonify({"user": public_user(user)})


@app.post("/api/auth/logout")
def logout() -> Any:
    session.clear()
    return jsonify({"ok": True})


@app.get("/api/auth/session")
def auth_session() -> Any:
    user = current_user()
    return jsonify({"user": public_user(user) if user else None})


@app.get("/api/trips")
def list_trips() -> Any:
    user = require_user()
    rows = get_db().execute(
        "SELECT id, trip_json FROM trips WHERE user_id = ? ORDER BY saved_at DESC",
        (user["id"],),
    ).fetchall()
    trips = [json.loads(row["trip_json"]) for row in rows]
    return jsonify({"trips": trips, "summaries": [trip_summary(trip) for trip in trips]})


@app.get("/api/trips/<trip_id>")
def get_trip(trip_id: str) -> Any:
    user = require_user()
    row = get_db().execute(
        "SELECT trip_json FROM trips WHERE id = ? AND user_id = ?",
        (trip_id, user["id"]),
    ).fetchone()
    if not row:
        abort(404)
    return jsonify({"trip": json.loads(row["trip_json"])})


@app.post("/api/trips")
def save_trip() -> Any:
    user = require_user()
    payload = request.get_json(silent=True) or {}
    trip = payload.get("trip")
    if not isinstance(trip, dict):
        return jsonify({"error": "Trip payload is required."}), 400

    trip = sanitize_trip_for_storage(trip, user)
    db = get_db()
    db.execute(
        """
        INSERT INTO trips (id, user_id, destination, start_date, end_date, saved_at, trip_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            destination = excluded.destination,
            start_date = excluded.start_date,
            end_date = excluded.end_date,
            saved_at = excluded.saved_at,
            trip_json = excluded.trip_json
        """,
        (
            trip["id"],
            user["id"],
            trip["destination"],
            trip["startDate"],
            trip["endDate"],
            trip["savedAt"],
            json.dumps(trip),
        ),
    )
    db.commit()
    return jsonify({"trip": trip, "summary": trip_summary(trip)})


@app.delete("/api/trips/<trip_id>")
def delete_trip(trip_id: str) -> Any:
    user = require_user()
    get_db().execute("DELETE FROM trips WHERE id = ? AND user_id = ?", (trip_id, user["id"]))
    get_db().commit()
    return jsonify({"ok": True})


@app.post("/api/generate-trip")
def generate_trip_api() -> Any:
    user = require_user()
    payload = request.get_json(silent=True) or {}

    destination = str(payload.get("destination", "")).strip()
    start_date = str(payload.get("startDate", "")).strip()
    end_date = str(payload.get("endDate", "")).strip()
    budget = float(payload.get("budget", 0) or 0)
    currency = str(payload.get("currency", "GBP")).strip().upper()
    preferences = payload.get("preferences", {})

    if not destination or not start_date or not end_date or budget <= 0:
        return jsonify({"error": "Destination, dates, and a positive budget are required."}), 400

    trip_days = get_trip_days(start_date, end_date)
    if trip_days <= 0:
        return jsonify({"error": "End date must be the same day or later than the start date."}), 400

    destination_data = resolve_destination_data(destination)
    weather = generate_weather(destination_data["key"], start_date, trip_days)
    recommendations = rank_recommendations(destination_data["spots"], preferences, weather[0] if weather else WEATHER_TYPES[0])
    itinerary = build_itinerary(recommendations, trip_days)
    budget_breakdown = calculate_budget(itinerary, trip_days, currency, budget)

    trip = {
        "id": str(uuid.uuid4()),
        "ownerEmail": user["email"],
        "destination": destination_data["name"],
        "destinationKey": destination_data["key"],
        "startDate": start_date,
        "endDate": end_date,
        "currency": currency,
        "budget": budget,
        "preferences": preferences,
        "weather": weather,
        "recommendations": recommendations,
        "itinerary": itinerary,
        "budgetBreakdown": budget_breakdown,
        "center": destination_data["center"],
        "country": destination_data["country"],
    }
    return jsonify({"trip": trip})


@app.get("/api/trips/<trip_id>/export")
def export_trip(trip_id: str) -> Any:
    user = require_user()
    row = get_db().execute(
        "SELECT trip_json FROM trips WHERE id = ? AND user_id = ?",
        (trip_id, user["id"]),
    ).fetchone()
    if not row:
        abort(404)

    trip = json.loads(row["trip_json"])
    pdf_bytes = build_trip_pdf(trip)
    filename = f"{slugify_filename(trip['destination'])}-itinerary.pdf"
    return send_file(
        BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
    )


@app.get("/admin")
def admin_dashboard() -> Any:
    user = require_user()
    if not user["is_admin"]:
        abort(403)

    db = get_db()
    stats = {
        "user_count": db.execute("SELECT COUNT(*) AS count FROM users").fetchone()["count"],
        "trip_count": db.execute("SELECT COUNT(*) AS count FROM trips").fetchone()["count"],
        "recent_users": db.execute(
            "SELECT name, email, created_at FROM users ORDER BY created_at DESC LIMIT 8"
        ).fetchall(),
        "recent_trips": db.execute(
            """
            SELECT trips.destination, trips.saved_at, users.email
            FROM trips
            JOIN users ON users.id = trips.user_id
            ORDER BY trips.saved_at DESC
            LIMIT 8
            """
        ).fetchall(),
    }
    return render_template("admin.html", stats=stats, user=public_user(user))


def public_user(user: sqlite3.Row | None) -> dict[str, Any] | None:
    if user is None:
        return None
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "isAdmin": bool(user["is_admin"]),
    }


def sanitize_trip_for_storage(trip: dict[str, Any], user: sqlite3.Row) -> dict[str, Any]:
    clean_trip = deepcopy(trip)
    clean_trip["id"] = str(clean_trip.get("id") or uuid.uuid4())
    clean_trip["ownerEmail"] = user["email"]
    clean_trip["savedAt"] = now_iso()
    clean_trip["itinerary"] = clean_trip.get("itinerary") or []
    clean_trip["recommendations"] = clean_trip.get("recommendations") or []
    clean_trip["weather"] = clean_trip.get("weather") or []
    clean_trip["budgetBreakdown"] = clean_trip.get("budgetBreakdown") or calculate_budget(
        clean_trip["itinerary"],
        get_trip_days(clean_trip["startDate"], clean_trip["endDate"]),
        clean_trip["currency"],
        float(clean_trip.get("budget", 0) or 0),
    )
    ensure_trip_matches_trip_length(clean_trip)
    return clean_trip


def get_trip_days(start_date: str, end_date: str) -> int:
    start = datetime.fromisoformat(start_date)
    end = datetime.fromisoformat(end_date)
    return (end - start).days + 1


def generate_weather(destination_key: str, start_date: str, trip_days: int) -> list[dict[str, Any]]:
    start = datetime.fromisoformat(start_date)
    seed = sum(ord(char) for char in destination_key)
    days = []
    for index in range(min(7, trip_days)):
        weather_type = WEATHER_TYPES[(seed + index) % len(WEATHER_TYPES)]
        temp_base = 14 + ((seed + index * 7) % 13)
        date = start + timedelta(days=index)
        if weather_type["label"] == "Rain":
            advice = "Indoor activities are recommended today."
        elif weather_type["label"] == "Sunny":
            advice = "Perfect day for walking routes and outdoor views."
        else:
            advice = "Good day for a balanced itinerary."
        days.append(
            {
                "date": date.strftime("%a %-d %b") if os.name != "nt" else date.strftime("%a %#d %b"),
                "label": weather_type["label"],
                "icon": weather_type["icon"],
                "temperature": temp_base,
                "advice": advice,
                "outdoorBonus": weather_type["outdoorBonus"],
            }
        )
    return days


def rank_recommendations(spots: list[dict[str, Any]], preferences: dict[str, Any], day_weather: dict[str, Any]) -> list[dict[str, Any]]:
    ranked = []
    for spot in spots:
        if spot["type"] == "hidden_gem":
            type_weight = ((float(preferences.get("culture", 3)) + float(preferences.get("nature", 3))) / 2) * 1.1
        else:
            type_weight = float(preferences.get(spot["type"], 3))
        weather_adjustment = -min(day_weather.get("outdoorBonus", 0), 0) if spot["indoor"] else day_weather.get("outdoorBonus", 0)
        score = round(type_weight * 12 + spot["popularity"] * 5 + weather_adjustment * 4 - spot["cost"] * 0.08, 1)
        ranked.append({**spot, "score": score})
    return sorted(ranked, key=lambda item: item["score"], reverse=True)


def build_itinerary(recommendations: list[dict[str, Any]], trip_days: int) -> list[dict[str, Any]]:
    day_count = max(trip_days, 1)
    usage: dict[str, int] = {}
    itinerary = []
    for index in range(day_count):
        items = []
        current_minutes = 9 * 60
        day_limit_minutes = 20 * 60
        while current_minutes < day_limit_minutes and len(items) < min(3, len(recommendations)):
            spot = pick_next_spot(recommendations, usage, items)
            if not spot:
                break
            duration_minutes = max(60, round(float(spot["duration"]) * 60))
            start_time = format_time(current_minutes)
            end_time = format_time(current_minutes + duration_minutes)
            items.append({**spot, "id": f"{spot['name']}-{index}-{len(items)}", "startTime": start_time, "endTime": end_time})
            usage[spot["name"]] = usage.get(spot["name"], 0) + 1
            current_minutes += duration_minutes + 45
        itinerary.append({"dayNumber": index + 1, "items": items})
    return itinerary


def pick_next_spot(recommendations: list[dict[str, Any]], usage: dict[str, int], day_items: list[dict[str, Any]]) -> dict[str, Any] | None:
    used_today = {item["name"] for item in day_items}
    candidates = [spot for spot in recommendations if spot["name"] not in used_today]
    if not candidates:
        return None
    return sorted(candidates, key=lambda spot: (usage.get(spot["name"], 0), -spot["score"]))[0]


def calculate_budget(itinerary: list[dict[str, Any]], trip_days: int, currency: str, budget: float) -> dict[str, Any]:
    activity_cost = sum(float(item["cost"]) for day in itinerary for item in day.get("items", []))
    food_cost = trip_days * 32
    transport_cost = max(18, trip_days * 12)
    total_base = food_cost + transport_cost + activity_cost
    rate = CURRENCY_RATES.get(currency, 1)
    total = total_base * rate
    return {
        "currency": currency,
        "budget": budget,
        "rows": [
            {"label": "Food", "value": food_cost * rate},
            {"label": "Transport", "value": transport_cost * rate},
            {"label": "Activities", "value": activity_cost * rate},
        ],
        "total": total,
        "remaining": budget - total,
    }


def ensure_trip_matches_trip_length(trip: dict[str, Any]) -> None:
    trip_days = get_trip_days(trip["startDate"], trip["endDate"])
    itinerary = trip.get("itinerary") or []
    if len(itinerary) >= trip_days:
        return
    trip["itinerary"] = build_itinerary(trip.get("recommendations") or [], trip_days)
    trip["budgetBreakdown"] = calculate_budget(trip["itinerary"], trip_days, trip["currency"], float(trip.get("budget", 0) or 0))


def format_time(minutes: int) -> str:
    minutes = max(int(minutes), 0)
    hours = minutes // 60
    mins = minutes % 60
    return f"{hours:02d}:{mins:02d}"


def normalize_destination(value: str) -> str:
    return " ".join("".join(char if char.isalnum() or char.isspace() else " " for char in value.lower()).split())


def resolve_destination_key(value: str) -> str | None:
    normalized = normalize_destination(value)
    if normalized in DESTINATION_CATALOG:
        return normalized
    return DESTINATION_ALIASES.get(normalized)


def resolve_destination_data(destination: str) -> dict[str, Any]:
    local_key = resolve_destination_key(destination)
    if local_key:
        return {**deepcopy(DESTINATION_CATALOG[local_key]), "key": local_key}
    return fetch_live_destination(destination)


def fetch_live_destination(destination: str) -> dict[str, Any]:
    geocode_data = fetch_json(
        "https://geocoding-api.open-meteo.com/v1/search?" + urlencode({"name": destination, "count": 1, "language": "en"})
    )
    place = (geocode_data.get("results") or [None])[0]
    if not place:
        raise ValueError("City not found. Please try a full city name like Barcelona or New York.")

    center = [float(place["latitude"]), float(place["longitude"])]
    name = place.get("name") or place.get("admin1") or destination
    country = place.get("country") or "Unknown country"
    spots = fetch_nearby_places(center, name)
    if not spots:
        raise ValueError(f"We found {name}, but couldn't load nearby places for it right now.")
    return {"key": normalize_destination(destination), "name": name, "center": center, "country": country, "spots": spots}


def fetch_nearby_places(center: list[float], destination_name: str) -> list[dict[str, Any]]:
    lat, lon = center
    data = fetch_json(
        "https://en.wikipedia.org/w/api.php?"
        + urlencode(
            {
                "origin": "*",
                "action": "query",
                "list": "geosearch",
                "gscoord": f"{lat}|{lon}",
                "gsradius": 10000,
                "gslimit": 20,
                "format": "json",
            }
        )
    )

    unique_spots = []
    seen_names = set()
    for index, place in enumerate(data.get("query", {}).get("geosearch", [])):
        spot = map_nearby_place_to_spot(place, index)
        if not spot or spot["name"] in seen_names:
            continue
        seen_names.add(spot["name"])
        unique_spots.append(spot)
    return unique_spots[:12]


def map_nearby_place_to_spot(place: dict[str, Any], index: int) -> dict[str, Any] | None:
    if not place.get("title") or "lat" not in place or "lon" not in place:
        return None

    name = place["title"]
    item_type = infer_spot_type(name)
    indoor = item_type in {"culture", "food", "nightlife"}
    base_cost = {"culture": 16, "food": 22, "nature": 0, "nightlife": 24, "hidden_gem": 8}
    base_duration = {"culture": 2, "food": 1.5, "nature": 1.5, "nightlife": 2.5, "hidden_gem": 1.5}
    return {
        "name": name,
        "type": item_type,
        "cost": base_cost[item_type],
        "duration": base_duration[item_type],
        "coords": [place["lat"], place["lon"]],
        "indoor": indoor,
        "popularity": max(5, 10 - index),
    }


def infer_spot_type(name: str) -> str:
    normalized = name.lower()
    if any(term in normalized for term in ["market", "food", "cafe", "café", "restaurant", "kitchen"]):
        return "food"
    if any(term in normalized for term in ["bar", "night", "club", "music", "theatre", "theater", "opera"]):
        return "nightlife"
    if any(term in normalized for term in ["park", "garden", "beach", "lake", "hill", "mount", "mountain", "forest", "river", "zoo"]):
        return "nature"
    if any(term in normalized for term in ["museum", "gallery", "cathedral", "church", "basilica", "palace", "castle", "bridge", "monument", "temple", "square", "plaza", "library", "university"]):
        return "culture"
    return "hidden_gem"


def fetch_json(url: str) -> dict[str, Any]:
    try:
        request_obj = Request(url, headers={"Accept": "application/json", "User-Agent": "SmartTravelPlanner/1.0"})
        with urlopen(request_obj, timeout=12) as response:
            return json.loads(response.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError) as error:
        raise ValueError("We couldn't load live travel data right now.") from error


def build_trip_pdf(trip: dict[str, Any]) -> bytes:
    title = f"{trip['destination']} trip plan"
    summary = [
        f"{trip['startDate']} to {trip['endDate']}",
        f"Destination: {trip['destination']}, {trip['country']}",
        f"Trip length: {len(trip.get('itinerary', []))} days",
        f"Currency: {trip['currency']}",
        f"Estimated total: {trip['currency']} {trip.get('budgetBreakdown', {}).get('total', 0):.2f}",
        "",
    ]

    lines: list[tuple[str, int]] = [(title, 22)]
    lines.extend((line, 12) for line in summary)

    for day in trip.get("itinerary", []):
        lines.append((f"Day {day['dayNumber']}", 18))
        if day.get("items"):
            for item in day["items"]:
                lines.append((item["name"], 13))
                lines.append((
                    f"{item['startTime']} - {item['endTime']} | {item['type'].replace('_', ' ').title()} | {trip['currency']} {float(item['cost']):.2f}",
                    11,
                ))
        else:
            lines.append(("No activities planned yet.", 11))
        lines.append(("", 10))

    pages = paginate_pdf_lines(lines)
    return assemble_pdf_document(pages)


def paginate_pdf_lines(lines: list[tuple[str, int]]) -> list[list[tuple[str, int]]]:
    pages: list[list[tuple[str, int]]] = []
    current_page: list[tuple[str, int]] = []
    current_y = 790
    bottom_margin = 60

    for text, font_size in lines:
        line_height = max(font_size + 8, 18)
        if current_y - line_height < bottom_margin and current_page:
            pages.append(current_page)
            current_page = []
            current_y = 790
        current_page.append((text, font_size))
        current_y -= line_height

    if current_page:
        pages.append(current_page)
    return pages or [[("Trip export unavailable.", 12)]]


def assemble_pdf_document(pages: list[list[tuple[str, int]]]) -> bytes:
    objects: list[bytes] = []
    total_pages = len(pages)
    catalog_obj = 1
    pages_obj = 2
    font_obj = 3

    content_object_numbers = []
    page_object_numbers = []
    next_obj = 4

    for _page in pages:
        content_object_numbers.append(next_obj)
        page_object_numbers.append(next_obj + 1)
        next_obj += 2

    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    kids = " ".join(f"{obj_num} 0 R" for obj_num in page_object_numbers)
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {total_pages} >>".encode("ascii"))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")

    for index, page in enumerate(pages):
        content_stream = build_page_stream(page).encode("latin-1")
        objects.append(f"<< /Length {len(content_stream)} >>\nstream\n".encode("ascii") + content_stream + b"\nendstream")
        objects.append(
            f"<< /Type /Page /Parent {pages_obj} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 {font_obj} 0 R >> >> /Contents {content_object_numbers[index]} 0 R >>".encode(
                "ascii"
            )
        )

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj_index, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{obj_index} 0 obj\n".encode("ascii"))
        pdf.extend(obj)
        pdf.extend(b"\nendobj\n")

    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))

    pdf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_obj} 0 R >>\nstartxref\n{xref_offset}\n%%EOF".encode(
            "ascii"
        )
    )
    return bytes(pdf)


def build_page_stream(page: list[tuple[str, int]]) -> str:
    y = 790
    commands = ["BT"]
    for text, font_size in page:
        safe_text = pdf_escape(text or " ")
        commands.append(f"/F1 {font_size} Tf")
        commands.append(f"1 0 0 1 50 {y} Tm")
        commands.append(f"({safe_text}) Tj")
        y -= max(font_size + 8, 18)
    commands.append("ET")
    return "\n".join(commands)


def pdf_escape(value: str) -> str:
    return (
        value.replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
    )


def slugify_filename(value: str) -> str:
    pieces = [
        "".join(char.lower() for char in part if char.isalnum())
        for part in value.split()
    ]
    cleaned = "-".join(piece for piece in pieces if piece)
    return cleaned or "trip"


@app.errorhandler(400)
@app.errorhandler(401)
@app.errorhandler(403)
@app.errorhandler(404)
def handle_http_error(error: Any) -> Any:
    description = getattr(error, "description", None)
    if isinstance(description, dict):
        return jsonify(description), error.code
    return jsonify({"error": description or "Request failed."}), error.code


if __name__ == "__main__":
    app.run(debug=True)
