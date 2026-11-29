// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

let db;
const founder = '00000000-0000-4000-8000-000000000001';
const freeMember = '00000000-0000-4000-8000-000000000002';
const proMember = '00000000-0000-4000-8000-000000000003';

async function as(user, sql, params = []) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user || '']);
  await db.exec(user ? 'set role authenticated' : 'set role anon');
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create table auth.users(id uuid primary key, created_at timestamptz default now());
    create table public.profiles(id uuid primary key references auth.users(id), created_at timestamptz default now());
    insert into auth.users(id) values('${founder}');
    insert into public.profiles(id, created_at) values('${founder}', now() - interval '30 days');`);
  await db.exec(await readFile(new URL('../../supabase/migrations/20261130120000_paddle_billing.sql', import.meta.url), 'utf8'));
  // Signups after the migration start without a row (= free).
  await db.exec(`insert into auth.users(id) values('${freeMember}'),('${proMember}');
    insert into public.profiles(id) values('${freeMember}'),('${proMember}');
    insert into public.account_entitlements(user_id, plan, subscription_status, paddle_subscription_id) values('${proMember}','pro','active','sub_1');`);
});

afterAll(async () => { await db?.close(); });

describe('paddle billing migration', () => {
  it('grants founder to existing profiles only', async () => {
    const { rows } = await db.query('select user_id, plan from public.account_entitlements order by user_id');
    expect(rows).toEqual([{ user_id: founder, plan: 'founder' }, { user_id: proMember, plan: 'pro' }]);
  });

  it('lets members read only their own entitlement and never write it', async () => {
    expect((await as(founder, 'select plan from public.account_entitlements')).rows).toEqual([{ plan: 'founder' }]);
    expect((await as(freeMember, 'select plan from public.account_entitlements')).rows).toEqual([]);
    await expect(as(freeMember, "insert into public.account_entitlements(user_id, plan) values($1,'pro')", [freeMember])).rejects.toThrow(/permission denied/);
    await expect(as(founder, "update public.account_entitlements set plan='pro'")).rejects.toThrow(/permission denied/);
    await expect(as(founder, 'delete from public.account_entitlements')).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select * from public.account_entitlements')).rejects.toThrow(/permission denied/);
    await expect(as(founder, 'select * from public.paddle_webhook_events')).rejects.toThrow(/permission denied/);
  });

  it('allows 3 photo analyses a day for a free member, then blocks', async () => {
    const results = [];
    for (let index = 0; index < 4; index += 1) {
      results.push((await as(freeMember, 'select * from public.consume_meal_photo(3)')).rows[0]);
    }
    expect(results.map((row) => [row.allowed, row.remaining])).toEqual([[true, 2], [true, 1], [true, 0], [false, 0]]);
    await expect(as(freeMember, 'insert into public.meal_photo_usage values($1, current_date, 0)', [freeMember])).rejects.toThrow(/permission denied/);
  });

  it('pro and founding members are unlimited and not counted', async () => {
    for (const member of [founder, proMember]) {
      for (let index = 0; index < 5; index += 1) {
        const row = (await as(member, 'select * from public.consume_meal_photo(3)')).rows[0];
        expect(row).toEqual({ allowed: true, remaining: null, unlimited: true });
      }
    }
    expect((await db.query('select count(*)::int as n from public.meal_photo_usage where user_id <> $1', [freeMember])).rows[0].n).toBe(0);
  });

  it('a paused or ended subscription is back on the free allowance', async () => {
    await db.query("update public.account_entitlements set subscription_status='canceled', current_period_ends_at=now() - interval '1 day' where user_id=$1", [proMember]);
    expect((await as(proMember, 'select * from public.consume_meal_photo(3)')).rows[0]).toMatchObject({ allowed: true, remaining: 2, unlimited: false });
  });

  it('visitors without a session cannot call the RPC', async () => {
    await expect(as(null, 'select * from public.consume_meal_photo(3)')).rejects.toThrow(/permission denied/);
  });
});
