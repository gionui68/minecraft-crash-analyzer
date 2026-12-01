export declare const MAX_CRASH_LOG_SIZE: number;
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
        sections: {
            name: string;
            content: string;
        }[];
        memory: {
            freeBytes: number;
            allocatedBytes: number;
            maxBytes: number;
        } | null;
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
export declare function redactCrashLog(text: string): string;
export declare function analyzeCrashLog(rawText: string): CrashAnalysis;
