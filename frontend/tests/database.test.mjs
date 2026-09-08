/** Real PostgreSQL WASM execution, not a SQL-string snapshot. Supabase's auth
 * schema/roles are small explicit fixtures; hosted Auth/PostgREST is separate. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const alice = '11111111-1111-4111-8111-111111111111';
const bob = '22222222-2222-4222-8222-222222222222';
const bell = { numQubits: 2, shots: 1024, backend: 'qiskit', seedSimulator: 42,
  gates: [{ id: 'h', type: 'h', targets: [0], controls: [] }, { id: 'cx', type: 'cx', targets: [1], controls: [0] }] };
let savedId;
before(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;`);
  await db.exec(await readFile(new URL('../../supabase/migrations/202609090001_account_workspaces.sql', import.meta.url), 'utf8'));
  await db.query('insert into auth.users values ($1),($2)', [alice, bob]);
  await db.query("insert into profiles(id,display_name) values ($1,'Alice'),($2,'Bob')", [alice, bob]);
  const saved = await db.query('insert into saved_circuits(user_id,title,circuit_data) values ($1,$2,$3) returning id', [alice, 'Bell', JSON.stringify(bell)]);
  savedId = saved.rows[0].id;
  await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'superposition')", [alice]);
  await db.query('insert into challenge_progress(user_id,submission_id,challenge_id,score,target_achieved,circuit_data,circuit_digest) values ($1,$2,$3,100,true,$4,$5)', [alice, 'attempt-1', 'bell-pair', JSON.stringify(bell), 'a'.repeat(64)]);
});
after(() => db.close());
async function asUser(user, fn) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  try { await fn(); } finally { await db.exec('reset role'); }
}

test('migration enables RLS on every personal table', async () => {
  const { rows } = await db.query("select relname,relrowsecurity from pg_class where relname in ('profiles','saved_circuits','lesson_progress','challenge_progress')");
  assert.equal(rows.length, 4); assert.ok(rows.every(r => r.relrowsecurity));
});
test('own reads and two-user isolation across all four tables', async () => {
  await asUser(alice, async () => {
    for (const table of ['profiles','saved_circuits','lesson_progress','challenge_progress']) assert.equal((await db.query(`select * from ${table}`)).rows.length, 1);
  });
  await asUser(bob, async () => {
    assert.equal((await db.query('select * from profiles')).rows[0].id, bob);
    for (const table of ['saved_circuits','lesson_progress','challenge_progress']) assert.equal((await db.query(`select * from ${table}`)).rows.length, 0);
  });
});
test('anonymous role cannot read or mutate personal tables', async () => {
  await db.exec('set role anon');
  try {
    for (const table of ['profiles','saved_circuits','lesson_progress','challenge_progress']) await assert.rejects(db.query(`select * from ${table}`), /permission denied/);
  } finally { await db.exec('reset role'); }
});
test('authenticated clients cannot bypass API validation or forge scores via PostgREST', async () => {
  await asUser(alice, async () => {
    await assert.rejects(db.query('update saved_circuits set circuit_data = $1 where id = $2', ['{}', savedId]), /permission denied/);
    await assert.rejects(db.query('delete from saved_circuits where id = $1', [savedId]), /permission denied/);
    await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'phase')", [alice]), /permission denied/);
    await assert.rejects(db.query('update challenge_progress set score=100'), /permission denied/);
    await assert.rejects(db.query('insert into profiles(id) values ($1)', [alice]), /permission denied/);
  });
});
test('canonical Bell JSON round-trips unchanged; version/timestamps are database-owned', async () => {
  const before = (await db.query('select * from saved_circuits where id=$1', [savedId])).rows[0];
  assert.deepEqual(before.circuit_data, bell);
  await db.exec('set role service_role');
  try {
    const { rows } = await db.query('update saved_circuits set title=$1, version=999, user_id=$2 where id=$3 and user_id=$4 and version=1 returning *', ['Bell renamed', bob, savedId, alice]);
    assert.equal(rows[0].version, 2); assert.equal(rows[0].user_id, alice);
    assert.deepEqual(rows[0].created_at, before.created_at);
    assert.equal((await db.query('update saved_circuits set title=$1 where id=$2 and user_id=$3 and version=1 returning id', ['late', savedId, alice])).rows.length, 0);
  } finally { await db.exec('reset role'); }
});
test('immutable progress insert retries preserve prior completion and score', async () => {
  await db.exec('set role service_role');
  try {
    await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'superposition') on conflict do nothing", [alice]);
    await db.query('insert into challenge_progress(user_id,submission_id,challenge_id,score,target_achieved,circuit_data,circuit_digest) values ($1,$2,$3,0,false,$4,$5) on conflict do nothing', [alice, 'attempt-1', 'bell-pair', JSON.stringify(bell), 'b'.repeat(64)]);
    assert.equal((await db.query('select score from challenge_progress')).rows[0].score, 100);
    await assert.rejects(db.query('delete from challenge_progress'), /permission denied/);
    await assert.rejects(db.query('update lesson_progress set completed_at=now()'), /permission denied/);
  } finally { await db.exec('reset role'); }
});
test('row and storage limits reject excess data; duplicate save remains idempotent at capacity', async () => {
  await db.query("insert into saved_circuits(user_id,title,circuit_data) select $1,'bounded','{}' from generate_series(1,99)", [alice]);
  await assert.rejects(db.query("insert into saved_circuits(user_id,title,circuit_data) values ($1,'overflow','{}')", [alice]), /QLP_LIMIT/);
  await db.query("insert into saved_circuits(id,user_id,title,circuit_data) values ($1,$2,'retry','{}') on conflict do nothing", [savedId, alice]);
  await assert.rejects(db.query("insert into saved_circuits(user_id,title,circuit_data) values ($1,'','{}')", [bob]), /check constraint/);
  await assert.rejects(db.query("insert into saved_circuits(user_id,title,circuit_data) values ($1,'oversized',$2)", [bob, JSON.stringify({ text: 'x'.repeat(65536) })]), /check constraint/);
  await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'unknown')", [bob]), /check constraint/);
});
test('deleting an auth identity cascades only its own personal records', async () => {
  await db.query('delete from auth.users where id=$1', [alice]);
  for (const table of ['saved_circuits','lesson_progress','challenge_progress']) assert.equal((await db.query(`select * from ${table}`)).rows.length, 0);
  assert.equal((await db.query('select id from profiles')).rows[0].id, bob);
});
