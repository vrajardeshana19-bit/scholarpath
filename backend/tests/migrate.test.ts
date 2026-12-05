import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PoolClient } from 'pg';
import fs from 'fs';
import { runMigrations } from '../src/db/migrate';
import { pool } from '../src/db';

describe('Database Migration Runner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('runs cleanly when no pending migrations remain', async () => {
    // Mock client to return migration already applied
    const mockClient = {
      query: vi.fn().mockImplementation((queryText: string) => {
        if (queryText.includes('CREATE TABLE IF NOT EXISTS _schema_migrations')) {
          return Promise.resolve({ rows: [] });
        }
        if (queryText.includes('SELECT name FROM _schema_migrations')) {
          return Promise.resolve({
            rows: [
              { name: '001_initial_schema.sql' },
              { name: '002_add_imported_by.sql' },
              { name: '003_create_scheme_audit.sql' },
              { name: '004_create_dataset_info.sql' },
              { name: '005_saved_and_applications.sql' }
            ]
          });
        }
        return Promise.resolve({ rows: [] });
      }),
      release: vi.fn()
    };

    vi.spyOn(pool, 'connect').mockResolvedValue(mockClient as unknown as PoolClient);

    const result = await runMigrations();

    expect(result.applied).toEqual([]);
    expect(result.skipped).toEqual([
      '001_initial_schema.sql',
      '002_add_imported_by.sql',
      '003_create_scheme_audit.sql',
      '004_create_dataset_info.sql',
      '005_saved_and_applications.sql'
    ]);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('applies pending migration files when not yet in tracking table', async () => {
    const mockClient = {
      query: vi.fn().mockImplementation((queryText: string) => {
        if (queryText.includes('CREATE TABLE IF NOT EXISTS _schema_migrations')) {
          return Promise.resolve({ rows: [] });
        }
        if (queryText.includes('SELECT name FROM _schema_migrations')) {
          return Promise.resolve({ rows: [] });
        }
        return Promise.resolve({ rows: [] });
      }),
      release: vi.fn()
    };

    vi.spyOn(pool, 'connect').mockResolvedValue(mockClient as unknown as PoolClient);
    vi.spyOn(fs, 'readdirSync').mockReturnValue(['001_initial_schema.sql'] as unknown as fs.Dirent[]);
    vi.spyOn(fs, 'readFileSync').mockReturnValue('-- Mock SQL');

    const result = await runMigrations();

    expect(result.applied).toEqual(['001_initial_schema.sql']);
    expect(result.skipped).toEqual([]);
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('applies migrations in filename order even when the filesystem returns them unsorted', async () => {
    const migrationFiles = [
      '004_create_dataset_info.sql',
      '002_add_imported_by.sql',
      '003_create_scheme_audit.sql',
      '001_initial_schema.sql'
    ];
    const appliedSql: string[] = [];
    const mockClient = {
      query: vi.fn().mockImplementation((queryText: string) => {
        if (queryText.includes('SELECT name FROM _schema_migrations')) {
          return Promise.resolve({ rows: [] });
        }
        if (queryText.startsWith('-- migration:')) {
          appliedSql.push(queryText.trim());
        }
        return Promise.resolve({ rows: [] });
      }),
      release: vi.fn()
    };

    vi.spyOn(pool, 'connect').mockResolvedValue(mockClient as unknown as PoolClient);
    vi.spyOn(fs, 'readdirSync').mockReturnValue(migrationFiles as unknown as fs.Dirent[]);
    vi.spyOn(fs, 'readFileSync').mockImplementation(((filePath: fs.PathOrFileDescriptor) =>
      `-- migration:${String(filePath).split(/[\\/]/).pop()}`) as typeof fs.readFileSync);

    const result = await runMigrations();

    expect(result.applied).toEqual([
      '001_initial_schema.sql',
      '002_add_imported_by.sql',
      '003_create_scheme_audit.sql',
      '004_create_dataset_info.sql'
    ]);
    expect(appliedSql).toEqual(result.applied.map((file) => `-- migration:${file}`));
    expect(mockClient.release).toHaveBeenCalled();
  });
});
