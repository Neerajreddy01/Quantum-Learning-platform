import asyncio
from copy import deepcopy
from uuid import uuid4

import httpx2
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from account_double import ALICE, BOB, PUBLIC, SECRET, SupabaseDouble
from app.core.account_config import AccountSettings
from app.core.config import Settings
from app.main import create_app
from app.services.accounts import Accounts, AccountFailure

BELL = {"numQubits": 2, "shots": 1024, "backend": "qiskit", "seedSimulator": 42,
        "gates": [{"id": "h", "type": "h", "targets": [0], "controls": []},
                  {"id": "cx", "type": "cx", "targets": [1], "controls": [0]}]}


def settings(**updates):
    return AccountSettings(_env_file=None, **{"url": "https://project.supabase.co", "publishable_key": PUBLIC, "secret_key": SECRET, **updates})


@pytest.fixture
def account():
    double = SupabaseDouble()
    app = create_app(Settings(_env_file=None), account_settings=settings())
    app.state.accounts = Accounts(settings(), httpx2.MockTransport(double))
    tokens = {uid: {"Authorization": "Bearer " + double.session(uid)["access_token"]} for uid in (ALICE, BOB)}
    with TestClient(app) as client:
        yield client, double, tokens


def payload(**updates):
    return {"id": str(uuid4()), "title": "Bell experiment", "description": "H q0; CX q0→q1", "circuitData": deepcopy(BELL), **updates}


def test_config_exposes_only_public_key_and_unconfigured_guest_routes_work():
    with TestClient(create_app(Settings(_env_file=None), account_settings=settings())) as client:
        response = client.get('/api/account/config')
        assert response.status_code == 200 and SECRET not in response.text
        assert response.json()["publishableKey"] == PUBLIC
        assert response.headers["Cache-Control"] == "no-store"
    with TestClient(create_app(Settings(_env_file=None), account_settings=AccountSettings(_env_file=None))) as client:
        assert client.get('/api/account/config').json()["configured"] is False
        assert client.get('/api/health').status_code == 200
        assert client.get('/api/algorithms').status_code == 200
        assert client.get('/api/challenges').status_code == 200
        assert client.get('/api/account/circuits', headers={"Authorization": "Bearer fake"}).status_code == 503


@pytest.mark.parametrize("path,method", [("/profile", "get"), ("/profile", "patch"), ("/circuits", "get"), ("/circuits", "post"),
    ("/circuits/11111111-1111-4111-8111-111111111111", "get"), ("/circuits/11111111-1111-4111-8111-111111111111?version=1", "delete"),
    ("/progress", "get"), ("/progress/lessons", "post"), ("/progress/challenges", "post")])
@pytest.mark.parametrize("authorization", [None, "Basic forged", "Bearer forged", "Bearer ", "Bearer with space", "Bearer " + "x" * 8193])
def test_all_personal_endpoints_require_verified_supabase_identity(account, path, method, authorization):
    client, double, _ = account
    response = client.request(method, '/api/account' + path, headers={"Authorization": authorization} if authorization else {})
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert not any('/rest/v1/' in str(call.url) for call in double.calls)


@pytest.mark.parametrize("backend", ["qiskit", "pennylane"])
def test_bell_create_retry_list_get_update_delete_and_real_simulation(account, backend):
    client, double, tokens = account
    body = payload(); body["circuitData"]["backend"] = backend
    created = client.post('/api/account/circuits', headers=tokens[ALICE], json=body)
    assert created.status_code == 201, created.text
    row = created.json(); assert row["userId"] == ALICE and row["circuitData"] == body["circuitData"] and row["version"] == 1
    assert client.post('/api/account/circuits', headers=tokens[ALICE], json=body).json() == row
    assert len(client.get('/api/account/circuits', headers=tokens[ALICE]).json()) == 1
    result = client.post('/api/simulate', json=row["circuitData"])
    assert result.status_code == 200
    assert result.json()["probabilities"] == pytest.approx({"00": .5, "01": 0, "10": 0, "11": .5}, abs=1e-10)
    url = '/api/account/circuits/' + row["id"]
    update = {k: v for k, v in body.items() if k != "id"} | {"title": "Bell revised", "version": 1}
    changed = client.patch(url, headers=tokens[ALICE], json=update)
    assert changed.status_code == 200, changed.text
    assert changed.json()["version"] == 2
    assert client.patch(url, headers=tokens[ALICE], json=update).status_code == 409
    assert client.delete(url + '?version=1', headers=tokens[ALICE]).status_code == 409
    assert client.delete(url + '?version=2', headers=tokens[ALICE]).status_code == 204
    assert client.get(url, headers=tokens[ALICE]).status_code == 404
    for call in double.calls:
        if call.method in ('PATCH', 'DELETE') and '/rest/v1/' in str(call.url): assert call.url.params["user_id"] == f'eq.{ALICE}'


