#!/usr/bin/env node
/**
 * FindYourGig demo seeder — synthetic users and marketplace activity.
 * Safe-by-default: requires CONFIRM_DEMO_SEED=YES and verifies project ref.
 * Run from server/: CONFIRM_DEMO_SEED=YES node findyourgig-seed-demo.mjs
 */
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const EXPECTED_PROJECT_REF = 'ltcugyzfxhedadktkuec';
const SEED_MARKER = 'findyourgig_demo_seed_v1';
const BUCKET = 'profile-photos';
const PHOTOS_DIR = path.resolve(__dirname, 'assets/findyourgig-profile-photos');
const USER_COUNT = 50;
const GIG_COUNT = 300;
const APP_COUNT = 505;
const CONVERSATION_COUNT = 100;
const MESSAGE_COUNT = 600;
const REVIEW_COUNT = 120;
const BLOCK_COUNT = 7;
const REPORT_COUNT = 6;

const cities = [
    { name: 'Hyderabad', state: 'Telangana', lat: 17.385, lng: 78.4867, areas: ['Madhapur', 'Gachibowli', 'Kondapur', 'Kukatpally', 'Ameerpet', 'Hitech City'] },
    { name: 'Warangal', state: 'Telangana', lat: 17.9689, lng: 79.5941, areas: ['Hanamkonda', 'Kazipet', 'Nakkalagutta', 'Subedari'] },
    { name: 'Bengaluru', state: 'Karnataka', lat: 12.9716, lng: 77.5946, areas: ['Indiranagar', 'Koramangala', 'Whitefield', 'Jayanagar', 'HSR Layout'] },
    { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707, areas: ['Adyar', 'Velachery', 'Anna Nagar', 'T Nagar'] },
    { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777, areas: ['Andheri', 'Powai', 'Bandra', 'Dadar'] },
    { name: 'Pune', state: 'Maharashtra', lat: 18.5204, lng: 73.8567, areas: ['Hinjawadi', 'Kothrud', 'Viman Nagar', 'Baner'] },
    { name: 'Delhi', state: 'Delhi', lat: 28.6139, lng: 77.209, areas: ['Saket', 'Dwarka', 'Rohini', 'Lajpat Nagar'] },
    { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639, areas: ['Salt Lake', 'Park Street', 'New Town', 'Howrah'] },
    { name: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673, areas: ['Kakkanad', 'Edappally', 'Fort Kochi', 'Vyttila'] },
    { name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185, areas: ['MVP Colony', 'Madhurawada', 'Dwaraka Nagar', 'Gajuwaka'] },
];

