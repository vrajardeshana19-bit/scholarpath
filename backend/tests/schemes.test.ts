import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { discoverOfficialSchemes, isOfficialPortalUrl } from '../src/services/schemeDiscoveryService';

describe('Scheme Endpoints (/schemes, /schemes/:slug)', () => {
  const app = createApp();

  it('lists schemes with pagination metadata', async () => {
    const response = await request(app).get('/schemes?page=1&limit=5');

    expect(response.status).toBe(200);
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 5
    });
  });

  // Test search term that matches the Karnataka SSP scheme (title contains "Karnataka")
  it('filters schemes by search term', async () => {
    const response = await request(app).get('/schemes?q=Karnataka');

    expect(response.status).toBe(200);
    expect(response.body.data).toBeInstanceOf(Array);
    expect(response.body.data.length).toBeGreaterThan(0);
    // Search results now include multiple Karnataka schemes; verify the canonical SSP record is among them.
    const karnatakaSsp = response.body.data.find(
      (scheme: { slug: string }) => scheme.slug === 'karnataka-ssp-post-matric'
    );
    expect(karnatakaSsp).toBeDefined();
    expect(karnatakaSsp.title).toBe('Karnataka SSP Post-Matric Scholarship & Fee Reimbursement');
  });

  it('filters schemes by scope and type', async () => {
    const response = await request(app).get('/schemes?scope=central&type=scholarship');

    expect(response.status).toBe(200);
    expect(response.body.data).toBeInstanceOf(Array);
    for (const scheme of response.body.data) {
      expect(scheme.scope).toBe('central');
      expect(scheme.type).toBe('scholarship');
    }
  });

  it('retrieves scheme details by valid slug', async () => {
    const response = await request(app).get('/schemes/karnataka-ssp-post-matric');

    expect(response.status).toBe(200);
    expect(response.body.scheme).toBeDefined();
    expect(response.body.scheme.slug).toBe('karnataka-ssp-post-matric');
    expect(response.body.scheme.title).toBe('Karnataka SSP Post-Matric Scholarship & Fee Reimbursement');
    expect(response.body.scheme.officialUrl).toBe('https://ssp.postmatric.karnataka.gov.in');
    expect(response.body.scheme.rules).toBeInstanceOf(Array);
    expect(response.body.scheme.requiredDocuments).toBeInstanceOf(Array);
    expect(response.body.scheme.trustData).toBeDefined();
    expect(response.body.scheme.rules[0].key).toBe('demographics.domicileState');
  });

  it('returns 404 NOT_FOUND for non-existent scheme slug', async () => {
    const response = await request(app).get('/schemes/non-existent-scheme-slug-999');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.message).toContain('not found');
  });

  it('returns 400 VALIDATION_ERROR for invalid scope query parameter', async () => {
    const response = await request(app).get('/schemes?scope=invalid_scope');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('Scheme Discovery Endpoint & Service (POST /schemes/discover)', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /schemes/discover returns curated verified official 2026-27 announcements', async () => {
    const response = await request(app)
      .post('/schemes/discover')
      .send({ scope: 'central' });

    expect(response.status).toBe(200);
    expect(response.body.candidates).toBeInstanceOf(Array);
    expect(response.body.candidates.length).toBeGreaterThan(0);
    for (const candidate of response.body.candidates) {
      expect(candidate.verifiedOfficialPortal).toBe(true);
      expect(candidate.scope).toBe('central');
      expect(isOfficialPortalUrl(candidate.officialUrl)).toBe(true);
    }
  });

  it('rejects unverified non-official URLs returned by Gemini and merges valid official ones', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    {
                      slug: 'fake-phishing-scheme',
                      title: 'Fake Phishing Scholarship',
                      authority: 'Scam Org',
                      portalName: 'Fake Portal',
                      officialUrl: 'https://scam-scholarship.example.com/apply',
                      scope: 'central',
                      state: null,
                      type: 'scholarship',
                      category: null,
                      financialBenefit: 'Rs 1,00,000',
                      maxBenefitAmount: 100000,
                      deadline: '2026-12-01',
                      eligibilitySummary: 'Should be rejected due to non-official domain.',
                      requiredDocuments: ['INCOME_CERTIFICATE']
                    },
                    {
                      slug: 'nsp-new-merit-2026',
                      title: 'NSP National Merit Initiative 2026',
                      authority: 'Ministry of Education',
                      portalName: 'National Scholarship Portal',
                      officialUrl: 'https://scholarships.gov.in/merit-2026',
                      scope: 'central',
                      state: null,
                      type: 'scholarship',
                      category: 'GENERAL',
                      financialBenefit: 'Rs 20,000/yr',
                      maxBenefitAmount: 20000,
                      deadline: '2026-12-10',
                      eligibilitySummary: 'Meritorious undergraduate students across India.',
                      requiredDocuments: ['INCOME_CERTIFICATE', 'BONAFIDE_CERTIFICATE']
                    }
                  ])
                }
              ]
            }
          }
        ]
      })
    } as unknown as Response);

    const result = await discoverOfficialSchemes(
      { scope: 'central' },
      { apiKey: 'test-key', model: 'gemini-3.5-flash-lite' }
    );

    expect(result.source).toBe('gemini_discovery');
    expect(result.candidates.some((c) => c.slug === 'fake-phishing-scheme')).toBe(false);
    expect(result.candidates.some((c) => c.slug === 'nsp-new-merit-2026')).toBe(true);
  });
});
