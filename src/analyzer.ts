export const MAX_CRASH_LOG_SIZE = 8 * 1024 * 1024;

export type CrashSeverity = 'critical' | 'warning' | 'info';
export type CrashConfidence = 'high' | 'medium' | 'low';

export interface CrashIssue {
  id: string;
  severity: CrashSeverity;
  confidence: CrashConfidence;
  title: string;
  summary: string;
  actions: string[];
  evidence: string[];
}

export interface CrashAnalysis {
  report: {
    header: string | null;
    time: string | null;
    description: string | null;
    stackTrace: string | null;
    sections: { name: string; content: string }[];
    memory: { freeBytes: number; allocatedBytes: number; maxBytes: number } | null;
  };
  metadata: {
    minecraftVersion: string | null;
    loader: string | null;
    loaderVersion: string | null;
    javaVersion: string | null;
  };
  issues: CrashIssue[];
  lineCount: number;
  sanitized: string;
  privacyRedactions: boolean;
  analyzedAt: string;
}

const clean = (value?: string | null) => value?.trim().replace(/[),;]+$/, '') || null;

function firstMatch(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return clean(match[1]);
  }
  return null;
}

function evidence(text: string, pattern: RegExp, limit = 3) {
  return text
    .split(/\r?\n/)
    .filter((line) => pattern.test(line))
    .slice(0, limit)
    .map((line) => line.trim().slice(0, 280));
}

function issue(
  id: string,
  severity: CrashSeverity,
  confidence: CrashConfidence,
  title: string,
  summary: string,
  actions: string[],
  lines: string[] = [],
): CrashIssue {
  return { id, severity, confidence, title, summary, actions, evidence: lines };
}

export function redactCrashLog(text: string) {
  return text
    .replace(/([A-Za-z]:\\Users\\)[^\\\s]+/gi, '$1<user>')
    .replace(/(\/home\/)[^/\s]+/gi, '$1<user>')
    .replace(/(\/Users\/)[^/\s]+/gi, '$1<user>')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, '<ip-address>')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi, '<uuid>')
    .replace(/((?:access|auth|session|client)[_-]?token\s*[:=]\s*)[^\s,;]+/gi, '$1<redacted>');
}