const firstNames = [
    'Aarav', 'Ananya', 'Vihaan', 'Diya', 'Ishaan', 'Saanvi', 'Arjun', 'Aadhya', 'Reyansh', 'Myra',
    'Advik', 'Ira', 'Kabir', 'Anika', 'Rohan', 'Meera', 'Karthik', 'Nisha', 'Rahul', 'Pooja',
    'Sai', 'Keerthi', 'Vikram', 'Sneha', 'Manav', 'Tara', 'Nikhil', 'Lavanya', 'Pranav', 'Akhila',
    'Varun', 'Maya', 'Dev', 'Riya', 'Harsha', 'Neha', 'Abhinav', 'Kavya', 'Siddharth', 'Divya',
    'Tejas', 'Siri', 'Akash', 'Janani', 'Mohan', 'Ishita', 'Rakesh', 'Aparna', 'Gautam', 'Sowmya',
];
const lastNames = [
    'Reddy', 'Sharma', 'Patel', 'Nair', 'Rao', 'Iyer', 'Kumar', 'Menon', 'Das', 'Verma',
    'Naidu', 'Kulkarni', 'Shetty', 'Chowdhury', 'Joshi', 'Pillai', 'Ghosh', 'Kapoor', 'Bose', 'Mishra',
];
const templates = [
    ['Need a part-time delivery assistant', 'Help deliver local orders during the evening rush. A two-wheeler and familiarity with nearby streets are useful.', 'DELIVERY_LOGISTICS', ['Two-wheeler', 'Local navigation']],
    ['Event setup and guest assistance', 'Assist our small team with venue setup, guest guidance and post-event packing.', 'EVENT_ASSISTANCE', ['Communication', 'Teamwork']],
    ['Weekend home cleaning help', 'Looking for careful help with routine cleaning and organising in a family home.', 'CLEANING', ['Cleaning', 'Attention to detail']],
    ['Retail store floor assistant', 'Support customers, arrange shelves and help with basic store operations.', 'RETAIL_SALES', ['Customer service', 'Basic maths']],
    ['Cafe service staff for a day', 'Help with table service, packing takeaway orders and keeping the counter organised.', 'FOOD_HOSPITALITY', ['Hospitality', 'Communication']],
    ['Build a simple business landing page', 'Need a junior web developer to make a responsive landing page from an existing design brief.', 'TECHNICAL_IT', ['HTML', 'CSS', 'JavaScript']],
    ['School student maths tutor', 'Teach foundational maths to a school student in a patient and structured way.', 'EDUCATION_TUTORING', ['Mathematics', 'Teaching']],
    ['Office data entry support', 'Organise spreadsheet records and verify entries with good attention to detail.', 'OFFICE_ADMINISTRATIVE', ['Excel', 'Typing']],
    ['Photographer for a family function', 'Capture candid photos and a few group portraits at a small family gathering.', 'PHOTOGRAPHY_MEDIA', ['Photography', 'Editing']],
    ['Packing and moving assistance', 'Help pack household items, label boxes and load them carefully for a local move.', 'HOUSEHOLD_WORK', ['Packing', 'Physical work']],
    ['Apartment painting helper', 'Assist a painter with preparation, covering surfaces and basic cleanup.', 'CONSTRUCTION_LABOUR', ['Preparation', 'Teamwork']],
    ['Pet care during the afternoon', 'Visit once in the afternoon to feed and spend time with a friendly pet.', 'OTHER', ['Pet care', 'Reliability']],
];
const messages = [
    'Hi! I saw your application. Are you available on the listed date?',
    'Yes, that works for me. Could you share any specific instructions?',
    'Thanks for confirming. I will share the exact meeting point here.',
    'I have done similar work before and can bring the required items.',
    'That sounds good. Please let me know if the timing changes.',
    'I am nearby and should be able to reach on time.',
    'Could you confirm the expected duration once more?',
    'Sure, I will be there a little before the start time.',
    'The work is complete from my side. Please check when convenient.',
    'Thank you for the opportunity. Happy to help again!',
];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const int = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const addDays = (date, days) => new Date(date.getTime() + days * 86400000);
const iso = (d) => d.toISOString();
const chunk = (a, n = 100) =>
    Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

async function must(promise, label) {
    const { data, error } = await promise;
    if (error) throw new Error(`${label}: ${error.message}`);
    return data;
}

