export const timingPrefix = "marathoner:training-startup";

export function performanceNow(): number {
  try {
    return globalThis.performance?.now() ?? Date.now();
  } catch {
    return Date.now();
  }
}

export function recordDuration(name: string, startedAt: number): void {
  try {
    globalThis.performance?.measure(name, {
      start: startedAt,
      end: performanceNow(),
    });
  } catch {
    // Privacy-safe startup timing must never change synchronization behavior.
  }
}

// The existing snapshot measurements start when the training provider mounts.
// These spans also cover the work before and after that provider, on the same
// Performance timeline. Only fixed labels and elapsed time leave this module.
export function startStartupStage(stage: "verification" | "session" | "token" | "consent" | "guidance") {
  const start = performanceNow();
  return () => recordDuration(`${timingPrefix}:${stage}`, start);
}

export function recordStartupMilestone(stage: "public" | "experience") {
  recordDuration(`${timingPrefix}:${stage}`, 0);
}
