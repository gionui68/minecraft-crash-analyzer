# Minecraft Crash Analyzer

Paste a Minecraft crash report or `latest.log` and get the likely cause in plain English: missing dependencies, duplicate mods, the wrong Java version, out of memory, Mixin failures, client-only mods on a server, broken JAR files, graphics driver errors and more.

**Use it online, no install:** [mctoolbox.net/crash-report-analyzer](https://mctoolbox.net/crash-report-analyzer) (supports Java 25 / Minecraft 26.4.1, Fabric, NeoForge, Forge, and Quilt crash logs directly in the browser).

This repository is the same analyzer as a standalone package you can run on your own machine. It has no runtime dependencies and works fully offline.

## What it reads

- Minecraft version, mod loader (Fabric, Forge, NeoForge, Quilt), loader version and Java version
- The crash description, stack trace, report sections and JVM memory line
- Known failure patterns, each with a severity, a confidence level, the evidence lines it matched and the steps to fix it

Personal details are redacted before anything is shown: your user name in file paths, IP addresses, UUIDs and access tokens.

## Run it

Requires Node.js 18 or newer.

```bash
git clone https://github.com/gionui68/minecraft-crash-analyzer.git
cd minecraft-crash-analyzer
```

### Local web page

```bash
npm start
```

Open http://localhost:4173, then paste a log or drop the file onto the page.

### Command line

```bash
node bin/cli.js path/to/crash-2026-12-01_12.00.00-client.txt
node bin/cli.js .minecraft/logs/latest.log --json
cat latest.log | node bin/cli.js
```

The command exits with code 1 when it finds a critical problem, so you can use it in server start scripts.

Example output:

```
Minecraft crash analysis
Minecraft 1.21.1 | Loader Fabric 0.16.5 | Java unknown

[CRITICAL] A required dependency is missing (confidence: high)
  At least one mod cannot start because a required library or dependency is absent.
  - Identify the missing dependency in the evidence below.
  - Download it from the mod author's official project page.
  - Match its Minecraft version and mod loader before installing.
  > - Mod 'Sodium Extra' (sodium-extra) 0.6.0 requires any version of fabric-api, which is missing!
```

### As a library

```js
import { analyzeCrashLog } from './dist/analyzer.js';

const result = analyzeCrashLog(text);
console.log(result.metadata.loader, result.issues.map((issue) => issue.title));
```

Types are in `dist/analyzer.d.ts`. The TypeScript source is `src/analyzer.ts`; run `npm install && npm run build` after editing it.

## Where to find your logs

| Launcher | Folder |
|---|---|
| Vanilla launcher (Windows) | `%APPDATA%\.minecraft\logs` and `crash-reports` |
| Vanilla launcher (macOS) | `~/Library/Application Support/minecraft/logs` |
| Prism Launcher, MultiMC | Instance folder, then `.minecraft/logs` |
| CurseForge app | Instance folder, then `logs` and `crash-reports` |
| Dedicated server | `logs/latest.log` and `crash-reports` next to the server JAR |

An "Exit Code 1" message from the launcher is only a symptom. Use `latest.log` or the newest crash report instead.

## Tests

```bash
npm test
```

## Contributing

New crash patterns are welcome. Add a short sample log to `test/fixtures`, a matching rule in `src/analyzer.ts` and a test case.

## More Minecraft tools

This analyzer is part of [MC Toolbox](https://mctoolbox.net), a collection of 155 browser-based Minecraft tools for Java 26.4.1 and Bedrock 26.71: [MRPack to ZIP Converter](https://mctoolbox.net/mrpack-to-zip), [ZIP to MRPack Converter](https://mctoolbox.net/zip-to-mrpack), [Pack Converter](https://mctoolbox.net/pack-converter), [Datapack Studio](https://mctoolbox.net/datapack-studio), [Minecraft Schematic Converter](https://mctoolbox.net/minecraft-schematic-converter), and [Seed Map](https://mctoolbox.net/seed-map).

Every tool, grouped by task, is listed in [Awesome Minecraft Online Tools](https://github.com/gionui68/awesome-minecraft-online-tools).

## License

MIT
