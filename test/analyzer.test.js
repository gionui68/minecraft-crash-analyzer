import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeCrashLog } from '../dist/analyzer.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const ids = (result) => result.issues.map((issue) => issue.id);

test('Fabric missing dependency', () => {
  const result = analyzeCrashLog(fixture('fabric-missing-dependency.log'));
  assert.equal(result.metadata.minecraftVersion, '1.21.1');
  assert.equal(result.metadata.loader, 'Fabric');
  assert.equal(result.metadata.loaderVersion, '0.16.5');
  assert.ok(ids(result).includes('missing-dependency'));
  assert.ok(result.issues[0].evidence.some((line) => line.includes('fabric-api')));
});

test('Forge crash report running out of memory', () => {
  const result = analyzeCrashLog(fixture('out-of-memory.txt'));
  assert.equal(result.report.description, 'Exception in server tick loop');
  assert.equal(result.metadata.minecraftVersion, '1.20.1');
  assert.equal(result.metadata.loader, 'Forge');
  assert.equal(result.metadata.javaVersion, '17.0.12');
  assert.equal(result.report.memory.maxBytes, 2147483648);
  assert.deepEqual(ids(result), ['memory']);
});

test('Java too old for the loader, with the user name redacted', () => {
  const result = analyzeCrashLog(fixture('java-version.log'));
  assert.ok(ids(result).includes('java-version'));
  assert.ok(!ids(result).includes('generic-exit-1'));
  assert.ok(result.sanitized.includes('Users\\<user>\\AppData'));
  assert.ok(!result.sanitized.includes('Steve'));
  assert.equal(result.privacyRedactions, true);
});

test('unknown log still returns guidance and empty input is rejected', () => {
  assert.equal(analyzeCrashLog('[main/INFO]: Hello').issues[0].id, 'unknown');
  assert.throws(() => analyzeCrashLog('   '), /Paste a crash report/);
});