def test_cross_user_reads_writes_id_collision_and_profile_are_isolated(account):
    client, double, tokens = account
    body = payload(); assert client.post('/api/account/circuits', json=body, headers=tokens[ALICE]).status_code == 201
    url = '/api/account/circuits/' + body['id']
    assert client.get('/api/account/circuits', headers=tokens[BOB]).json() == []
    assert client.get(url, headers=tokens[BOB]).status_code == 404
    assert client.delete(url + '?version=1', headers=tokens[BOB]).status_code == 404
    update = {k:v for k,v in body.items() if k != 'id'} | {'version': 1}
    assert client.patch(url, json=update, headers=tokens[BOB]).status_code == 404
    assert client.post('/api/account/circuits', json=body, headers=tokens[BOB]).status_code == 404
    for uid in (ALICE, BOB):
        assert client.get('/api/account/profile', headers=tokens[uid]).json()['id'] == uid
    assert client.patch('/api/account/profile', json={'displayName':'Alice only'}, headers=tokens[ALICE]).json()['displayName'] == 'Alice only'
    assert client.get('/api/account/profile', headers=tokens[BOB]).json()['displayName'] == ''
    assert client.patch('/api/account/profile', json={'displayName':'spoof', 'id':ALICE}, headers=tokens[BOB]).status_code == 422


@pytest.mark.parametrize('change', [{'userId': BOB}, {'title':' '}, {'title':'x'*121}, {'description':'x'*2001}, {'score':100}, {'circuitData':{}}, {'id':'bad'}])
def test_invalid_save_fields_never_reach_database(account, change):
    client, double, tokens = account
    assert client.post('/api/account/circuits', json=payload(**change), headers=tokens[ALICE]).status_code == 422
    assert double.tables['saved_circuits'] == []


@pytest.mark.parametrize('change', [{'backend':'fake'}, {'numQubits':4}, {'shots':0}, {'gates':[{'id':'bad','type':'rx','targets':[0],'controls':[]}]}, {'gates':[{'id':str(i),'type':'h','targets':[0],'controls':[]} for i in range(257)]}])
def test_canonical_validation_is_shared(account, change):
    client, _, tokens = account
    assert client.post('/api/account/circuits', json=payload(circuitData=BELL | change), headers=tokens[ALICE]).status_code == 422


def test_progress_is_explicit_idempotent_isolated_and_challenges_are_regraded(account):
    client, _, tokens = account
    assert client.get('/api/account/progress', headers=tokens[ALICE]).json() == {'lessons':[], 'attempts':[]}
    for _ in range(2): assert client.post('/api/account/progress/lessons', headers=tokens[ALICE], json={'lessonId':'superposition'}).status_code == 204
    body = {'challengeId':'bell', 'submissionId':'test-attempt', 'circuit':BELL}
    for _ in range(2):
        response = client.post('/api/account/progress/challenges', headers=tokens[ALICE], json=body)
        assert response.status_code == 200, response.text
        assert response.json()['score'] == 100
    record = client.get('/api/account/progress', headers=tokens[ALICE]).json()
    assert len(record['lessons']) == 1 and len(record['attempts']) == 1
    assert record['attempts'][0]['targetAchieved'] is True
    assert record['lessons'][0]['source'] == 'self-reported-lesson-completion'
    assert client.get('/api/account/progress', headers=tokens[BOB]).json() == {'lessons':[], 'attempts':[]}
    assert client.post('/api/account/progress/challenges', headers=tokens[ALICE], json=body | {'score':100}).status_code == 422
    assert client.post('/api/account/progress/challenges', headers=tokens[ALICE], json=body | {'circuit':BELL | {'gates':[]}}).status_code == 409
    bad = client.post('/api/account/progress/challenges', headers=tokens[ALICE], json=body | {'submissionId':'bad-attempt', 'circuit':BELL | {'gates':[]}})
    assert bad.json()['score'] < 100


@pytest.mark.parametrize('legacy_name', [None, '', 'Existing name'])
def test_legacy_profile_name_is_a_string_without_rewriting_stored_data(account, legacy_name):
    client, double, tokens = account
    row = {'id': ALICE, 'display_name': legacy_name, 'username': 'legacy-user',
           'avatar_url': None, 'created_at': None, 'updated_at': None}
    double.tables['profiles'] = [deepcopy(row)]
    response = client.get('/api/account/profile', headers=tokens[ALICE])
    assert response.status_code == 200
    assert response.json()['displayName'] == (legacy_name or '')
    assert response.json()['username'] == 'legacy-user'
    assert response.json()['createdAt'] is None  # no fabricated timestamps
    assert double.tables['profiles'][0] == row
    assert all(call.method == 'GET' for call in double.calls)


