import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';

describe('Workflow Endpoints (/quick-check, /compare, /preflight/:slug, /conflicts)', () => {
  const app = createApp();
  const originalAuthMode = env.AUTH_MODE;

  beforeEach(() => {
    (env as { AUTH_MODE: string }).AUTH_MODE = 'demo';
  });

  afterEach(() => {
    (env as { AUTH_MODE: string }).AUTH_MODE = originalAuthMode;
  });

  describe('POST /quick-check', () => {
    it('evaluates partial profile without auth and returns count, top3, and assumptions', async () => {
      const res = await request(app)
        .post('/quick-check')
        .send({
          state: 'Karnataka',
          educationLevel: 'UNDERGRADUATE',
          course: 'B.E. Computer Science',
          category: 'SC',
          annualIncome: 180000,
          gender: 'FEMALE'
        });

      expect(res.status).toBe(200);
      expect(typeof res.body.count).toBe('number');
      expect(res.body.count).toBeGreaterThan(0);
      expect(Array.isArray(res.body.top3)).toBe(true);
      expect(res.body.top3.length).toBeLessThanOrEqual(3);
      expect(Array.isArray(res.body.assumptions)).toBe(true);
      expect(res.body.assumptions.length).toBeGreaterThan(0);
    });

    it('returns 400 VALIDATION_ERROR for negative income or missing fields', async () => {
      const res = await request(app)
        .post('/api/v1/quick-check')
        .send({
          state: 'Karnataka',
          annualIncome: -500
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /compare', () => {
    it('returns aligned comparison and conflicts for 2 to 3 schemes', async () => {
      const res = await request(app).get(
        '/compare?slugs=nsp-central-sector-ug,nsp-post-matric-sc,karnataka-ssp-post-matric'
      );

      expect(res.status).toBe(200);
      expect(res.body.schemes).toHaveLength(3);
      expect(res.body.schemes[0]).toHaveProperty('benefit');
      expect(res.body.schemes[0]).toHaveProperty('keyRules');
      expect(res.body.schemes[0]).toHaveProperty('requiredDocuments');
      expect(res.body.schemes[0]).toHaveProperty('deadline');
      expect(res.body.schemes[0]).toHaveProperty('trust');
      expect(Array.isArray(res.body.conflicts)).toBe(true);
      expect(res.body.conflicts.length).toBe(3);
    });

    it('returns 400 when fewer than 2 or more than 3 slugs are passed', async () => {
      const oneSlug = await request(app).get('/compare?slugs=nsp-central-sector-ug');
      expect(oneSlug.status).toBe(400);

      const fourSlugs = await request(app).get(
        '/compare?slugs=nsp-central-sector-ug,nsp-post-matric-sc,karnataka-ssp-post-matric,aicte-pragati-degree'
      );
      expect(fourSlugs.status).toBe(400);
    });
  });

  describe('POST /preflight/:slug', () => {
    it('never returns READY when any check is unsure', async () => {
      const res = await request(app)
        .post('/preflight/karnataka-ssp-post-matric')
        .send({
          answers: {
            isAadhaarSeededWithBank: 'yes',
            isNameMatchingAadhaar: 'yes',
            isDobMatchingAadhaar: 'yes',
            isIncomeCertificateValidCurrentYear: 'unsure',
            isCasteCertificateValid: 'yes',
            isDomicileCertificateValid: 'yes'
          }
        });

      expect(res.status).toBe(200);
      expect(res.body.overallStatus).not.toBe('READY');
      expect(res.body.overallStatus).toBe('VERIFY_FIRST');
      expect(res.body.disclaimer).toContain('Preliminary assessment');
    });

    it('returns FIX_FIRST when any check is no, and READY when all are yes', async () => {
      const fixRes = await request(app)
        .post('/preflight/karnataka-ssp-post-matric')
        .send({
          answers: {
            isAadhaarSeededWithBank: 'no',
            isNameMatchingAadhaar: 'yes',
            isDobMatchingAadhaar: 'yes',
            isIncomeCertificateValidCurrentYear: 'yes',
            isCasteCertificateValid: 'yes',
            isDomicileCertificateValid: 'yes'
          }
        });

      expect(fixRes.status).toBe(200);
      expect(fixRes.body.overallStatus).toBe('FIX_FIRST');

      const readyRes = await request(app)
        .post('/preflight/karnataka-ssp-post-matric')
        .send({
          answers: {
            isAadhaarSeededWithBank: 'yes',
            isNameMatchingAadhaar: 'yes',
            isDobMatchingAadhaar: 'yes',
            isIncomeCertificateValidCurrentYear: 'yes',
            CASTE_CERTIFICATE: 'yes',
            INCOME_CERTIFICATE: 'yes',
            DOMICILE_CERTIFICATE: 'yes',
            MARKSHEET: 'yes'
          }
        });

      expect(readyRes.status).toBe(200);
      expect(readyRes.body.overallStatus).toBe('READY');
    });

    it('returns 401 in production mode when unauthenticated and 400 on invalid answer', async () => {
      const badAns = await request(app)
        .post('/preflight/karnataka-ssp-post-matric')
        .send({ answers: { isAadhaarSeededWithBank: 'maybe' } });
      expect(badAns.status).toBe(400);

      (env as { AUTH_MODE: string }).AUTH_MODE = 'production';
      const unauth = await request(app)
        .post('/preflight/karnataka-ssp-post-matric')
        .send({ answers: { isAadhaarSeededWithBank: 'yes' } });
      expect(unauth.status).toBe(401);
    });
  });

  describe('GET /conflicts', () => {
    it('returns pairConflict results and bestStack suggestion', async () => {
      const res = await request(app).get(
        '/api/v1/conflicts?slugs=nsp-central-sector-ug,nsp-post-matric-sc,karnataka-ssp-post-matric'
      );

      expect(res.status).toBe(200);
      expect(res.body.pairs.length).toBe(3);
      expect(res.body.bestStack).toBeDefined();
      expect(Array.isArray(res.body.bestStack.selectedSchemeIds)).toBe(true);
      expect(Array.isArray(res.body.bestStack.rejectedSchemeIds)).toBe(true);
      expect(['amount', 'count']).toContain(res.body.bestStack.stackingBasis);
    });

    it('returns 400 when slugs query is missing or has fewer than 2 items', async () => {
      const res = await request(app).get('/conflicts?slugs=nsp-central-sector-ug');
      expect(res.status).toBe(400);
    });

    it('gracefully handles client-discovered slugs alongside verified schemes without returning 404', async () => {
      const res = await request(app).get(
        '/api/v1/conflicts?slugs=nsp-central-sector-ug,aicte-swanath-2026,karnataka-ssp-post-matric'
      );
      expect(res.status).toBe(200);
      expect(res.body.bestStack.selectedSchemeIds).toContain('aicte-swanath-2026');
    });
  });
});
