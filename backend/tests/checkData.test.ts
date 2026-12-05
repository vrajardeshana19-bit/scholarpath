import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { checkData } from '../src/cli/checkData';

describe('Canonical scheme data validation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates canonical scheme files against the engine schema', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await expect(checkData()).resolves.toBeUndefined();
  });

  it('rejects a syntactically valid file that does not match the scheme schema', async () => {
    const schemesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scholarpath-invalid-schemes-'));
    fs.writeFileSync(path.join(schemesDir, 'invalid.json'), JSON.stringify({ id: 'invalid-scheme' }));
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      await expect(checkData(schemesDir)).rejects.toThrow('Validation failed');
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Schema error in invalid.json'));
    } finally {
      fs.rmSync(schemesDir, { recursive: true, force: true });
    }
  });
});
