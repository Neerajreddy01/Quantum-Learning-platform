"""Explicit Supabase HTTP contract double. NOT an auth implementation or fallback.

Tests execute real FastAPI validation, ownership checks and quantum grading.
Database policies are tested separately using actual PostgreSQL (PGlite).
"""

import base64
from copy import deepcopy
from datetime import datetime, timezone
import json
import hashlib
import time
from uuid import uuid4

import httpx2

ALICE = "11111111-1111-4111-8111-111111111111"
BOB = "22222222-2222-4222-8222-222222222222"
PUBLIC = "sb_publishable_explicit-test-double"
SECRET = "sb_secret_explicit-test-double"


class SupabaseDouble:
    def __init__(self):
        self.tables = {name: [] for name in ["profiles", "saved_circuits", "lesson_progress", "challenge_progress"]}
        self.calls = []
        self.users = {ALICE: "alice@example.test", BOB: "bob@example.test"}
        self.tokens = {}
        self.refresh_tokens = {}
        self.confirmations = {}

    def user(self, uid):
        return {"id": uid, "email": self.users[uid], "role": "authenticated", "aud": "authenticated",
                "is_anonymous": False, "app_metadata": {"provider": "email"}, "user_metadata": {},
                "created_at": "2026-09-09T00:00:00Z", "identities": []}

    def session(self, uid):
        encode = lambda data: base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")
        token = encode({"alg": "HS256", "typ": "JWT"}) + "." + encode({"sub": uid, "role": "authenticated", "exp": int(time.time()) + 3600, "iat": int(time.time()), "nonce": str(uuid4())}) + ".explicit-test-double-not-a-signature"
        refresh = "test-refresh-" + str(uuid4())
        self.tokens[token] = uid; self.refresh_tokens[refresh] = uid
        return {"access_token": token, "token_type": "bearer", "expires_in": 3600, "expires_at": int(time.time()) + 3600,
                "refresh_token": refresh, "user": self.user(uid)}

    def __call__(self, request):
        self.calls.append(request)
        path, method, params = request.url.path, request.method, dict(request.url.params)
        body = json.loads(request.content) if request.content else {}
        token = request.headers.get("Authorization", "").removeprefix("Bearer ")
        uid = self.tokens.get(token)
        if path.startswith("/auth/v1/"):
            if path.endswith("/user"):
                return httpx2.Response(200, json=self.user(uid)) if uid else httpx2.Response(401, json={"message": "invalid JWT"})
            if path.endswith("/token"):
                if params.get("grant_type") == "pkce":
                    pending = self.confirmations.get(body.get("auth_code"))
                    challenge = base64.urlsafe_b64encode(hashlib.sha256(body.get("code_verifier", "").encode()).digest()).decode().rstrip("=")
                    uid = pending[0] if pending and pending[1] == challenge else None
                elif params.get("grant_type") == "refresh_token":
                    uid = self.refresh_tokens.get(body.get("refresh_token"))
                else:
                    uid = next((i for i, email in self.users.items() if email == body.get("email")), None)
                    if body.get("password") != "quantum-test-password": uid = None
                return httpx2.Response(200, json=self.session(uid)) if uid else httpx2.Response(400, json={"code": "invalid_credentials", "msg": "Invalid credentials"})
            if path.endswith("/signup"):
                uid = str(uuid4()); self.users[uid] = body["email"]
                self.confirmations[uid] = (uid, body.get("code_challenge"))
                return httpx2.Response(200, json=self.user(uid))  # Email confirmation required.
            if path.endswith("/logout"):
                self.tokens.pop(token, None)
                for refresh, owner in list(self.refresh_tokens.items()):
                    if owner == uid: self.refresh_tokens.pop(refresh)
                return httpx2.Response(204)
        table = path.removeprefix("/rest/v1/")
        if table not in self.tables: return httpx2.Response(404)
        admin = request.headers.get("apikey") == SECRET
        if not admin and not uid: return httpx2.Response(401)
        owner_field = "id" if table == "profiles" else "user_id"
        rows = self.tables[table]
        def matches(row):
            return (admin or row[owner_field] == uid) and all(
                str(row.get(k)) == v[3:] for k, v in params.items() if v.startswith("eq."))
        selected = [r for r in rows if matches(r)]
        now = datetime.now(timezone.utc).isoformat()
        if method == "GET":
            if params.get("order"): selected = sorted(selected, key=lambda row: row.get("updated_at", row.get("created_at", "")), reverse=True)
            selected = selected[int(params.get("offset", 0)):][:int(params.get("limit", 1000))]
            if "select" in params: selected = [{k: r[k] for k in params["select"].split(",")} for r in selected]
            return httpx2.Response(200, json=deepcopy(selected))
        if not admin: return httpx2.Response(403)
        if method == "POST":
            fields = params.get("on_conflict", "id").split(",")
            if any(all(r.get(k) == body.get(k) for k in fields) for r in rows): return httpx2.Response(201, json=[])
            row = {"created_at": now, **body}
            if table in {"profiles", "saved_circuits"}: row["updated_at"] = now
            if table == "saved_circuits": row["version"] = 1
            if table == "lesson_progress": row = {**body, "completed_at": now, "source": "self-reported-lesson-completion"}
            rows.append(row)
            return httpx2.Response(201, json=[deepcopy(row)])
        if method == "PATCH":
            for row in selected:
                row.update(body); row["updated_at"] = now
                if table == "saved_circuits": row["version"] += 1
            return httpx2.Response(200, json=deepcopy(selected))
        if method == "DELETE":
            for row in selected: rows.remove(row)
            return httpx2.Response(200, json=deepcopy(selected))
        return httpx2.Response(405)
