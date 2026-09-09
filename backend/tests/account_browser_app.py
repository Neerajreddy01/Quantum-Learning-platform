"""Explicit E2E entrypoint: Supabase Auth/PostgREST DOUBLE; real quantum services.

Not imported by app.main, not selectable with product environment variables.
Only synthetic @example.test accounts are supported. Never use this as a server.
"""
import httpx2
from fastapi import Request
from fastapi.responses import Response
from starlette.middleware.cors import CORSMiddleware

from account_double import PUBLIC, SECRET, SupabaseDouble
from app.core.account_config import AccountSettings
from app.core.config import Settings
from app.main import create_app
from app.services.accounts import Accounts


def create_test_app():
    double = SupabaseDouble()
    settings = AccountSettings(_env_file=None, url='http://127.0.0.1:8001', publishable_key=PUBLIC, secret_key=SECRET)
    app = create_app(Settings(_env_file=None, cors_origins=[]), account_settings=settings)
    app.state.accounts = Accounts(settings, httpx2.MockTransport(double))
    app.add_middleware(CORSMiddleware, allow_origins=['http://127.0.0.1:5174'], allow_methods=['GET','POST'], allow_headers=['Content-Type','Authorization','apikey','x-supabase-api-version','x-client-info'])

    @app.api_route('/auth/v1/{path:path}', methods=['GET','POST'])
    async def auth_double(path: str, request: Request):
        body = await request.body()
        result = double(httpx2.Request(request.method, str(request.url), headers=dict(request.headers), content=body))
        return Response(content=result.content, status_code=result.status_code, media_type='application/json')

    return app
