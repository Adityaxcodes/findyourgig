import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const DATABASE_URL = process.env.DATABASE_URL;

// Read anon/publishable key from client/.env.local if not in server/.env
import fs from 'node:fs';
import path from 'node:path';

let SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_ANON_KEY) {
  const clientEnvPath = path.resolve(process.cwd(), '../client/.env.local');
  if (fs.existsSync(clientEnvPath)) {
    const content = fs.readFileSync(clientEnvPath, 'utf8');
    const match = content.match(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)$/m);
    if (match) SUPABASE_ANON_KEY = match[1].trim().replace(/^["']|["']$/g, '');
  }
}

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !DATABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing required env vars for E2E test.');
  process.exit(1);
}

const TEST_PORT = 5099;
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
  serverProc.stderr.on('data', (d) => process.stderr.write(`[server] ${d}`));

  const createdUserIds = [];
  const createdGigIds = [];
  const realtimeClients = [];

  try {
    await waitForServer(API_BASE);
    console.log('✓ Test API server started on port', TEST_PORT);

    // 1. Create 3 test users (Creator, Worker, ThirdParty)
    const ts = Date.now();
    const usersSpec = [
      { key: 'creator', email: `fyg-creator-${ts}@example.com`, phone: `+91990001${String(ts).slice(-4)}`, name: 'Test Creator' },
      { key: 'worker', email: `fyg-worker-${ts}@example.com`, phone: `+91990002${String(ts).slice(-4)}`, name: 'Test Worker' },
      { key: 'third', email: `fyg-third-${ts}@example.com`, phone: `+91990003${String(ts).slice(-4)}`, name: 'Test Third' },
    ];

    const tokens = {};
    const userIds = {};

    for (const u of usersSpec) {
      const password = `Pass!${ts}Abc`;
      const { data, error } = await admin.auth.admin.createUser({
        email: u.email,
        phone: u.phone,
        password,
        email_confirm: true,
        phone_confirm: true,
        user_metadata: { full_name: u.name },
      });
      assert.ifError(error);
      assert.ok(data.user?.id);
      createdUserIds.push(data.user.id);
      userIds[u.key] = data.user.id;

      // Insert public.users row
      await sql`
        INSERT INTO public.users (id, full_name, phone)
        VALUES (${data.user.id}::uuid, ${u.name}, ${u.phone})
        ON CONFLICT (id) DO NOTHING
      `;

      // Sign in as user to get real JWT
      const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
        email: u.email,
        password,
      });
      assert.ifError(signInErr);
      assert.ok(signInData.session?.access_token);
      await client.realtime.setAuth(signInData.session.access_token);
      tokens[u.key] = signInData.session.access_token;
      realtimeClients.push({ key: u.key, client, userId: data.user.id });
    }
    console.log('✓ Created and authenticated 3 test accounts (Creator, Worker, ThirdParty)');

    // 2. Create test gigs (2 OPEN, 1 CLOSED) owned by Creator
    const futureExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const workDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const [gigOpen1] = await sql`
      INSERT INTO public.gigs (
        creator_id, title, description, category, location_name,
        latitude, longitude, work_date, start_time, duration, duration_unit,
        payment_type, payment_amount, work_timezone, expires_at, status, is_listed
      ) VALUES (
        ${userIds.creator}::uuid, 'Open Gig 1', 'Test gig 1', 'CLEANING', 'Hyderabad',
        17.385, 78.4867, ${workDate}::date, '09:00', 4, 'HOURS',
        'FIXED', 500, 'Asia/Kolkata', ${futureExpiry}::timestamptz, 'OPEN', true
      ) RETURNING id
    `;
    const [gigOpen2] = await sql`
      INSERT INTO public.gigs (
        creator_id, title, description, category, location_name,
        latitude, longitude, work_date, start_time, duration, duration_unit,
        payment_type, payment_amount, work_timezone, expires_at, status, is_listed
      ) VALUES (
        ${userIds.creator}::uuid, 'Open Gig 2', 'Test gig 2', 'DELIVERY_LOGISTICS', 'Hyderabad',
        17.385, 78.4867, ${workDate}::date, '10:00', 3, 'HOURS',
        'FIXED', 400, 'Asia/Kolkata', ${futureExpiry}::timestamptz, 'OPEN', true
      ) RETURNING id
    `;
    const [gigClosed] = await sql`
      INSERT INTO public.gigs (
        creator_id, title, description, category, location_name,
        latitude, longitude, work_date, start_time, duration, duration_unit,
        payment_type, payment_amount, work_timezone, expires_at, status, is_listed
      ) VALUES (
        ${userIds.creator}::uuid, 'Closed Gig', 'Test closed gig', 'CLEANING', 'Hyderabad',
        17.385, 78.4867, ${workDate}::date, '11:00', 2, 'HOURS',
        'FIXED', 300, 'Asia/Kolkata', ${futureExpiry}::timestamptz, 'CLOSED', false
      ) RETURNING id
    `;
    createdGigIds.push(gigOpen1.id, gigOpen2.id, gigClosed.id);
    console.log('✓ Created test gigs (2 OPEN, 1 CLOSED)');

    // 3. Conversation Creation Tests
    // 3a. Creator cannot initiate conversation with themselves
    const selfRes = await api('/api/conversations', tokens.creator, {
      method: 'POST',
      body: JSON.stringify({ gigId: gigOpen1.id }),
    });
    assert.equal(selfRes.status, 400);
    assert.equal(selfRes.body.error.code, 'SELF_CONVERSATION_FORBIDDEN');

    // 3b. Ineligible (CLOSED) gig cannot start new conversation
    const closedRes = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gigClosed.id }),
    });
    assert.equal(closedRes.status, 400);
    assert.equal(closedRes.body.error.code, 'GIG_INELIGIBLE');

    // 3c. Worker initiates conversation on gigOpen1
    const conv1Res = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gigOpen1.id }),
    });
    assert.equal(conv1Res.status, 201, `Expected 201, got ${conv1Res.status}: ${JSON.stringify(conv1Res.body)}`);
    assert.equal(conv1Res.body.isNew, true);
    const conv1Id = conv1Res.body.data.id;

    // 3d. Repeated click returns the SAME conversation
    const conv1Repeat = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gigOpen1.id }),
    });
    assert.equal(conv1Repeat.status, 200);
    assert.equal(conv1Repeat.body.isNew, false);
    assert.equal(conv1Repeat.body.data.id, conv1Id);

    // 3e. Different gig produces separate conversation
    const conv2Res = await api('/api/conversations', tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ gigId: gigOpen2.id }),
    });
    assert.equal(conv2Res.status, 201);
    assert.notEqual(conv2Res.body.data.id, conv1Id);
    console.log('✓ Conversation creation, idempotency, self-chat block, and gig eligibility passed');

    // 4. Subscribe to Supabase Realtime for Creator, Worker, and ThirdParty
    const receivedByCreator = [];
    const receivedByWorker = [];
    const receivedByThird = [];

    const creatorClient = realtimeClients.find((c) => c.key === 'creator').client;
    const workerClient = realtimeClients.find((c) => c.key === 'worker').client;
    const thirdClient = realtimeClients.find((c) => c.key === 'third').client;

    await Promise.all([
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Creator realtime subscribe timeout')), 10000);
        creatorClient
          .channel('test-creator-ch')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
            receivedByCreator.push(p.new);
          })
          .subscribe((s) => {
            if (s === 'SUBSCRIBED') {
              clearTimeout(timer);
              resolve();
            }
          });
      }),
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Worker realtime subscribe timeout')), 10000);
        workerClient
          .channel('test-worker-ch')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
            receivedByWorker.push(p.new);
          })
          .subscribe((s) => {
            if (s === 'SUBSCRIBED') {
              clearTimeout(timer);
              resolve();
            }
          });
      }),
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Third realtime subscribe timeout')), 10000);
        thirdClient
          .channel('test-third-ch')
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
            receivedByThird.push(p.new);
          })
          .subscribe((s) => {
            if (s === 'SUBSCRIBED') {
              clearTimeout(timer);
              resolve();
            }
          });
      }),
    ]);
    console.log('✓ Supabase Realtime channels subscribed for all 3 accounts');

    // 5. Messaging & Validation Tests
    // 5a. Empty & over-limit messages rejected
    const emptyMsgRes = await api(`/api/conversations/${conv1Id}/messages`, tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ body: '   ' }),
    });
    assert.equal(emptyMsgRes.status, 400);

    const overLimitMsgRes = await api(`/api/conversations/${conv1Id}/messages`, tokens.worker, {
      method: 'POST',
      body: JSON.stringify({ body: 'a'.repeat(2001) }),
    });
    assert.equal(overLimitMsgRes.status, 400);

    // 5b. Worker sends message (even if spoofing senderId in body, server ignores it)
    const msg1Res = await api(`/api/conversations/${conv1Id}/messages`, tokens.worker, {
      method: 'POST',
      body: JSON.stringify({
        body: '  Hello Creator, is this gig still open?  ',
        senderId: userIds.creator, // spoof attempt
      }),
    });
    assert.equal(msg1Res.status, 201);
    assert.equal(msg1Res.body.data.senderId, userIds.worker);
    assert.equal(msg1Res.body.data.body, 'Hello Creator, is this gig still open?');

    // Wait for Realtime delivery (up to 6s)
    for (let i = 0; i < 30; i++) {
      if (receivedByCreator.some((m) => m.id === msg1Res.body.data.id)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(
      receivedByCreator.some((m) => m.id === msg1Res.body.data.id),
      'Creator should receive Worker message via Supabase Realtime'
    );

    // 5c. Creator replies
    const msg2Res = await api(`/api/conversations/${conv1Id}/messages`, tokens.creator, {
      method: 'POST',
      body: JSON.stringify({ body: 'Yes! When can you start?' }),
    });
    assert.equal(msg2Res.status, 201);
    assert.equal(msg2Res.body.data.senderId, userIds.creator);

    for (let i = 0; i < 30; i++) {
      if (receivedByWorker.some((m) => m.id === msg2Res.body.data.id)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(
      receivedByWorker.some((m) => m.id === msg2Res.body.data.id),
      'Worker should receive Creator reply via Supabase Realtime'
    );

    // 5d. Third party must NOT receive Realtime events for conv1Id (RLS check!)
    assert.equal(
      receivedByThird.length,
      0,
      'Third party must NOT receive Realtime events for conversations they are not in'
    );
    console.log('✓ Two-way Realtime delivery, validation, senderId anti-spoofing, and Realtime RLS isolation passed');

    // 6. Security Tests (Third account API access)
    const thirdGetConv = await api(`/api/conversations/${conv1Id}`, tokens.third);
    assert.equal(thirdGetConv.status, 403);

    const thirdGetMsgs = await api(`/api/conversations/${conv1Id}/messages`, tokens.third);
    assert.equal(thirdGetMsgs.status, 403);

    const thirdSendMsg = await api(`/api/conversations/${conv1Id}/messages`, tokens.third, {
      method: 'POST',
      body: JSON.stringify({ body: 'Intruder message' }),
    });
    assert.equal(thirdSendMsg.status, 403);

    const thirdRead = await api(`/api/conversations/${conv1Id}/read`, tokens.third, {
      method: 'POST',
    });
    assert.equal(thirdRead.status, 403);
    console.log('✓ Third-account authorization checks (403) passed');

    // 7. Read Status & Unread Counts
    // Worker has 1 unread (from Creator), Creator has 1 unread (from Worker)
    const workerInboxBefore = await api('/api/conversations', tokens.worker);
    assert.equal(workerInboxBefore.status, 200);
    const workerConv1Before = workerInboxBefore.body.data.find((c) => c.id === conv1Id);
    assert.equal(workerConv1Before.unreadCount, 1);

    // Worker marks as read
    const readRes1 = await api(`/api/conversations/${conv1Id}/read`, tokens.worker, {
      method: 'POST',
    });
    assert.equal(readRes1.status, 200);
    assert.equal(readRes1.body.data.markedCount, 1);

    // Idempotent repeat
    const readRes2 = await api(`/api/conversations/${conv1Id}/read`, tokens.worker, {
      method: 'POST',
    });
    assert.equal(readRes2.status, 200);
    assert.equal(readRes2.body.data.markedCount, 0);

    const workerInboxAfter = await api('/api/conversations', tokens.worker);
    const workerConv1After = workerInboxAfter.body.data.find((c) => c.id === conv1Id);
    assert.equal(workerConv1After.unreadCount, 0);

    // Creator still has 1 unread (Worker's read did not mark Creator's unread)
    const creatorInbox = await api('/api/conversations', tokens.creator);
    const creatorConv1 = creatorInbox.body.data.find((c) => c.id === conv1Id);
    assert.equal(creatorConv1.unreadCount, 1);

    // 8. History consistency & pagination
    const histWorker = await api(`/api/conversations/${conv1Id}/messages?limit=1`, tokens.worker);
    assert.equal(histWorker.status, 200);
    assert.equal(histWorker.body.data.messages.length, 1);
    assert.equal(histWorker.body.data.hasMore, true);
    assert.ok(histWorker.body.data.nextCursor);

    const histPage2 = await api(
      `/api/conversations/${conv1Id}/messages?limit=1&cursor=${histWorker.body.data.nextCursor}`,
      tokens.worker
    );
    assert.equal(histPage2.status, 200);
    assert.equal(histPage2.body.data.messages.length, 1);
    assert.equal(histPage2.body.data.hasMore, false);

    console.log('✓ Read receipts, unread counts, idempotency, and cursor pagination passed');
    console.log('\n🎉 ALL E2E CHAT ACCEPTANCE TESTS PASSED!');
  } finally {
    // Cleanup Realtime channels
    for (const { client } of realtimeClients) {
      await client.removeAllChannels().catch(() => {});
    }

    // Cleanup DB test data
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
  console.error('❌ E2E test failed:', err);
  process.exit(1);
});