async function main() {
    console.log('[START] FindYourGig demo seeder');

    // 1. Validate environment variables
    console.log('[CHECK] Environment variables');
    if (process.env.CONFIRM_DEMO_SEED !== 'YES') {
        throw new Error(
            'Safety stop: set CONFIRM_DEMO_SEED=YES to confirm seeding this non-production project.'
        );
    }

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const databaseUrl = process.env.DATABASE_URL;

    if (!supabaseUrl || !serviceKey || !databaseUrl) {
        throw new Error(
            'Missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or DATABASE_URL in server/.env'
        );
    }

    const actualRef = new URL(supabaseUrl).hostname.split('.')[0];
    if (actualRef !== EXPECTED_PROJECT_REF) {
        throw new Error(
            `Wrong Supabase project. Expected ${EXPECTED_PROJECT_REF}, got ${actualRef}.`
        );
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
    const sql = postgres(databaseUrl, { prepare: false });

    const createdAuthUsers = [];
    const uploadedPaths = [];

    async function listSeedUsers() {
        const found = [];
        for (let page = 1; page <= 20; page++) {
            const { data, error } = await supabase.auth.admin.listUsers({
                page,
                perPage: 1000,
            });
            if (error) throw error;
            const matches = data.users.filter(
                (u) => u.user_metadata?.seed_marker === SEED_MARKER
            );
            found.push(...matches);
            if (data.users.length < 1000) break;
        }
        return found;
    }

    async function removeSeedUsers(seedUsers) {
        const legacyPaths = seedUsers
            .map((u) => u.user_metadata?.avatar_path)
            .filter((p) => Boolean(p) && !/^demo-seed\/profile-\d{3}\.jpg$/.test(p));
        for (const group of chunk(legacyPaths, 100)) {
            if (group.length) {
                await supabase.storage.from(BUCKET).remove(group);
            }
        }
        for (const u of seedUsers) {
            await must(
                supabase.auth.admin.deleteUser(u.id),
                `delete seeded auth user ${u.id}`
            );
        }
    }

    async function listExistingDemoSeedPhotos() {
        const existing = new Set();
        const { data, error } = await supabase.storage
            .from(BUCKET)
            .list('demo-seed', { limit: 1000 });
        if (error) {
            throw new Error(`Failed to list ${BUCKET}/demo-seed: ${error.message}`);
        }
        for (const item of data ?? []) {
            if (item.name) existing.add(item.name);
        }
        return existing;
    }

    async function ensureProfilePhotoUploaded(index, existingFiles) {
        const fileName = `profile-${String(index + 1).padStart(3, '0')}.jpg`;
        const avatarPath = `demo-seed/${fileName}`;
        let uploaded = false;

        if (!existingFiles.has(fileName)) {
            const localPath = path.resolve(PHOTOS_DIR, fileName);
            const image = await readFile(localPath);
            const { error: uploadError } = await supabase.storage
                .from(BUCKET)
                .upload(avatarPath, image, {
                    contentType: 'image/jpeg',
                    upsert: false,
                    cacheControl: '3600',
                });
            if (uploadError) {
                throw new Error(`Avatar upload failed for ${fileName}: ${uploadError.message}`);
            }
            existingFiles.add(fileName);
            uploadedPaths.push(avatarPath);
            uploaded = true;
        }

        const publicUrl = supabase.storage.from(BUCKET).getPublicUrl(avatarPath).data.publicUrl;
        return { avatarPath, publicUrl, uploaded };
    }

    async function rollback() {
        for (const group of chunk(uploadedPaths, 100)) {
            if (group.length) {
                await supabase.storage.from(BUCKET).remove(group).catch(() => { });
            }
        }
        for (const u of createdAuthUsers) {
            await supabase.auth.admin.deleteUser(u.id).catch(() => { });
        }
    }

    try {
        // 2. Verify Supabase & PostgreSQL connectivity BEFORE any cleanup or writes
        console.log('[CHECK] Supabase connection');
        await sql`SELECT 1`;
        const { data: buckets, error: bucketErr } = await supabase.storage.listBuckets();
        if (bucketErr) {
            throw new Error(`Storage connectivity check failed: ${bucketErr.message}`);
        }
        if (!buckets?.some((b) => b.name === BUCKET)) {
            throw new Error(`Required storage bucket "${BUCKET}" was not found.`);
        }

        const existingAvatarFiles = await listExistingDemoSeedPhotos();
        const oldSeedUsers = await listSeedUsers();

        if (process.env.UPDATE_DEMO_PHOTOS_ONLY === 'YES') {
            if (oldSeedUsers.length === 0) {
                throw new Error('No existing demo users found with seed_marker.');
            }
            const sortedDemoUsers = [...oldSeedUsers].sort((a, b) =>
                (a.email || '').localeCompare(b.email || '')
            );
            console.log(`[PHOTOS] Updating profile photos for ${sortedDemoUsers.length} existing demo users`);

            let uploadedCount = 0;
            let skippedCount = 0;
            let updatedDbCount = 0;

            for (let i = 0; i < sortedDemoUsers.length && i < USER_COUNT; i++) {
                const demoUser = sortedDemoUsers[i];
                const { avatarPath, publicUrl, uploaded } = await ensureProfilePhotoUploaded(
                    i,
                    existingAvatarFiles
                );
                if (uploaded) uploadedCount++;
                else skippedCount++;

                const [updated] = await sql`
                    UPDATE public.users
                    SET profile_photo_url = ${publicUrl},
                        updated_at = NOW()
                    WHERE id = ${demoUser.id}::uuid
                    RETURNING id
                `;
                if (updated) updatedDbCount++;

                await supabase.auth.admin.updateUserById(demoUser.id, {
                    user_metadata: {
                        ...(demoUser.user_metadata || {}),
                        avatar_path: avatarPath,
                    },
                });
            }

            console.log('[SUCCESS] Demo profile photos updated');
            console.log(
                JSON.stringify(
                    {
                        demo_users_matched: sortedDemoUsers.length,
                        images_uploaded: uploadedCount,
                        images_reused_without_duplicate: skippedCount,
                        postgres_rows_updated: updatedDbCount,
                    },
                    null,
                    2
                )
            );
            return;
        }

        if (oldSeedUsers.length) {
            console.log(
                `[CLEANUP] Removing ${oldSeedUsers.length} accounts from previous ${SEED_MARKER} run...`
            );
            await removeSeedUsers(oldSeedUsers);
        }

        // 3. Create synthetic Auth users, upload avatars, and insert public.users
        console.log(`[SEED] Creating ${USER_COUNT} demo users`);
        const users = [];
        const credentials = [];
        for (let i = 0; i < USER_COUNT; i++) {
            const fullName = `${firstNames[i]} ${pick(lastNames)}`;
            const email = `demo-user-${String(i + 1).padStart(2, '0')}@findyourgig.test`;
            const password = `FYGD-${randomUUID()}-${randomUUID().slice(0, 8)}!`;
            const { avatarPath, publicUrl } = await ensureProfilePhotoUploaded(
                i,
                existingAvatarFiles
            );

            const { data, error } = await supabase.auth.admin.createUser({
                email,
                password,
                email_confirm: true,
                user_metadata: {
                    full_name: fullName,
                    seed_marker: SEED_MARKER,
                    avatar_path: avatarPath,
                },
            });
            if (error) {
                throw new Error(`Auth user creation failed for ${email}: ${error.message}`);
            }
            createdAuthUsers.push(data.user);

            const city = cities[i % cities.length];
            const area = pick(city.areas);
            const latitude = Number((city.lat + (Math.random() - 0.5) * 0.035).toFixed(6));
            const longitude = Number((city.lng + (Math.random() - 0.5) * 0.035).toFixed(6));

            users.push({
                id: data.user.id,
                full_name: fullName,
                phone: null,
                bio: pick([
                    'Reliable and punctual.',
                    'Student looking for flexible work.',
                    'Experienced with local part-time jobs.',
                    'Friendly, organised and ready to help.',
                    'Available for weekend and evening gigs.',
                ]),
                location_name: `${area}, ${city.name}`,
                latitude,
                longitude,
                profile_photo_url: publicUrl,
                created_at: iso(addDays(new Date(), -int(20, 400))),
                updated_at: iso(new Date()),
                city,
                area,
            });
            credentials.push({ email, password, fullName, city: city.name });
        }

        for (const group of chunk(
            users.map(({ city, area, ...u }) => u),
            100
        )) {
            await sql`INSERT INTO public.users ${sql(group)}`;
        }

        // 4. Create gigs (including PostGIS location_point EWKT)
        console.log(`[SEED] Creating ${GIG_COUNT} gigs`);
        const now = new Date();
        const gigs = [];
        const assigned = [];
        for (let i = 0; i < GIG_COUNT; i++) {
            const creator = users[i % users.length];
            const worker = i < 140 ? users[(i + 13) % users.length] : null;
            const status =
                i < 100
                    ? 'COMPLETED'
                    : i < 140
                        ? 'IN_PROGRESS'
                        : i < 240
                            ? 'OPEN'
                            : i < 270
                                ? 'CLOSED'
                                : 'EXPIRED';
            const city = creator.city;
            const template = templates[i % templates.length];
            const future = status === 'OPEN' || status === 'IN_PROGRESS';
            const workDate =
                status === 'OPEN'
                    ? addDays(now, int(1, 25))
                    : status === 'IN_PROGRESS'
                        ? addDays(now, -int(0, 2))
                        : addDays(now, -int(2, 100));
            const expiresAt = future ? addDays(now, int(5, 35)) : addDays(workDate, 2);
            const latitude = Number((city.lat + (Math.random() - 0.5) * 0.025).toFixed(6));
            const longitude = Number((city.lng + (Math.random() - 0.5) * 0.025).toFixed(6));
            const completedAt = status === 'COMPLETED' ? iso(addDays(workDate, int(0, 1))) : null;
            const createdAt = iso(addDays(now, -int(1, 80)));
            const id = randomUUID();

            const row = {
                id,
                creator_id: creator.id,
                title: template[0],
                description: template[1],
                category: template[2],
                custom_category: template[2] === 'OTHER' ? 'Pet Care' : null,
                location_name: `${pick(city.areas)}, ${city.name}, ${city.state}`,
                latitude,
                longitude,
                location_point: `SRID=4326;POINT(${longitude} ${latitude})`,
                work_date: workDate.toISOString().slice(0, 10),
                start_time: `${String(int(8, 18)).padStart(2, '0')}:${pick(['00', '15', '30', '45'])}:00`,
                duration: String(int(2, 8)),
                duration_unit: 'HOURS',
                payment_type: pick(['FIXED', 'HOURLY', 'DAILY']),
                payment_amount: String(int(350, 2500)),
                payment_terms: 'Payment after the agreed work is completed.',
                required_skills: template[3],
                experience: pick([
                    'No prior experience required.',
                    'At least some related experience preferred.',
                    'Beginner-friendly; willingness to learn is important.',
                ]),
                additional_instructions:
                    'Please message the gig creator to confirm details before travelling.',
                work_timezone: 'Asia/Kolkata',
                expires_at: iso(expiresAt),
                status,
                is_listed: status === 'OPEN',
                worker_id: worker?.id ?? null,
                owner_confirmed_at: status === 'COMPLETED' ? completedAt : null,
                worker_confirmed_at: status === 'COMPLETED' ? completedAt : null,
                completion_requested_by:
                    status === 'COMPLETED' ? pick([creator.id, worker.id]) : null,
                completed_at: completedAt,
                created_at: createdAt,
                updated_at: iso(now),
                deleted_at: null,
            };
            if (worker && worker.id !== creator.id) {
                assigned.push({ gigId: id, creatorId: creator.id, workerId: worker.id, status });
            }
            gigs.push(row);
        }
        for (const group of chunk(gigs, 100)) {
            await sql`
        INSERT INTO public.gigs ${sql(
                group.map(({ location_point, ...g }) => g)
            )}
      `;
        }
        await sql`
      UPDATE public.gigs
      SET location_point = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
      WHERE creator_id = ANY(${users.map((u) => u.id)}::uuid[])
        AND location_point IS NULL
    `;

        // 5. Create applications
        console.log(`[SEED] Creating ${APP_COUNT} applications`);
        const applications = [];
        const used = new Set();
        for (const a of assigned) {
            applications.push({
                gig_id: a.gigId,
                worker_id: a.workerId,
                note: 'I am available and have relevant experience for this task.',
                status: 'ACCEPTED',
                created_at: iso(addDays(now, -int(2, 30))),
                updated_at: iso(now),
            });
            used.add(`${a.gigId}:${a.workerId}`);
        }
        let attempts = 0;
        while (applications.length < APP_COUNT && attempts < 20000) {
            attempts++;
            const gig = gigs[int(0, gigs.length - 1)];
            const worker = users[int(0, users.length - 1)];
            if (worker.id === gig.creator_id) continue;
            const key = `${gig.id}:${worker.id}`;
            if (used.has(key)) continue;
            used.add(key);
            applications.push({
                gig_id: gig.id,
                worker_id: worker.id,
                note: pick([
                    'I can take this up.',
                    'I am interested and available.',
                    'I have done similar work before.',
                    'Please consider my application.',
                ]),
                status: pick(['PENDING', 'PENDING', 'DECLINED', 'WITHDRAWN']),
                created_at: iso(addDays(now, -int(0, 20))),
                updated_at: iso(now),
            });
        }
        if (applications.length !== APP_COUNT) {
            throw new Error(`Could only construct ${applications.length} unique applications.`);
        }
        for (const group of chunk(applications, 100)) {
            await sql`INSERT INTO public.gig_applications ${sql(group)}`;
        }

        // 6. Create conversations and messages
        console.log(`[SEED] Creating ${CONVERSATION_COUNT} conversations and ${MESSAGE_COUNT} messages`);
        const convos = [];
        for (const a of assigned.slice(0, CONVERSATION_COUNT)) {
            convos.push({
                id: randomUUID(),
                gig_id: a.gigId,
                creator_id: a.creatorId,
                worker_id: a.workerId,
                created_at: iso(addDays(now, -int(1, 25))),
                updated_at: iso(now),
                last_message_at: iso(addDays(now, -int(0, 2))),
            });
        }
        for (const group of chunk(convos, 100)) {
            await sql`INSERT INTO public.conversations ${sql(group)}`;
        }

        const messageRows = [];
        for (let i = 0; i < MESSAGE_COUNT; i++) {
            const c = convos[i % convos.length];
            const senderId = i % 2 === 0 ? c.creator_id : c.worker_id;
            const createdAt = addDays(now, -int(0, 20));
            messageRows.push({
                conversation_id: c.id,
                sender_id: senderId,
                body: messages[i % messages.length],
                created_at: iso(createdAt),
                read_at: i % 4 === 0 ? iso(addDays(createdAt, 1)) : null,
            });
        }
        messageRows.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        for (const group of chunk(messageRows, 100)) {
            await sql`INSERT INTO public.messages ${sql(group)}`;
        }

        // 7. Create mutual reviews
        console.log(`[SEED] Creating ${REVIEW_COUNT} reviews`);
        const reviews = [];
        for (const a of assigned.filter((x) => x.status === 'COMPLETED').slice(0, REVIEW_COUNT / 2)) {
            reviews.push({
                gig_id: a.gigId,
                reviewer_id: a.creatorId,
                reviewee_id: a.workerId,
                rating: pick([4, 5, 5, 5]),
                comment: pick([
                    'Good communication and completed the work well.',
                    'Punctual, helpful and professional.',
                    'A smooth experience. Would work together again.',
                    'Reliable and easy to coordinate with.',
                ]),
                created_at: iso(addDays(now, -int(1, 50))),
            });
            reviews.push({
                gig_id: a.gigId,
                reviewer_id: a.workerId,
                reviewee_id: a.creatorId,
                rating: pick([4, 5, 5]),
                comment: pick([
                    'Clear instructions and friendly coordination.',
                    'Everything went as discussed.',
                    'Good experience working together.',
                    'Would happily accept another task.',
                ]),
                created_at: iso(addDays(now, -int(1, 50))),
            });
        }
        for (const group of chunk(reviews, 100)) {
            await sql`INSERT INTO public.reviews ${sql(group)}`;
        }

        // 8. Create blocks and reports
        console.log(`[SEED] Creating ${BLOCK_COUNT} blocks and ${REPORT_COUNT} reports`);
        const blocks = [];
        for (let i = 0; i < BLOCK_COUNT; i++) {
            blocks.push({
                blocker_id: users[i].id,
                blocked_id: users[(i + 17) % users.length].id,
                created_at: iso(addDays(now, -int(1, 30))),
            });
        }
        await sql`INSERT INTO public.user_blocks ${sql(blocks)}`;

        const reports = [];
        for (let i = 0; i < REPORT_COUNT; i++) {
            const c = convos[i];
            reports.push({
                reporter_id: c.creator_id,
                reported_user_id: c.worker_id,
                gig_id: c.gig_id,
                conversation_id: c.id,
                reason: pick(['SPAM', 'OTHER', 'INAPPROPRIATE_BEHAVIOUR']),
                description: pick([
                    'Synthetic demo report for testing the moderation flow.',
                    'Demo data: review this reported interaction.',
                    'Test report to populate the moderation interface.',
                ]),
                status: pick(['pending', 'reviewed', 'resolved']),
                created_at: iso(addDays(now, -int(0, 15))),
            });
        }
        await sql`INSERT INTO public.user_reports ${sql(reports)}`;

        // 9. Verify inserted records via PostgreSQL
        console.log('[VERIFY] Checking inserted records');
        const seededUserIds = users.map((u) => u.id);
        const [counts] = await sql`
      SELECT
        (SELECT count(*)::int FROM public.users WHERE id = ANY(${seededUserIds}::uuid[])) AS seeded_users,
        (SELECT count(*)::int FROM public.users WHERE NOT (id = ANY(${seededUserIds}::uuid[]))) AS preserved_users,
        (SELECT count(*)::int FROM public.gigs WHERE creator_id = ANY(${seededUserIds}::uuid[])) AS seeded_gigs,
        (SELECT count(*)::int FROM public.gigs WHERE creator_id = ANY(${seededUserIds}::uuid[]) AND location_point IS NOT NULL) AS seeded_gigs_with_geo,
        (SELECT count(*)::int FROM public.gigs WHERE NOT (creator_id = ANY(${seededUserIds}::uuid[]))) AS preserved_gigs,
        (SELECT count(*)::int FROM public.gig_applications WHERE worker_id = ANY(${seededUserIds}::uuid[])) AS seeded_applications,
        (SELECT count(*)::int FROM public.conversations WHERE creator_id = ANY(${seededUserIds}::uuid[])) AS seeded_conversations,
        (SELECT count(*)::int FROM public.messages WHERE sender_id = ANY(${seededUserIds}::uuid[])) AS seeded_messages,
        (SELECT count(*)::int FROM public.reviews WHERE reviewer_id = ANY(${seededUserIds}::uuid[])) AS seeded_reviews,
        (SELECT count(*)::int FROM public.user_blocks WHERE blocker_id = ANY(${seededUserIds}::uuid[])) AS seeded_blocks,
        (SELECT count(*)::int FROM public.user_reports WHERE reporter_id = ANY(${seededUserIds}::uuid[])) AS seeded_reports
    `;

        // Write local credentials file (gitignored)
        const credentialPath = path.resolve(__dirname, 'findyourgig-demo-credentials.local.json');
        await writeFile(
            credentialPath,
            JSON.stringify(
                {
                    warning: 'LOCAL DEMO ACCOUNTS ONLY. Do not commit or share publicly.',
                    project_ref: actualRef,
                    generated_at: iso(now),
                    accounts: credentials,
                },
                null,
                2
            ),
            { mode: 0o600 }
        );

        console.log('[SUCCESS] Demo seeding completed');
        console.log(JSON.stringify(counts, null, 2));
    } catch (error) {
        console.error('\n[ERROR] Seed failed. Rolling back demo accounts and their cascading database rows...');
        await rollback();
        console.error(error);
        process.exitCode = 1;
    } finally {
        await sql.end();
    }
}

main().catch((err) => {
    console.error('[FATAL] Unhandled seeder error:', err);
    process.exit(1);
});
