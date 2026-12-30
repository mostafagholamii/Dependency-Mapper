import test from 'node:test';
import assert from 'node:assert/strict';
import {
  redactCommandLine,
  runReadOnlyCommand,
  sanitizeDisplayText,
} from '../security/redaction';

test('redacts flag=value and flag <value> secrets', () => {
  const res = redactCommandLine([
    '/usr/bin/app',
    '--password=supersecret',
    '--token',
    'abc123tokenvalue',
    '--port=8080',
  ]);
  assert.equal(
    res.commandLine,
    '/usr/bin/app --password=[REDACTED] --token [REDACTED] --port=8080'
  );
  assert.equal(res.redactedCount, 2);
});

test('redacts credentials embedded in URLs', () => {
  const res = redactCommandLine([
    'node',
    'worker.js',
    'postgres://admin:myS3cretPass@db.internal:5432/prod',
  ]);
  assert.equal(
    res.commandLine,
    'node worker.js postgres://admin:[REDACTED]@db.internal:5432/prod'
  );
  assert.ok(res.redactedCount >= 1);
});

test('redacts known bearer tokens, API keys, and JWTs', () => {
  const fakeJwt =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart123';
  const res = redactCommandLine([
    'curl',
    '-H',
    'Authorization: Bearer my.secret.token',
    '--header',
    fakeJwt,
    'ghp_1234567890abcdefghij123456',
  ]);
  assert.ok(!res.commandLine.includes('my.secret.token'));
  assert.ok(!res.commandLine.includes('signaturepart123'));
  assert.ok(!res.commandLine.includes('ghp_1234567890'));
  assert.ok(res.redactedCount >= 3);
});

test('strips control characters in display text', () => {
  assert.equal(sanitizeDisplayText('hello\n\r\t\x00world'), 'hello world');
});

test('blocks non-allowlisted binaries in runReadOnlyCommand', async () => {
  await assert.rejects(
    () => runReadOnlyCommand('bash', ['-c', 'echo nope']),
    /not permitted/
  );
});
