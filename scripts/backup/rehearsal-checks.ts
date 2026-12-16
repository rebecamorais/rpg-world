/**
 * Used by rehearse.sh: `seed` fills the source stack with invented data, `check` proves the restored
 * stack behaves like the original. It only talks to a Supabase on this computer.
 */
import { type SupabaseClient, createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const {
  SUPABASE_URL: url = '',
  SUPABASE_SERVICE_ROLE_KEY: key = '',
  SUPABASE_ANON_KEY: anon = '',
} = process.env;
assert.match(
  url,
  /^http:\/\/(127\.0\.0\.1|localhost):/,
  'the rehearsal only runs on this computer',
);

const PASSWORD = 'synthetic-only-1';
const EMAIL = 'restored@example.test';
const options = { auth: { persistSession: false } };
const admin = createClient(url, key, options);

const image = () =>
  sharp({ create: { width: 8, height: 8, channels: 3, background: '#aa3333' } })
    .png()
    .toBuffer();

async function signUp(client: SupabaseClient, email: string) {
  const { data, error } = await client.auth.signUp({ email, password: PASSWORD });
  assert.ifError(error);
  assert.ok(data.user);
  return data.user.id;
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
  assert.equal(data?.length, 1);
  assert.ok(data[0].username);
}

async function seed() {
  const client = createClient(url, anon, options);
  const id = await signUp(client, EMAIL);
  assert.ifError((await upload(client, `${id}/avatar`)).error);
  console.log('Seeded one invented user with one image.');
}

async function check() {
  const passed = (what: string) => console.log(`  ok  ${what}`);

  const restored = createClient(url, anon, options);
  const login = await restored.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });
  assert.ifError(login.error);
  assert.ok(login.data.user);
  const restoredId = login.data.user.id;
  await assertOneProfile(restoredId);
  passed('a restored user signs in with the old password and has one profile');

  const served = await fetch(`${url}/storage/v1/object/public/avatars/${restoredId}/avatar`);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await served.arrayBuffer()), await image());
  passed('the restored image is served, byte for byte');

  const fresh = createClient(url, anon, options);
  const freshId = await signUp(fresh, 'fresh@example.test');
  await assertOneProfile(freshId);
  passed('a new sign-up gets a profile (trigger on auth.users)');

  assert.ifError((await upload(restored, `${restoredId}/avatar`)).error);
  assert.ifError((await upload(fresh, `${freshId}/avatar`)).error);
  assert.ok(
    (await upload(fresh, `${restoredId}/avatar`)).error,
    "uploaded into someone else's folder",
  );
  passed('people upload to their own folder and only there (policies on storage.objects)');
}

await (process.argv[2] === 'seed' ? seed() : check());
