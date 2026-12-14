import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { refreshTokensSingleFlight } from '@/lib/bff/upstream';
import { verifyCsrf } from '@/lib/bff/csrf';
import { getCookiePath } from '@/lib/bff/cookies';
import { getBffUrl } from '@/lib/api/client';
import { PATCH as authPatch, POST as authPost } from '@/app/api/bff/auth/[action]/route';

describe('BFF Single-Flight Refresh Token Rotation', () => {
  it('coalesces 5 concurrent 401 refresh calls into exactly 1 upstream request', async () => {
    let upstreamCount = 0;
    const mockFetch = vi.fn(async () => {
      upstreamCount += 1;
      await new Promise((r) => setTimeout(r, 25));
      return new Response(
        JSON.stringify({
          statusCode: 200,
          data: { accessToken: 'new-at-123', refreshToken: 'new-rt-456' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        refreshTokensSingleFlight('device-abc-123', 'old-refresh-token-xyz999', mockFetch),
      ),
    );

    expect(upstreamCount).toBe(1);
    for (const res of results) {
      expect(res).toEqual({
        status: 'ok',
        tokens: { accessToken: 'new-at-123', refreshToken: 'new-rt-456' },
      });
    }
  });

  it('returns rejected on HTTP 401 and transient_error on HTTP 503', async () => {
    const fetch401 = vi.fn(async () => new Response('{}', { status: 401 })) as unknown as typeof fetch;
    const res401 = await refreshTokensSingleFlight('dev-1', 'rt-rejected-111111111111', fetch401);
    expect(res401).toEqual({ status: 'rejected' });

    const fetch503 = vi.fn(async () => new Response('{}', { status: 503 })) as unknown as typeof fetch;
    const res503 = await refreshTokensSingleFlight('dev-2', 'rt-transient-222222222222', fetch503);
    expect(res503.status).toBe('transient_error');
  });
});

describe('BFF CSRF Guard', () => {
  it('allows safe GET requests without custom header', () => {
    const req = new NextRequest('http://localhost:3000/api/bff/clinics', { method: 'GET' });
    expect(verifyCsrf(req)).toBeNull();
  });

  it('rejects POST without X-Requested-With header (403)', () => {
    const req = new NextRequest('http://localhost:3000/api/bff/admission-plan', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    });
    const res = verifyCsrf(req);
    expect(res?.status).toBe(403);
  });

  it('rejects POST with cross-origin Origin header (403)', () => {
    const req = new NextRequest('http://localhost:3000/api/bff/admission-plan', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'https://evil.example.com',
        'x-requested-with': 'RSA-Web',
      },
    });
    const res = verifyCsrf(req);
    expect(res?.status).toBe(403);
  });

  it('allows same-origin POST with X-Requested-With: RSA-Web', () => {
    const req = new NextRequest('http://localhost:3000/api/bff/admission-plan', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'x-requested-with': 'RSA-Web',
      },
    });
    expect(verifyCsrf(req)).toBeNull();
  });
});

describe('Subpath deployment support (NEXT_PUBLIC_BASE_PATH)', () => {
  const originalBasePath = process.env.NEXT_PUBLIC_BASE_PATH;

  afterEach(() => {
    process.env.NEXT_PUBLIC_BASE_PATH = originalBasePath;
  });

  it('defaults to root path on localhost', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '';
    expect(getCookiePath()).toBe('/');
    expect(getBffUrl('/clinics')).toBe('/api/bff/clinics');
  });

  it('prefixes cookie path and BFF URL cleanly under /pasien', () => {
    process.env.NEXT_PUBLIC_BASE_PATH = '/pasien/';
    expect(getCookiePath()).toBe('/pasien');
    expect(getBffUrl('/clinics')).toBe('/pasien/api/bff/clinics');
  });
});

describe('BFF /api/bff/auth/[action] passthrough routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('forwards POST /api/bff/auth/send-otp with injected deviceId to upstream backend', async () => {
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = String(input);
        capturedBody = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({ statusCode: 200, data: { cooldownSeconds: 60 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }),
    );

    const req = new NextRequest('http://localhost:3000/api/bff/auth/send-otp', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'x-requested-with': 'RSA-Web',
      },
      body: JSON.stringify({ phone: '+6281234567890', purpose: 'register' }),
    });

    const res = await authPost(req, { params: Promise.resolve({ action: 'send-otp' }) });
    expect(res.status).toBe(200);
    expect(capturedUrl).toMatch(/\/auth\/send-otp$/);
    expect(capturedBody.phone).toBe('+6281234567890');
    expect(typeof capturedBody.deviceId).toBe('string');
  });

  it('forwards PATCH /api/bff/auth/setup-pin to upstream backend', async () => {
    let capturedMethod = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedMethod = String(init?.method || '');
        return new Response(JSON.stringify({ statusCode: 200, data: { success: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    const req = new NextRequest('http://localhost:3000/api/bff/auth/setup-pin', {
      method: 'PATCH',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'x-requested-with': 'RSA-Web',
      },
      body: JSON.stringify({ pin: '123456' }),
    });

    const res = await authPatch(req, { params: Promise.resolve({ action: 'setup-pin' }) });
    expect(res.status).toBe(200);
    expect(capturedMethod).toBe('PATCH');
  });
});