export function analyzeCrashLog(rawText: string): CrashAnalysis {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Paste a crash report or latest.log first.');
  }
  if (new TextEncoder().encode(rawText).length > MAX_CRASH_LOG_SIZE) {
    throw new Error('This log is larger than 8 MB. Trim older entries and try again.');
  }

  const text = redactCrashLog(rawText.replace(/\0/g, '').replace(/\r\n?/g, '\n'));
  // 26.3 CrashReport.getFriendlyReport/getDetails and
  // CrashReportCategory.getDetails delimit categories with -- name --.
  const sectionPattern = /^-- (.+) --\s*$/gm;
  const markers = [...text.matchAll(sectionPattern)];
  const sections = markers.map((match, index) => ({
    name: match[1],
    content: text.slice(match.index! + match[0].length, markers[index + 1]?.index ?? text.length).trim(),
  }));
  const descriptionMatch = /^Description:[ \t]*(.*)$/m.exec(text);
  const stackTrace = descriptionMatch
    ? text.slice(descriptionMatch.index + descriptionMatch[0].length).split('A detailed walkthrough of the error, its code path and all known details is as follows:')[0].trim() || null
    : null;
  // SystemReport: free / total allocated up to maximum, all in bytes.
  const memoryMatch = /^\s*Memory: (\d+) bytes \([^\n]+?\) \/ (\d+) bytes \([^\n]+?\) up to (\d+) bytes/m.exec(text);
  const report: CrashAnalysis['report'] = {
    header: /^---- Minecraft Crash Report ----$/m.test(text) ? '---- Minecraft Crash Report ----' : null,
    time: firstMatch(text, [/^Time:[ \t]*(.+)$/m]),
    description: clean(descriptionMatch?.[1]),
    stackTrace,
    sections,
    memory: memoryMatch ? { freeBytes: Number(memoryMatch[1]), allocatedBytes: Number(memoryMatch[2]), maxBytes: Number(memoryMatch[3]) } : null,
  };
  const minecraftVersion = firstMatch(text, [
    /Minecraft Version:\s*([^\s]+)/i,
    /(?:Starting|Loading) Minecraft\s+([^\s]+)/i,
    /minecraft@([0-9][\w.+-]*)/i,
  ]);
  const javaVersion = firstMatch(text, [
    /Java Version:\s*([^,\s]+)/i,
    /java version[=:"\s]+([0-9][\w.+_-]*)/i,
    /Java is version\s+([^,\s]+)/i,
  ]);

  let loader: string | null = null;
  if (/neoforge|net\.neoforged/i.test(text)) loader = 'NeoForge';
  else if (/fabric loader|fabricloader|net\.fabricmc/i.test(text)) loader = 'Fabric';
  else if (/quilt loader|org\.quiltmc/i.test(text)) loader = 'Quilt';
  else if (/minecraft forge|forge mod loader|net\.minecraftforge/i.test(text)) loader = 'Forge';

  const loaderVersion = firstMatch(text, [
    /(?:Fabric Loader|fabricloader)[\s/:@]+([0-9][\w.+-]*)/i,
    /(?:NeoForge|neoforge)[\s/:@]+([0-9][\w.+-]*)/i,
    /(?:Forge|forge)[\s/:@]+([0-9]{2,}[\w.+-]*)/i,
    /(?:Quilt Loader|quilt_loader)[\s/:@]+([0-9][\w.+-]*)/i,
  ]);

  const issues: CrashIssue[] = [];

  if (report.description === 'Watching Server') {
    issues.push(issue('watchdog', 'critical', 'high', 'The server watchdog stopped a stalled server',
      'A server tick exceeded the watchdog time limit. The captured server thread shows where it was working; this alone does not prove the underlying cause.',
      ['Inspect the server thread in the stack trace and Thread Dump.', 'Compare the preceding latest.log entries with the time of the stall.'],
      evidence(text, /^Description:|ServerHangWatchdog|A single server tick took/i)));
  }
  if (/Registry loading errors|Failed to load datapacks/i.test(text)) {
    issues.push(issue('datapacks', 'critical', 'high', 'Registry or datapack loading failed',
      'The server could not finish loading its data. The earlier registry errors identify the rejected entries; this message alone does not identify a faulty pack.',
      ['Inspect the registry errors before the final startup failure.', 'Check the named data entries and pack versions in a copy of the server.'],
      evidence(text, /Registry loading errors|Failed to load datapacks/i)));
  }

  if (/outofmemoryerror|java heap space|gc overhead limit exceeded/i.test(text)) {
    issues.push(issue('memory', 'critical', 'high', 'Minecraft ran out of memory',
      'Java could not allocate enough memory to keep the game or modpack running.',
      ['Increase the launcher memory allocation gradually.', 'Remove unusually heavy mods or high-resolution resource packs.', 'Use 64-bit Java and avoid allocating nearly all system RAM.'],
      evidence(text, /outofmemoryerror|java heap space|gc overhead/i)));
  }

  if (/unsupportedclassversionerror|class file version \d+\.\d+/i.test(text)) {
    issues.push(issue('java-version', 'critical', 'high', 'The Java version is incompatible',
      'A mod or loader was compiled for a newer Java release than the one currently running Minecraft.',
      ['Select the Java version required by your Minecraft and loader version.', 'Update the Java executable path in your launcher.', 'Restart the launcher after changing Java.'],
      evidence(text, /unsupportedclassversionerror|class file version/i)));
  }

  if (/duplicate(?:mods| mod)|duplicatemodsfoundexception|found duplicate/i.test(text)) {
    issues.push(issue('duplicate-mods', 'critical', 'high', 'Duplicate mods were detected',
      'Two files provide the same mod ID, often because old and new versions are both in the mods folder.',
      ['Search the mods folder for the duplicate mod ID or filename.', 'Keep only the version matching this Minecraft version and loader.', 'Check nested folders created by mod managers.'],
      evidence(text, /duplicate(?:mods| mod)|duplicatemodsfoundexception|found duplicate/i)));
  }

  const dependencyPattern = /requires.+(?:which is missing|but it is not installed)|depends on.+(?:missing|not installed)|missing (?:mandatory )?dependenc|depends on [\w.-]+ @ \[[^\]]+\], which is missing/i;
  if (dependencyPattern.test(text)) {
    const missing = firstMatch(text, [
      /requires(?: any version of)? ['"]?([\w.-]+)['"]?.{0,90}(?:which is missing|not installed)/i,
      /missing (?:mandatory )?dependenc(?:y|ies)[:\s]+['"]?([\w.-]+)/i,
      /depends on ['"]?([\w.-]+)['"]?.{0,90}(?:missing|not installed)/i,
    ]);
    issues.push(issue('missing-dependency', 'critical', 'high', 'A required dependency is missing',
      'At least one mod cannot start because a required library or dependency is absent. The evidence identifies the requirement when the loader provides it.',
      ['Identify the missing dependency in the evidence below.', "Download it from the mod author's official project page.", 'Match its Minecraft version and mod loader before installing.'],
      evidence(text, dependencyPattern)));
  }

  if (/incompatible mod set|mod resolution encountered|requires version .+ of .+ but/i.test(text)) {
    issues.push(issue('incompatible-set', 'critical', 'high', 'The installed mod versions are incompatible',
      'The loader found requirements that the current Minecraft, loader, or dependency versions do not satisfy.',
      ['Read the required and installed versions in the evidence.', 'Update or downgrade the named mod instead of changing every mod at once.', 'Confirm that every file targets the same Minecraft version and loader.'],
      evidence(text, /incompatible mod set|mod resolution encountered|requires version .+ but/i)));
  }

  if (/mixin (?:apply )?failed|mixinapplyerror|invalidmixinexception|mixins?\.json/i.test(text)) {
    const owner = firstMatch(text, [/from mod\s+['"]?([\w.-]+)/i, /\[([\w.-]+)\.mixins?\.json/i, /([\w.-]+)\.mixins?\.json/i]);
    issues.push(issue('mixin', 'warning', owner ? 'high' : 'medium', 'A mod failed while modifying game code',
      'A Mixin transformation failed, usually because of a version mismatch or conflict between core mods.',
      ['Update the mod named near the first Mixin error.', 'Update connected rendering or optimization mods as a compatible group.', 'Temporarily remove the suspected mod from a copied instance and reproduce the crash.'],
      evidence(text, /mixin (?:apply )?failed|mixinapplyerror|invalidmixinexception|mixins?\.json/i)));
  }

  if (/noclassdeffounderror|classnotfoundexception/i.test(text)) {
    const className = firstMatch(text, [/(?:NoClassDefFoundError|ClassNotFoundException):\s*([^\s]+)/i]);
    issues.push(issue('missing-class', 'warning', 'medium', 'A required Java class could not be found',
      'Minecraft could not load a class named in the evidence. This often points to a missing dependency or wrong mod build.',
      ['Check the first mod namespace shown in the stack trace.', 'Verify all required libraries are installed.', 'Replace mods downloaded for a different loader or Minecraft version.'],
      evidence(text, /noclassdeffounderror|classnotfoundexception/i)));
  }

  if (/invalid (?:mod|jar) file|failed to load mod|not a valid mod file|zip end header not found/i.test(text)) {
    issues.push(issue('broken-file', 'warning', 'high', 'A mod file is invalid or corrupted',
      'The loader could not read one of the files in the mods folder.',
      ['Remove the file named in the evidence.', 'Download it again from the official project page.', 'Do not unzip normal mod JAR files before placing them in the mods folder.'],
      evidence(text, /invalid (?:mod|jar) file|failed to load mod|not a valid mod file|zip end header not found/i)));
  }

  if (/dedicated server.+client|cannot be loaded on a dedicated server|environment type client/i.test(text)) {
    issues.push(issue('wrong-environment', 'warning', 'high', 'A client-only mod is installed on the server',
      'The server is trying to load code intended only for a Minecraft client.',
      ['Remove the named client-only mod from the server mods folder.', 'Keep it on player clients if the author supports client-only use.', "Check the project page's environment requirements."],
      evidence(text, /dedicated server.+client|cannot be loaded on a dedicated server|environment type client/i)));
  }

  if (/opengl error|glfw error|failed to create window|pixel format not accelerated|driver does not appear to support opengl/i.test(text)) {
    issues.push(issue('graphics', 'warning', 'medium', 'Minecraft could not initialize graphics',
      'The crash points to an OpenGL, window creation, or graphics driver problem.',
      ['Update the graphics driver from Intel, AMD, or NVIDIA directly.', 'Make sure Minecraft uses the intended GPU.', 'Test without shaders and rendering mods.'],
      evidence(text, /opengl error|glfw error|failed to create window|pixel format not accelerated|support opengl/i)));
  }

  if (!issues.length && /exit code\s*:?\s*1\b/i.test(text)) {
    issues.push(issue('generic-exit-1', 'info', 'low', 'Exit Code 1 is only a symptom',
      'The exit code does not identify the cause, and this extract does not contain the underlying exception.',
      ["Open the instance's logs folder and use latest.log.", 'Also check the crash-reports folder for the newest report.', 'Include the section beginning with “Caused by” or “Exception”.'],
      evidence(text, /exit code\s*:?\s*1\b/i)));
  }

  if (!issues.length) {
    issues.push(issue('unknown', 'info', 'low', 'No known failure pattern was found',
      'The log may be incomplete, heavily truncated, or contain an error this rule set does not recognize yet.',
      ['Use the full latest.log from the affected instance.', 'Look for a newer file in the crash-reports folder.', 'Share the sanitized report with the modpack or loader support channel.']));
  }

  const rank: Record<CrashSeverity, number> = { critical: 0, warning: 1, info: 2 };
  issues.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return {
    report,
    metadata: { minecraftVersion, loader, loaderVersion, javaVersion },
    issues,
    lineCount: text.split(/\r?\n/).length,
    sanitized: text,
    privacyRedactions: text !== rawText,
    analyzedAt: new Date().toISOString(),
  };
}
