import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { runShellVerification } from '../electron/core/gitWorktree.ts';
import { shellCommand } from '../electron/core/platform.ts';

test('select the host shell without expanding the command or the working directory', () => {
  const input = 'echo "hello world"';
  assert.deepEqual(shellCommand(input, 'win32'), ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', input]]);
  for (const platform of ['darwin', 'linux'] as const) {
    assert.deepEqual(shellCommand(input, platform), ['/bin/sh', ['-c', input]]);
  }
});

test('run verification in a non-ASCII directory and stop after a failure', async context => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'Trio 验收 & test-'));
  context.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  fs.writeFileSync(path.join(folder, 'probe.txt'), 'valid');
  const command = `node -p "require('fs').readFileSync('probe.txt','utf8')"`;
  const success = await runShellVerification([command], folder);
  assert.equal(success.passed, true);
  assert.match(success.combinedOutput, /valid/);
  const failure = await runShellVerification(['exit 7', 'echo not-run'], folder);
  assert.equal(failure.passed, false);
  assert.match(failure.combinedOutput, /exit=7/);
  assert.doesNotMatch(failure.combinedOutput, /not-run/);
});
