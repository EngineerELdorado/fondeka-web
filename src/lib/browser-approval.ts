export type BrowserApprover = { deviceId: string; deviceName: string; platform: "IOS" | "ANDROID" };
export type BrowserApprovalContext = {
  approverDevices: BrowserApprover[];
  expiresAt?: number;
  pollAfterSeconds?: number;
};
export type BrowserRegistrationResult = {
  verified: boolean;
  message: string;
  pollAfterSeconds?: number;
};

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export function approvalPollSeconds(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(2, Math.min(60, value)) : 4;
}

/** The pending endpoint is account-wide. Never show another device's request as this browser's. */
export function browserApprovalContext(value: unknown, deviceId: string): BrowserApprovalContext {
  const source = object(value);
  if (source.newDeviceId !== deviceId || source.status !== "PENDING")
    return { approverDevices: [] };
  const seen = new Set<string>();
  const approverDevices: BrowserApprover[] = [];
  for (const value of Array.isArray(source.approverDevices) ? source.approverDevices : []) {
    const device = object(value);
    const platform = typeof device.platform === "string" ? device.platform.toUpperCase() : "";
    if (
      typeof device.deviceId !== "string" ||
      !device.deviceId.trim() ||
      device.deviceId === deviceId ||
      seen.has(device.deviceId) ||
      (platform !== "IOS" && platform !== "ANDROID")
    )
      continue;
    seen.add(device.deviceId);
    approverDevices.push({
      deviceId: device.deviceId,
      deviceName: typeof device.deviceName === "string" ? device.deviceName.trim() : "",
      platform,
    });
  }
  const expiresAt = typeof source.expiresAt === "string" ? Date.parse(source.expiresAt) : NaN;
  return {
    approverDevices,
    ...(Number.isFinite(expiresAt) ? { expiresAt } : {}),
    ...(typeof source.pollAfterSeconds === "number"
      ? { pollAfterSeconds: approvalPollSeconds(source.pollAfterSeconds) }
      : {}),
  };
}

export type BrowserApprovalState = BrowserApprovalContext & {
  phase: "registering" | "waiting" | "approved" | "expired" | "rejected" | "error";
  busy: boolean;
  networkIssue: boolean;
  error?: unknown;
};
type Client = {
  register: () => Promise<BrowserRegistrationResult>;
  approved: () => Promise<boolean>;
  pending: () => Promise<BrowserApprovalContext>;
};
type Clock = {
  now: () => number;
  schedule: (run: () => void, delay: number) => ReturnType<typeof setTimeout>;
  cancel: (timer: ReturnType<typeof setTimeout>) => void;
};

/** Checks existing approval only. It never makes a trust decision or re-registers on a timer. */
export class BrowserApprovalFlow {
  private state: BrowserApprovalState = {
    phase: "registering",
    busy: true,
    networkIssue: false,
    approverDevices: [],
  };
  private listeners = new Set<() => void>();
  private active = false;
  private visible = true;
  private failures = 0;
  private task?: Promise<void>;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(
    private client: Client,
    private clock: Clock = {
      now: Date.now,
      schedule: (run, delay) => setTimeout(run, delay),
      cancel: (timer) => clearTimeout(timer),
    },
  ) {}
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(change: Partial<BrowserApprovalState>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
  private clearTimer() {
    if (this.timer !== undefined) this.clock.cancel(this.timer);
    this.timer = undefined;
  }
  start() {
    this.active = true;
    if (this.state.phase === "registering") void this.run(true, true);
    else if (this.state.phase === "waiting") void this.run(false, false);
  }
  stop() {
    this.active = false;
    this.clearTimer();
  }
  setVisible(visible: boolean) {
    this.visible = visible;
    this.clearTimer();
    if (visible && this.active && this.state.phase === "waiting") void this.run(false, false);
  }
  check = () => this.run(false, true);
  resend = () => this.run(true, true);
  private run(register: boolean, manual: boolean): Promise<void> {
    if (this.task) return this.task;
    this.clearTimer();
    this.publish({ busy: manual, error: undefined });
    // Defer execution until task is assigned, including synchronous test clients.
    this.task = Promise.resolve().then(async () => {
      try {
        if (register) {
          this.publish({
            phase: "registering",
            networkIssue: false,
            expiresAt: undefined,
            approverDevices: [],
          });
          const result = await this.client.register();
          if (result.verified) {
            this.publish({ phase: "approved" });
            return;
          }
          this.publish({ pollAfterSeconds: approvalPollSeconds(result.pollAfterSeconds) });
        } else if (await this.client.approved()) {
          this.publish({ phase: "approved", networkIssue: false });
          return;
        }
        const context = await this.client.pending().catch(() => undefined);
        const expiresAt = context?.expiresAt ?? this.state.expiresAt;
        this.failures = 0;
        this.publish({
          ...(context || {}),
          expiresAt,
          phase: expiresAt !== undefined && expiresAt <= this.clock.now() ? "expired" : "waiting",
          networkIssue: !context,
        });
      } catch (error) {
        const failure = error as { code?: string; status?: number } | null;
        if (failure?.code === "BROWSER_APPROVAL_REJECTED")
          this.publish({ phase: "rejected", error, networkIssue: false });
        else if (
          register ||
          failure?.code === "BROWSER_VERIFICATION_FAILED" ||
          failure?.status === 401
        )
          this.publish({ phase: "error", error, networkIssue: false });
        else {
          this.failures++;
          this.publish({ phase: "waiting", networkIssue: true });
        }
      } finally {
        this.task = undefined;
        this.publish({ busy: false });
        if (this.active && this.visible && this.state.phase === "waiting") {
          const delay = Math.min(
            60_000,
            approvalPollSeconds(this.state.pollAfterSeconds) *
              1000 *
              2 ** Math.min(this.failures, 4),
          );
          this.timer = this.clock.schedule(() => {
            this.timer = undefined;
            void this.run(false, false);
          }, delay);
        }
      }
    });
    return this.task;
  }
}
