import { describe, it, expect } from 'vitest';
import { Client } from 'pg';
import { buildPoolConfig } from '../src/db';

describe('Database SSL Pool Configuration', () => {
  it('keeps SSL disabled for local Docker/localhost connections in development', () => {
    const config = buildPoolConfig(
      'postgresql://postgres:postgres@localhost:5432/scholarpath_dev',
      'development'
    );

    expect(config.ssl).toBeUndefined();
    expect(config.connectionTimeoutMillis).toBe(5000);
  });

  it('keeps SSL disabled for localhost even when NODE_ENV=production', () => {
    const config = buildPoolConfig(
      'postgresql://postgres:postgres@127.0.0.1:5432/scholarpath_dev',
      'production'
    );

    expect(config.ssl).toBeUndefined();
  });

  it('enables SSL with rejectUnauthorized=false for .render.com URLs in development', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@dpg-abc123-a.oregon-postgres.render.com/scholarpath',
      'development'
    );

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.connectionTimeoutMillis).toBe(10000);

    const client = new Client(config);
    expect(client.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('preserves rejectUnauthorized=false in pg Client when sslmode=require is present', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@dpg-abc123-a.oregon-postgres.render.com/scholarpath?sslmode=require',
      'development'
    );

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.connectionString).not.toContain('sslmode=require');

    const client = new Client(config);
    expect(client.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('enables SSL with rejectUnauthorized=false when sslmode=no-verify is present', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@db.example.com:5432/scholarpath?sslmode=no-verify',
      'development'
    );

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    const client = new Client(config);
    expect(client.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('enables SSL with rejectUnauthorized=false for non-localhost hosts when NODE_ENV=production', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@dpg-abc123-a:5432/scholarpath',
      'production'
    );

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
  });

  it('disables SSL when sslmode=disable is explicitly specified', () => {
    const config = buildPoolConfig(
      'postgresql://user:pass@dpg-abc123-a.oregon-postgres.render.com/scholarpath?sslmode=disable',
      'production'
    );

    expect(config.ssl).toBe(false);
    const client = new Client(config);
    expect(client.ssl).toBe(false);
  });

  it('preserves strict verification when sslmode=verify-full is specified', () => {
    const url = 'postgresql://user:pass@db.example.com:5432/scholarpath?sslmode=verify-full';
    const config = buildPoolConfig(url, 'production');

    expect(config.connectionString).toBe(url);
    expect(config.ssl).toBeUndefined();
  });
});
