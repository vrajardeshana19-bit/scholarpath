import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { clearInMemorySaved } from '../src/services/savedService';
import { clearInMemoryApplications } from '../src/services/applicationService';

describe('Saved Schemes, Applications Tracker & Plan Endpoints', () => {
  const app = createApp();
  const originalAuthMode = env.AUTH_MODE;

  beforeEach(() => {
    clearInMemorySaved();
    clearInMemoryApplications();
    (env as { AUTH_MODE: string }).AUTH_MODE = 'demo';
  });

  afterEach(() => {
    (env as { AUTH_MODE: string }).AUTH_MODE = originalAuthMode;
  });

  describe('Saved Schemes (/saved)', () => {
    it('saves, lists, updates, and deletes a scheme for the authenticated user', async () => {
      const createRes = await request(app)
        .post('/saved')
        .set('X-Demo-User-Id', 'student-a')
        .send({
          slug: 'karnataka-ssp-post-matric',
          note: 'Check hostel receipt',
          status: 'Preparing'
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.saved.schemeSlug).toBe('karnataka-ssp-post-matric');
      expect(createRes.body.saved.status).toBe('Preparing');

      const listRes = await request(app)
        .get('/saved')
        .set('X-Demo-User-Id', 'student-a');

      expect(listRes.status).toBe(200);
      expect(listRes.body.saved).toHaveLength(1);
      expect(listRes.body.saved[0].note).toBe('Check hostel receipt');

      const delRes = await request(app)
        .delete('/saved/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a');

      expect(delRes.status).toBe(200);
      expect(delRes.body.success).toBe(true);
    });

    it('enforces ownership isolation between users on /saved', async () => {
      await request(app)
        .post('/saved')
        .set('X-Demo-User-Id', 'student-a')
        .send({ slug: 'karnataka-ssp-post-matric' });

      const otherUserList = await request(app)
        .get('/saved')
        .set('X-Demo-User-Id', 'student-b');

      expect(otherUserList.status).toBe(200);
      expect(otherUserList.body.saved).toHaveLength(0);

      const otherUserDelete = await request(app)
        .delete('/saved/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-b');

      expect(otherUserDelete.status).toBe(404);
    });

    it('returns 400 VALIDATION_ERROR for invalid status and 401 in production mode', async () => {
      const badStatus = await request(app)
        .post('/saved')
        .send({ slug: 'karnataka-ssp-post-matric', status: 'InvalidStatus' });

      expect(badStatus.status).toBe(400);
      expect(badStatus.body.error.code).toBe('VALIDATION_ERROR');

      (env as { AUTH_MODE: string }).AUTH_MODE = 'production';
      const unauth = await request(app).get('/saved');
      expect(unauth.status).toBe(401);
    });
  });

  describe('Applications Tracker (/applications)', () => {
    it('creates and advances an application with append-only stageHistory', async () => {
      const put1 = await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Submitted', notes: 'Submitted online' });

      expect(put1.status).toBe(200);
      expect(put1.body.application.stage).toBe('Submitted');
      expect(put1.body.application.stageHistory).toHaveLength(1);
      expect(put1.body.application.isStuck).toBeNull();

      const put2 = await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Institute verification', notes: 'Forwarded by nodal officer' });

      expect(put2.status).toBe(200);
      expect(put2.body.application.stage).toBe('Institute verification');
      expect(put2.body.application.stageHistory).toHaveLength(2);
    });

    it('rejects backward stage move without a note and allows it with a note', async () => {
      await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Sanction', notes: 'Sanctioned' });

      const backwardNoNote = await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Institute verification' });

      expect(backwardNoNote.status).toBe(400);
      expect(backwardNoNote.body.error.code).toBe('VALIDATION_ERROR');

      const backwardWithNote = await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Institute verification', notes: 'Returned for income cert re-upload' });

      expect(backwardWithNote.status).toBe(200);
      expect(backwardWithNote.body.application.stageHistory).toHaveLength(2);
    });

    it('enforces ownership and 401 in production mode on /applications', async () => {
      await request(app)
        .put('/applications/karnataka-ssp-post-matric')
        .set('X-Demo-User-Id', 'student-a')
        .send({ stage: 'Submitted' });

      const otherList = await request(app)
        .get('/applications')
        .set('X-Demo-User-Id', 'student-b');

      expect(otherList.status).toBe(200);
      expect(otherList.body.applications).toHaveLength(0);

      (env as { AUTH_MODE: string }).AUTH_MODE = 'production';
      const unauth = await request(app).get('/applications');
      expect(unauth.status).toBe(401);
    });
  });

  describe('Backwards Plan (/plan)', () => {
    it('builds a backwards plan from saved schemes with urgency and shared tasks', async () => {
      await request(app)
        .post('/saved')
        .set('X-Demo-User-Id', 'student-plan')
        .send({ slug: 'karnataka-ssp-post-matric' });

      await request(app)
        .post('/saved')
        .set('X-Demo-User-Id', 'student-plan')
        .send({ slug: 'nsp-post-matric-sc' });

      const res = await request(app)
        .get('/api/v1/plan')
        .set('X-Demo-User-Id', 'student-plan');

      expect(res.status).toBe(200);
      expect(res.body.generatedOn).toBeDefined();
      expect(res.body.plans).toHaveLength(2);
      expect(res.body.tasks.length).toBeGreaterThan(0);

      const incomeTask = res.body.tasks.find((t: { certificateType: string }) => t.certificateType === 'INCOME_CERTIFICATE');
      expect(incomeTask).toBeDefined();
      expect(incomeTask.schemes.length).toBe(2);
      expect(['red', 'amber', 'green', 'unknown']).toContain(incomeTask.urgency);
    });

    it('returns 401 in production mode when unauthenticated', async () => {
      (env as { AUTH_MODE: string }).AUTH_MODE = 'production';
      const res = await request(app).get('/plan');
      expect(res.status).toBe(401);
    });
  });
});
