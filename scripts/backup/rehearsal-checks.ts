/**
 * Used by the rehearsals. `seed` fills the local source stack with invented data; `preflight` asks the
 * target if it accepts our keys; `check` proves the restored target behaves like the original.
 *
 *   rehearsal-checks.ts seed
 *   rehearsal-checks.ts preflight|check [address of the hosted project]
 *
 * A project outside this computer goes through the same refusals as in rehearse-hosted.sh. With
 * REHEARSAL_RESULTS, what passed and failed also goes to that file, for the report.
 */
import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import sharp from 'sharp';

import { redact, refusal } from './hosted-target';
import { assertNothing, assertRefused } from './policy-refusal';
import { type CheckId } from './rehearsal-report';
import { readTarget } from './rehearsal-target';
import { within } from './time-limit';

const [command, address = ''] = process.argv.slice(2);
const {
  SUPABASE_URL: url = '',
  SUPABASE_SERVICE_ROLE_KEY: key = '',
  SUPABASE_ANON_KEY: anon = '',
  REHEARSAL_RESULTS: results,
} = process.env;
const target = readTarget(address);

if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  assert.notEqual(command, 'seed', 'the source of a rehearsal is always on this computer');
  assert.equal(refusal(target), null);
}

const PASSWORD = 'synthetic-only-1';
const EMAIL = 'restored@example.test';
const MEMBER_EMAIL = 'member@example.test';
const CHARACTER = 'Rehearsal character';

const REQUEST_MS = 20_000;
const CHECK_MS = 90_000;
const limitedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: AbortSignal.timeout(REQUEST_MS) });
const options = { auth: { persistSession: false }, global: { fetch: limitedFetch } };
const admin = createClient(url, key, options);
const visitors: SupabaseClient[] = [];
function visitor() {
  const client = createClient(url, anon, options);
  visitors.push(client);
  return client;
}

const image = () =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: '#aa3333' } })
    .png()
    .toBuffer();

interface Person {
  client: SupabaseClient;
  id: string;
}

async function signUp(email: string): Promise<Person> {
  const client = visitor();
  const { data, error } = await client.auth.signUp({ email, password: PASSWORD });
  assert.ifError(error);
  assert.ok(data.user);
  return { client, id: data.user.id };
}

async function signIn(email: string): Promise<Person> {
  const client = visitor();
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  assert.ifError(error);
  assert.ok(data.user);
  return { client, id: data.user.id };
}

const upload = async (client: SupabaseClient, path: string) =>
  client.storage.from('avatars').upload(path, await image(), {
    contentType: 'image/png',
    cacheControl: '60',
    upsert: true,
  });

// The sign-up trigger picks a random username, so only its existence can be checked here.
async function assertOneProfile(id: string) {
  const { data, error } = await admin.from('profile').select('username').eq('id', id);
  assert.ifError(error);
  assert.equal(data?.length, 1, `has ${data?.length ?? 0} profiles instead of one`);
  assert.ok(data[0].username);
}

const partyOf = (ownerId: string) =>
  admin.from('parties').select('id').eq('gm_id', ownerId).single<{ id: string }>();

async function seed() {
  const owner = await signUp(EMAIL);
  assert.ifError((await upload(owner.client, `${owner.id}/avatar`)).error);
  const character = { owner_id: owner.id, name: CHARACTER };
  assert.ifError((await owner.client.from('characters').insert(character)).error);

  const member = await signUp(MEMBER_EMAIL);
  const party = { name: 'Rehearsal party', gm_id: owner.id };
  assert.ifError((await owner.client.from('parties').insert(party)).error);
  const { data, error } = await partyOf(owner.id);
  assert.ifError(error);
  const membership = { party_id: data?.id, user_id: member.id, status: 'active' };
  assert.ifError((await admin.from('party_members').insert(membership)).error);
  console.log('Seeded two invented people with one image, one character and one party.');
}

