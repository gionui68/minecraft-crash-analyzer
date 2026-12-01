#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { analyzeCrashLog } from '../dist/analyzer.js';

const args = process.argv.slice(2);
const json = args.includes('--json');
const file = args.find((arg) => !arg.startsWith('--'));

if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: mc-crash <crash-report.txt | latest.log> [--json]
       cat latest.log | mc-crash

Prints the detected Minecraft version, loader, Java version and the likely
causes of the crash. Personal paths, IP addresses and UUIDs are redacted.
Online version: https://mctoolbox.net/crash-report-analyzer`);
  process.exit(0);
}

let text;
try {
  text = file ? readFileSync(file, 'utf8') : readFileSync(0, 'utf8');
} catch (error) {
  console.error(file ? `Cannot read ${file}: ${error.message}` : 'Pass a log file or pipe one in. Try --help.');
  process.exit(2);
}

let result;
try {
  result = analyzeCrashLog(text);
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

if (json) {
  const { sanitized, ...rest } = result;
  console.log(JSON.stringify(rest, null, 2));
  process.exit(0);
}

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, value) => (color ? `\x1b[${code}m${value}\x1b[0m` : value);
const tone = { critical: '31', warning: '33', info: '36' };
const meta = result.metadata;

console.log(paint('1', 'Minecraft crash analysis'));
console.log(`Minecraft ${meta.minecraftVersion ?? 'unknown'} | Loader ${meta.loader ?? 'unknown'}${meta.loaderVersion ? ` ${meta.loaderVersion}` : ''} | Java ${meta.javaVersion ?? 'unknown'}`);
if (result.report.description) console.log(`Description: ${result.report.description}`);
console.log('');
for (const issue of result.issues) {
  console.log(paint(tone[issue.severity], `[${issue.severity.toUpperCase()}] ${issue.title}`) + paint('2', ` (confidence: ${issue.confidence})`));
  console.log(`  ${issue.summary}`);
  for (const action of issue.actions) console.log(`  - ${action}`);
  for (const line of issue.evidence) console.log(paint('2', `  > ${line}`));
  console.log('');
}
console.log(paint('2', 'More Minecraft tools: https://mctoolbox.net'));
process.exit(result.issues.some((issue) => issue.severity === 'critical') ? 1 : 0);