@pytest.mark.parametrize('table', ['lesson_progress', 'challenge_progress'])
@pytest.mark.parametrize('code,status', [('PGRST205',404),('PGRST204',400),('42P01',404),('42703',400)])
def test_progress_schema_failures_are_not_empty_success_or_response_validation(account, caplog, table, code, status):
    client, double, tokens = account
    seen = []
    def handle(request):
        if request.url.path == '/rest/v1/' + table:
            seen.append(request)
            return httpx2.Response(status, json={'code':code, 'message':'sensitive row/secret', 'details':SECRET})
        return double(request)
    client.app.state.accounts.transport = httpx2.MockTransport(handle)
    response = client.get('/api/account/progress', headers=tokens[ALICE])
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'account_schema_not_ready'
    assert 'lessons' not in response.json() and 'attempts' not in response.json()
    assert 'sensitive row/secret' not in response.text + caplog.text
    assert SECRET not in response.text + caplog.text
    assert code in caplog.text
    assert seen[0].url.params['user_id'] == 'eq.' + ALICE
    assert seen[0].headers['Authorization'] == tokens[ALICE]['Authorization']
    assert seen[0].headers['apikey'] == PUBLIC  # user-token read; never service-role fallback
    assert client.app.state.accounts.active == 0


@pytest.mark.parametrize('path', ['/profile', '/progress'])
def test_invalid_database_response_is_distinct_and_does_not_expose_rows(account, caplog, capsys, path):
    client, double, tokens = account
    def handle(request):
        if request.url.path in ('/rest/v1/profiles', '/rest/v1/lesson_progress'):
            return httpx2.Response(200, json=[{'private_record':SECRET}])
        return double(request)
    client.app.state.accounts.transport = httpx2.MockTransport(handle)
    response = client.get('/api/account' + path, headers=tokens[ALICE])
    assert response.status_code == 502
    assert response.json()['error']['code'] == 'invalid_account_response'
    assert SECRET not in response.text + caplog.text + capsys.readouterr().out
    assert 'private_record' not in response.text + caplog.text
    assert client.app.state.accounts.active == 0


def test_unexpected_account_exception_is_sanitized(account, caplog, capsys):
    client, _, tokens = account
    def fail(request):
        raise RuntimeError('private exception ' + SECRET)
    client.app.state.accounts.transport = httpx2.MockTransport(fail)
    response = client.get('/api/account/profile', headers=tokens[ALICE])
    assert response.status_code == 503
    assert response.json()['error']['code'] == 'account_unavailable'
    assert SECRET not in response.text + caplog.text + capsys.readouterr().out
    assert 'private exception' not in response.text + caplog.text


def test_body_limit_pagination_identity_expiry_and_busy_budget(account):
    client, double, tokens = account
    assert client.post('/api/account/circuits', headers=tokens[ALICE], content=b'x'*65537).status_code == 413
    assert client.get('/api/account/circuits?offset=101', headers=tokens[ALICE]).status_code == 422
    client.app.state.accounts.active = 8
    assert client.get('/api/account/profile', headers=tokens[ALICE]).status_code == 429
    client.app.state.accounts.active = 0
    double.tokens.clear()
    assert client.get('/api/account/profile', headers=tokens[ALICE]).status_code == 401


@pytest.mark.parametrize('kind,status', [('auth',401),('timeout',504),('network',502),('json',502),('large',502),('redirect',503)])
def test_safe_provider_failures_and_admission_cleanup(kind, status):
    def handle(request):
        if kind == 'timeout': raise httpx2.ReadTimeout('private secret response', request=request)
        if kind == 'network': raise httpx2.ConnectError('private secret response', request=request)
        if kind == 'auth': return httpx2.Response(401, text='private secret response')
        if kind == 'json': return httpx2.Response(200, text='private secret response')
        if kind == 'large': return httpx2.Response(200, content=b'x'*(2*1024*1024+1))
        return httpx2.Response(302, headers={'Location':'https://evil.invalid'})
    app = create_app(Settings(_env_file=None), account_settings=settings())
    app.state.accounts = Accounts(settings(), httpx2.MockTransport(handle))
    with TestClient(app) as client:
        response = client.get('/api/account/profile', headers={'Authorization':'Bearer not-real'})
        assert response.status_code == status
        assert 'private secret' not in response.text and SECRET not in response.text
        assert app.state.accounts.active == 0


@pytest.mark.parametrize('url', ['http://remote.test', 'https://user:password@project.test', 'https://project.test/path', 'https://project.test?key=secret', 'https://project.test#secret'])
def test_configuration_rejects_insecure_origins(url):
    with pytest.raises(ValidationError): settings(url=url)


def test_private_keys_cannot_be_public_configuration_or_representations():
    assert SECRET not in repr(settings()) and PUBLIC not in repr(settings())
    with pytest.raises(ValidationError) as exc: settings(publishable_key=SECRET)
    assert SECRET not in str(exc.value)


def test_account_cors_allows_only_configured_origin_and_authorization_header():
    with TestClient(create_app(Settings(_env_file=None, cors_origins=['https://app.test']), account_settings=settings())) as client:
        headers = {'Origin':'https://app.test','Access-Control-Request-Method':'PATCH','Access-Control-Request-Headers':'Authorization,Content-Type'}
        assert client.options('/api/account/profile', headers=headers).status_code == 200
        assert client.options('/api/health', headers=headers).status_code == 400
        assert client.options('/api/account/profile', headers=headers | {'Origin':'https://evil.test'}).status_code == 400
