import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DATABASE_URL = process.env.DATABASE_URL;

let SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_ANON_KEY) {
  const clientEnvPath = path.resolve(process.cwd(), '../client/.env.local');
  if (fs.existsSync(clientEnvPath)) {
    const content = fs.readFileSync(clientEnvPath, 'utf8');
    const match = content.match(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)$/m);
    if (match) SUPABASE_ANON_KEY = match[1].trim().replace(/^["']|["']$/g, '');
  }
}

const TEST_PORT = 5098;
const API_BASE = `http://localhost:${TEST_PORT}`;

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const sql = postgres(DATABASE_URL, { prepare: false });

async function api(pathUrl, token, options = {}) {
  const res = await fetch(`${API_BASE}${pathUrl}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('Server did not become healthy in time.');
}

async function run() {
  const serverProc = spawn('npx', ['tsx', 'src/index.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(TEST_PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const createdUserIds = [];
  const createdGigIds = [];
  const supaClients = {};

  try {
    await waitForServer(API_BASE);
    console.log('✓ Test API server started on port', TEST_PORT);

    const ts = Date.now();
    const specs = [
      { key: 'owner', email: `v3-owner-${ts}@example.com`, phone: `+91981001${String(ts).slice(-4)}`, name: 'Owner Account A' },
      { key: 'worker', email: `v3-worker-${ts}@example.com`, phone: `+91981002${String(ts).slice(-4)}`, name: 'Worker Account B' },
      { key: 'third', email: `v3-third-${ts}@example.com`, phone: `+91981003${String(ts).slice(-4)}`, name: 'Third Account C' },
    ];

    const tokens = {};
    const ids = {};

    for (const s of specs) {
      const password = `Pass!${ts}V3`;
      const { data, error } = await admin.auth.admin.createUser({
        email: s.email,
        phone: s.phone,
        password,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: { full_name: s.name },
      });
      assert.ifError(error);
      createdUserIds.push(data.user.id);
      ids[s.key] = data.user.id;

      await sql`
        INSERT INTO public.users (id, full_name, phone)
        VALUES (${data.user.id}::uuid, ${s.name}, ${s.phone})
        ON CONFLICT (id) DO NOTHING
      `;

      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
        email: s.email,
        password,
      });
      assert.ifError(signInErr);
      await client.realtime.setAuth(signInData.session.access_token);
      tokens[s.key] = signInData.session.access_token;
      supaClients[s.key] = client;
    }
    console.log('✓ Journey Setup: 3 test accounts authenticated');

    // Journey A: Profile + Location + Gig Creation + Radius Filtering
    const profilePatch = await api('/api/users/me', tokens.owner, {
      method: 'PATCH',
      body: JSON.stringify({
        bio: 'Experienced local coordinator.',
        locationName: 'Madhapur, Hyderabad',
        latitude: 17.4483,
        longitude: 78.3915,
      }),
    });
    assert.equal(profilePatch.status, 200);
    assert.equal(profilePatch.body.user.bio, 'Experienced local coordinator.');

    const workDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const gig1Create = await api('/api/gigs', tokens.owner, {
      method: 'POST',
      body: JSON.stringify({
        title: `V3 E2E Delivery Gig ${ts}`,
        description: 'Deliver packages around Madhapur safely.',
        category: 'DELIVERY_LOGISTICS',
        locationName: 'Madhapur, Hyderabad',
        latitude: 17.4483,
        longitude: 78.3915,
        workDate,
        startTime: '10:00',
        duration: 3,
        durationUnit: 'HOURS',
        workTimezone: 'Asia/Kolkata',
        paymentType: 'FIXED',
        paymentAmount: 650,
      }),
    });
    assert.equal(gig1Create.status, 201);
    const gig1Id = gig1Create.body.data.id;
    createdGigIds.push(gig1Id);

    // Incomplete gig for negative rating test
    const gig2Create = await api('/api/gigs', tokens.owner, {
      method: 'POST',
      body: JSON.stringify({
        title: `V3 E2E Open Gig ${ts}`,
        description: 'Second gig that stays open for negative tests.',
        category: 'CLEANING',
        locationName: 'Madhapur, Hyderabad',
        latitude: 17.4483,
        longitude: 78.3915,
        workDate,
        startTime: '14:00',
        duration: 2,
        durationUnit: 'HOURS',
        workTimezone: 'Asia/Kolkata',
        paymentType: 'NEGOTIABLE',
      }),
    });
    assert.equal(gig2Create.status, 201);
    const gig2Id = gig2Create.body.data.id;
    createdGigIds.push(gig2Id);

    // Discoverable within 5km
    const browseNear = await api(
      `/api/gigs?latitude=17.4483&longitude=78.3915&radius=5&search=${ts}`,
      tokens.worker
    );
    assert.equal(browseNear.status, 200);
    assert.ok(browseNear.body.data.items.some((g) => g.id === gig1Id));

    // Not discoverable from Bengaluru (~500km away) with 10km radius
    const browseFar = await api(
      `/api/gigs?latitude=12.9716&longitude=77.5946&radius=10&search=${ts}`,
      tokens.worker
    );
    assert.equal(browseFar.status, 200);
    assert.equal(browseFar.body.data.items.length, 0);
    console.log('✓ Journey A: Profile bio, gig creation, and PostGIS radius filtering passed');

    // Journey B: Worker contacts owner with gig context
    const convRes = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig1Id }),
    });
    assert.equal(convRes.status, 201);
    const convId = convRes.body.data.id;
    assert.equal(convRes.body.data.gigId, gig1Id);
    assert.equal(convRes.body.data.gigPaymentType, 'FIXED');
    assert.equal(Number(convRes.body.data.gigPaymentAmount), 650);

    const msgRes = await api(`/api/conversations/${convId}/messages`, tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ body: 'Hi, I would like to take this gig.' }),
    });
    assert.equal(msgRes.status, 201);
    console.log('✓ Journey B: Gig-specific chat context and messaging passed');

    // Journey C: Apply, Accept, Two-Party Completion Confirmation, History
    const applyRes = await api(`/api/gigs/${gig1Id}/apply`, tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ note: 'Available at 10 AM.' }),
    });
    assert.equal(applyRes.status, 201);
    const appId = applyRes.body.data.id;

    // Unauthorized third user cannot view applications or accept
    const unauthApps = await api(`/api/gigs/${gig1Id}/applications`, tokens.third);
    assert.equal(unauthApps.status, 403);

    const acceptRes = await api(
      `/api/gigs/${gig1Id}/applications/${appId}/accept`,
      tokens.owner,
      { method: 'POST' }
    );
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.gig.status, 'IN_PROGRESS');
    assert.equal(acceptRes.body.data.gig.workerId, ids.worker);

    // Third user cannot confirm completion
    const unauthConfirm = await api(`/api/gigs/${gig1Id}/confirm-completion`, tokens.third, {
      method: 'POST',
    });
    assert.equal(unauthConfirm.status, 403);

    // Owner confirms first -> still IN_PROGRESS!
    const ownerConfirm = await api(`/api/gigs/${gig1Id}/confirm-completion`, tokens.owner, {
      method: 'POST',
    });
    assert.equal(ownerConfirm.status, 200);
    assert.equal(ownerConfirm.body.data.status, 'IN_PROGRESS');
    assert.ok(ownerConfirm.body.data.ownerConfirmedAt);
    assert.equal(ownerConfirm.body.data.workerConfirmedAt, null);

    // Worker confirms -> now COMPLETED!
    const workerConfirm = await api(`/api/gigs/${gig1Id}/confirm-completion`, tokens.worker, {
      method: 'POST',
    });
    assert.equal(workerConfirm.status, 200);
    assert.equal(workerConfirm.body.data.status, 'COMPLETED');
    assert.ok(workerConfirm.body.data.workerConfirmedAt);

    // Verify public profile histories
    const workerPub = await api(`/api/users/${ids.worker}`, tokens.owner);
    assert.equal(workerPub.status, 200);
    assert.equal(workerPub.body.data.stats.workerCompletedCount, 1);
    assert.ok(workerPub.body.data.workerCompletedGigs.some((g) => g.id === gig1Id));
    assert.equal(workerPub.body.data.profile.phone, undefined);
    assert.equal(workerPub.body.data.profile.latitude, undefined);

    const ownerPub = await api(`/api/users/${ids.owner}`, tokens.worker);
    assert.equal(ownerPub.status, 200);
    assert.equal(ownerPub.body.data.stats.ownerListedCount, 2);
    assert.ok(ownerPub.body.data.ownerListedGigs.some((g) => g.id === gig1Id));
    console.log('✓ Journey C: Application, worker assignment, 2-party completion, and gig history passed');

    // Journey D: Mutual Ratings
    const revB = await api('/api/reviews', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig1Id, rating: 5, comment: 'Clear instructions!' }),
    });
    assert.equal(revB.status, 201);

    const revA = await api('/api/reviews', tokens.owner, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig1Id, rating: 4, comment: 'Punctual worker.' }),
    });
    assert.equal(revA.status, 201);

    // Duplicate rating rejected
    const dupRev = await api('/api/reviews', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig1Id, rating: 5 }),
    });
    assert.equal(dupRev.status, 409);

    // Incomplete gig rating rejected (owner -> 400 GIG_NOT_COMPLETED, non-participant worker -> 403)
    const incRevOwner = await api('/api/reviews', tokens.owner, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig2Id, rating: 5 }),
    });
    assert.equal(incRevOwner.status, 400);

    const incRevWorker = await api('/api/reviews', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig2Id, rating: 5 }),
    });
    assert.equal(incRevWorker.status, 403);

    // Third account rating rejected
    const thirdRev = await api('/api/reviews', tokens.third, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig1Id, rating: 1 }),
    });
    assert.equal(thirdRev.status, 403);

    const ownerPubAfterRev = await api(`/api/users/${ids.owner}`, tokens.third);
    assert.equal(ownerPubAfterRev.body.data.stats.reviewCount, 1);
    assert.equal(ownerPubAfterRev.body.data.stats.averageRating, 5);
    console.log('✓ Journey D: Mutual ratings, anti-duplicate, and server authorization passed');

    // Journey E: Block and Report
    const repRes = await api('/api/safety/reports', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({
        reportedUserId: ids.owner,
        reason: 'SPAM',
        description: 'Test report description',
        gigId: gig2Id,
        conversationId: convId,
      }),
    });
    assert.equal(repRes.status, 201);

    // Verify RLS prevents ordinary users from reading user_reports
    const { data: leakedReports } = await supaClients.worker.from('user_reports').select('*');
    assert.equal(leakedReports?.length ?? 0, 0);

    const blockRes = await api('/api/safety/blocks', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ targetUserId: ids.owner }),
    });
    assert.equal(blockRes.status, 200);

    // Blocked user cannot start new conversation or send message
    const blockedNewConv = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gig2Id }),
    });
    assert.equal(blockedNewConv.status, 403);

    const blockedMsg = await api(`/api/conversations/${convId}/messages`, tokens.owner, {
      method: 'POST',
      body: JSON.stringify({ body: 'Blocked attempt' }),
    });
    assert.equal(blockedMsg.status, 403);

    // Unblock restores messaging
    const unblockRes = await api(`/api/safety/blocks/${ids.owner}`, tokens.worker, {
      method: 'DELETE',
    });
    assert.equal(unblockRes.status, 200);

    const restoredMsg = await api(`/api/conversations/${convId}/messages`, tokens.owner, {
      method: 'POST',
      body: JSON.stringify({ body: 'Restored message after unblock' }),
    });
    assert.equal(restoredMsg.status, 201);
    console.log('✓ Journey E: Report RLS isolation, block enforcement, and unblock restoration passed');

    console.log('\n🎉 ALL V3 E2E ACCEPTANCE JOURNEYS PASSED!');
  } finally {
    for (const c of Object.values(supaClients)) {
      await c.removeAllChannels().catch(() => {});
    }
    for (const gid of createdGigIds) {
      await sql`DELETE FROM public.gigs WHERE id = ${gid}::uuid`.catch(() => {});
    }
    for (const uid of createdUserIds) {
      await sql`DELETE FROM public.users WHERE id = ${uid}::uuid`.catch(() => {});
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
    await sql.end();
    serverProc.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('❌ V3 E2E test failed:', err);
  process.exit(1);
});