/** Subscribes to the party's private channel as the app does, and answers what Realtime said. */
async function listen(client: SupabaseClient, topic: string, onNotice = () => {}) {
  await client.realtime.setAuth();
  const channel = client
    .channel(topic, { config: { private: true } })
    .on('broadcast', { event: 'party' }, onNotice);
  return new Promise<{ channel: typeof channel; status: string; error?: Error }>((resolve) => {
    channel.subscribe((status, error) => resolve({ channel, status, error }));
  });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function preflight() {
  const users = await admin.auth.admin.listUsers({ perPage: 1 });
  assert.ifError(users.error);
  const buckets = await admin.storage.listBuckets();
  assert.ifError(buckets.error);
  // Through the public key, so a wrong one shows up here and not after the restore
  const health = await limitedFetch(`${url}/auth/v1/health`, { headers: { apikey: anon } });
  assert.equal(health.status, 200, 'Auth refused the public key');
  const { version } = (await health.json()) as { version: string };
  if (results) appendFileSync(results, `version\tauth-target\t${version}\n`);

  // Realtime only creates its tables when somebody connects for the first time. The answer doesn't
  // matter here: rehearse-hosted.sh looks for the table.
  const client = visitor();
  const woken = new Promise((resolve) => client.channel('wake').subscribe(resolve));
  await within(REQUEST_MS, woken).catch(() => {});
}

async function check() {
  let failed = false;
  /** Runs every check even after a failure: one missing policy must not hide another. */
  async function verify(id: CheckId, what: string, run: () => Promise<void>) {
    let passed = true;
    try {
      await within(CHECK_MS, run());
      console.log(`  ok    ${what}`);
    } catch (error) {
      passed = false;
      failed = true;
      const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
      console.log(`  FAIL  ${what}: ${redact(reason, target)}`);
    }
    if (results) appendFileSync(results, `check\t${id}\t${passed ? 'pass' : 'fail'}\n`);
  }

  const owner = { client: visitor(), id: '' };
  await verify('login', 'a restored user signs in with the old password, one profile', async () => {
    Object.assign(owner, await signIn(EMAIL));
    await assertOneProfile(owner.id);
  });

  await verify('image', 'the restored image is served, byte for byte', async () => {
    const served = await limitedFetch(`${url}/storage/v1/object/public/avatars/${owner.id}/avatar`);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), await image());
  });

  const stranger = { client: visitor(), id: '' };
  await verify('signup', 'a new account gets a profile (trigger on auth.users)', async () => {
    // By the admin API: a hosted project asks to confirm the e-mail, and refuses an invented one. It is
    // the same insert into auth.users, so the trigger runs all the same.
    const { data, error } = await admin.auth.admin.createUser({
      email: 'fresh@example.test',
      password: PASSWORD,
      email_confirm: true,
    });
    assert.ifError(error);
    assert.ok(data.user);
    Object.assign(stranger, await signIn('fresh@example.test'));
    await assertOneProfile(stranger.id);
  });

  await verify(
    'storage',
    'people use their own folder and only there (storage.objects)',
    async () => {
      const own = `${owner.id}/avatar`;
      const avatars = stranger.client.storage.from('avatars');
      assert.ifError((await upload(owner.client, own)).error);
      assert.ifError((await upload(stranger.client, `${stranger.id}/avatar`)).error);
      assertRefused(await upload(stranger.client, own), "uploaded into someone else's folder");
      assertNothing(await avatars.list(owner.id), "listed someone else's folder");
      assert.equal((await avatars.list(stranger.id)).data?.length, 1);
      assertNothing(await avatars.remove([own]), "removed someone else's file");
      assertRefused(await upload(visitor(), own), 'uploaded without signing in');
      assert.equal((await owner.client.storage.from('avatars').remove([own])).data?.length, 1);
      assert.ifError((await upload(owner.client, own)).error);
    },
  );

  await verify('rls', "nobody reads or changes someone else's character (RLS)", async () => {
    const characters = ({ client }: { client: SupabaseClient }) =>
      client.from('characters').select('name').eq('owner_id', owner.id);
    const own = await characters(owner);
    assert.ifError(own.error);
    assert.deepEqual(own.data, [{ name: CHARACTER }]);
    const others = await characters(stranger);
    assert.ifError(others.error);
    assert.deepEqual(others.data, [], "read someone else's character");
    assertNothing(await characters({ client: visitor() }), 'read a character without signing in');
    const change = stranger.client.from('characters').update({ name: 'changed' });
    assertNothing(await change.eq('owner_id', owner.id).select('name'), "changed someone else's");
    assert.deepEqual((await characters(owner)).data, [{ name: CHARACTER }], 'changed it');
  });

  const party = await partyOf(owner.id);
  const topic = `party:${party.data?.id}`;
  await verify(
    'realtime-member',
    'a party member hears a change on the private channel',
    async () => {
      assert.ifError(party.error);
      const member = await signIn(MEMBER_EMAIL);
      let notices = 0;
      // A Realtime that has just started refuses at first, or loses the first notices: ask again until
      // the deadline, as the integration tests do (test/helpers/realtime.ts)
      const deadline = Date.now() + 30_000;
      let status = '';
      while (status !== 'SUBSCRIBED' && Date.now() < deadline) {
        const answer = await listen(member.client, topic, () => (notices += 1));
        status = answer.status;
        if (status === 'SUBSCRIBED') break;
        await member.client.removeChannel(answer.channel);
        await pause(500);
      }
      assert.equal(status, 'SUBSCRIBED', `a member was not let in: ${status}`);
      for (let n = 1; notices === 0 && Date.now() < deadline; n += 1) {
        const renamed = { name: `Party ${n}` };
        const { error } = await owner.client
          .from('parties')
          .update(renamed)
          .eq('id', party.data?.id);
        assert.ifError(error);
        await pause(1000);
      }
      assert.ok(notices > 0, 'subscribed, but no notice arrived');
    },
  );

  await verify('realtime-stranger', 'anyone else is refused on the private channel', async () => {
    assert.ifError(party.error);
    for (const { client } of [stranger, { client: visitor() }]) {
      const { status, error } = await listen(client, topic);
      assert.equal(status, 'CHANNEL_ERROR', `expected a refusal, got ${status}`);
      // Refused by the policy, not by a Realtime that is out
      assert.match(error?.message ?? '', /permission/i, 'failed, but not for lack of permission');
    }
  });

  if (failed) process.exitCode = 1;
}

const commands: Record<string, () => Promise<void>> = { seed, preflight, check };
try {
  if (!commands[command]) throw new Error('usage: seed | preflight [address] | check [address]');
  await commands[command]();
} catch (error) {
  console.error(`ERROR: ${redact(error instanceof Error ? error.message : String(error), target)}`);
  process.exitCode = 1;
}
// A Realtime connection still open, as after a check that failed halfway, would keep this running
for (const client of visitors) void client.realtime.disconnect();
process.exit();
