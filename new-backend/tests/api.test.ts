import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/database/connection';

let mongo: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  mongo = await MongoMemoryServer.create({
    instance: { launchTimeout: 60000 },
  });
  await connectDatabase(mongo.getUri());
}, 120000);

afterAll(async () => {
  await disconnectDatabase();
  if (mongo) await mongo.stop();
});

describe('MyPocket 2.0 Backend API', () => {
  let accessToken = '';
  let refreshToken = '';
  let personId = '';
  let incomeTxId = '';

  it('GET /health and /health/ready return 200', async () => {
    const h1 = await request(app).get('/health');
    expect(h1.status).toBe(200);
    expect(h1.body.data.status).toBe('alive');

    const h2 = await request(app).get('/health/ready');
    expect(h2.status).toBe(200);
    expect(h2.body.data.db).toBe('connected');
  });

  it('Registers, verifies email, logs in, and rotates refresh token', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      mobile_number: '9876543210',
      username: 'chandan_test',
      email: 'chandan@example.com',
      full_name: 'Chandan Test',
      date_of_birth: '1998-05-10',
      password: 'Password123!',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.password_hash).toBeUndefined();

    const verify = await request(app).post('/api/v1/auth/verify-email').send({
      token: reg.body.data.verificationToken,
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user.email_verified).toBe(true);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'device')
      .send({ identifier: '9876543210', password: 'Password123!' });
    expect(login.status).toBe(200);
    accessToken = login.body.data.accessToken;
    refreshToken = login.body.data.refreshToken;
    expect(accessToken).toBeTruthy();

    // Rotate refresh token
    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client-Type', 'device')
      .send({ refreshToken });
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.refreshToken).not.toBe(refreshToken);

    // Reuse old refresh token -> 401
    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client-Type', 'device')
      .send({ refreshToken });
    expect(reuse.status).toBe(401);

    // Re-login to get fresh active token
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'device')
      .send({ identifier: 'chandan@example.com', password: 'Password123!' });
    accessToken = relogin.body.data.accessToken;
  }, 30000);

  it('Creates counterparty, posts income & expense, verifies dashboard & ledger', async () => {
    const pRes = await request(app)
      .post('/api/v1/persons')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Rahul Sharma', phone: '9998887776' });
    expect(pRes.status).toBe(201);
    personId = pRes.body.data.person.id;

    // Duplicate case-insensitive person rejected
    const pDup = await request(app)
      .post('/api/v1/persons')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'rahul sharma' });
    expect(pDup.status).toBe(409);

    // Post Income 5000.00 with Idempotency-Key
    const inc = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', 'idem-1')
      .send({
        type: 'INCOME',
        amount: '5000.00',
        date: '2026-12-01',
        description: 'Freelance payment',
        person_id: personId,
      });
    expect(inc.status).toBe(201);
    incomeTxId = inc.body.data.transaction.id;

    // Post Expense 1250.50
    const exp = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        type: 'EXPENSE',
        amount: '1250.50',
        date: '2026-12-02',
        description: 'Groceries',
        person_id: personId,
      });
    expect(exp.status).toBe(201);

    // Verify Dashboard Summary
    const summary = await request(app)
      .get('/api/v1/ledger/summary')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(summary.status).toBe(200);
    expect(summary.body.data.total_income).toBe('5000.00');
    expect(summary.body.data.total_expenses).toBe('1250.50');
    expect(summary.body.data.current_balance).toBe('3749.50');

    // Verify Person Ledger
    const pLedger = await request(app)
      .get(`/api/v1/persons/${personId}/ledger`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(pLedger.status).toBe(200);
    expect(pLedger.body.data.total_received).toBe('5000.00');
    expect(pLedger.body.data.total_paid).toBe('1250.50');
    expect(pLedger.body.data.net_balance).toBe('3749.50');

    // Reverse income transaction
    const rev = await request(app)
      .delete(`/api/v1/transactions/${incomeTxId}`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(rev.status).toBe(200);
  }, 30000);
});
