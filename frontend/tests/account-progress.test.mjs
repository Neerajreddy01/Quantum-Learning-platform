/** PostgreSQL verification for the focused progress repair; no hosted writes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const repair = await readFile(new URL('../../supabase/migrations/202609090003_account_progress.sql', import.meta.url), 'utf8');
const bootstrap = await readFile(new URL('../../supabase/migrations/202609090001_account_workspaces.sql', import.meta.url), 'utf8');
const alice = '11111111-1111-4111-8111-111111111111', bob = '22222222-2222-4222-8222-222222222222';
async function database() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth,public to anon,authenticated,service_role;`);
  await db.query('insert into auth.users values ($1),($2)', [alice,bob]);
  return db;
}
async function asUser(db,id,fn) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  try { await fn(); } finally { await db.exec('reset role'); }
}

test('repair creates exactly the progress schema without changing existing profiles/circuits or their rows', async () => {
  const db = await database();
  try {
    await db.exec(`create table profiles(id uuid primary key, username text, avatar_url text,
      created_at timestamptz, display_name text, updated_at timestamptz);
      create table saved_circuits(id uuid primary key, user_id uuid, name text, circuit_data jsonb,
      created_at timestamptz, title text, description text, version integer, updated_at timestamptz);`);
    await db.query('insert into profiles(id,username) values ($1,$2)', [alice,'untouched']);
    const before = await db.query("select oid from pg_class where relname in ('profiles','saved_circuits') order by relname");
    const row = await db.query('select * from profiles');
    await db.exec(repair);
    assert.deepEqual(await db.query('select * from profiles'), row);
    assert.deepEqual(await db.query("select oid from pg_class where relname in ('profiles','saved_circuits') order by relname"), before);
    assert.equal((await db.query("select count(*)::int as n from pg_class where relname in ('lesson_progress','challenge_progress') and relrowsecurity")).rows[0].n, 2);
    assert.deepEqual((await db.query('select lesson_id,completed_at,source from lesson_progress where user_id=$1 limit 4', [alice])).rows, []);
    assert.deepEqual((await db.query('select submission_id,challenge_id,score,target_achieved,created_at from challenge_progress where user_id=$1 order by created_at desc limit 100',[alice])).rows, []);
  } finally { await db.close(); }
});

test('progress owner SELECT and denial of direct score writes apply to both users', async () => {
  const db = await database();
  try {
    await db.exec(repair);
    await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'phase')", [alice]);
    await asUser(db,alice,async () => {
      assert.equal((await db.query('select * from lesson_progress')).rows.length, 1);
      await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'measurement')",[alice]), /permission denied/);
      await assert.rejects(db.query('update challenge_progress set score=100'), /permission denied/);
    });
    await asUser(db,bob,async () => assert.equal((await db.query('select * from lesson_progress')).rows.length, 0));
    await db.exec('set role anon');
    await assert.rejects(db.query('select * from lesson_progress'), /permission denied/);
    await assert.rejects(db.query('select * from challenge_progress'), /permission denied/);
  } finally { await db.close(); }
});

test('server inserts retain canonical constraints and immutable retry semantics', async () => {
  const db = await database();
  try {
    await db.exec(repair);
    await db.exec('set role service_role');
    await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'phase')", [alice]);
    await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'phase') on conflict do nothing", [alice]);
    assert.equal((await db.query('select count(*)::int as n from lesson_progress')).rows[0].n, 1);
    await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'unknown')",[alice]), /check constraint/);
    await assert.rejects(db.query('delete from lesson_progress'), /permission denied/);
    await assert.rejects(db.query('update challenge_progress set score=0'), /permission denied/);
    await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ('00000000-0000-0000-0000-000000000000','phase')"), /foreign key constraint/);
  } finally { await db.close(); }
});

test('100-attempt limit is real and an existing submission can be retried at capacity', async () => {
  const db = await database();
  try {
    await db.exec(repair);
    await db.query("insert into challenge_progress(user_id,submission_id,challenge_id,score,target_achieved,circuit_data,circuit_digest) select $1,n::text,'bell',0,false,'{}',repeat('a',64) from generate_series(1,100) n", [alice]);
    const insert = "insert into challenge_progress(user_id,submission_id,challenge_id,score,target_achieved,circuit_data,circuit_digest) values ($1,$2,'bell',0,false,'{}',repeat('a',64))";
    await assert.rejects(db.query(insert,[alice,'overflow']), /QLP_LIMIT/);
    await db.query(insert + ' on conflict do nothing',[alice,'1']);
    assert.equal((await db.query('select count(*)::int as n from challenge_progress')).rows[0].n, 100);
  } finally { await db.close(); }
});

test('incompatible existing schema causes an atomic rollback, not table replacement', async () => {
  const db = await database();
  try {
    await db.exec('create table lesson_progress(legacy_marker text)');
    await db.query('insert into lesson_progress values ($1)', ['preserve']);
    await assert.rejects(db.exec(repair), /Incompatible progress table schema/);
    await db.exec('rollback');
    assert.deepEqual((await db.query('select * from lesson_progress')).rows, [{legacy_marker:'preserve'}]);
    assert.equal((await db.query("select to_regclass('public.challenge_progress') as present")).rows[0].present, null);
  } finally { await db.close(); }
});

test('existing canonical schema is supported; restrictive guards constrain broad legacy policies and column grants', async () => {
  const db = await database();
  try {
    await db.exec(bootstrap);
    await db.exec('create policy legacy_broad_read on lesson_progress for select to authenticated using (true); grant insert(user_id,lesson_id) on lesson_progress to authenticated;');
    await db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'phase')", [alice]);
    await db.exec(repair);
    await asUser(db,bob,async () => assert.equal((await db.query('select * from lesson_progress')).rows.length,0));
    await asUser(db,alice,async () => {
      assert.equal((await db.query('select * from lesson_progress')).rows.length,1);
      await assert.rejects(db.query("insert into lesson_progress(user_id,lesson_id) values ($1,'measurement')",[alice]), /permission denied/);
    });
    assert.equal((await db.query("select count(*)::int as n from pg_policies where policyname='legacy_broad_read'")).rows[0].n,1);
  } finally { await db.close(); }
});
