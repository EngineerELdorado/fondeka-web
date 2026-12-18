import {
  cents,
  currency,
  fundingResolved,
  object,
  resellerPath,
  terminalStatus,
  type Json,
} from "./reseller";

export type OperationKind = "fund" | "redeem" | "sale";
export type OperationRecord = {
  version: 1;
  kind: OperationKind;
  path: string;
  body: Json;
  context?: Json;
  transactionId?: number;
  result?: Json;
  rejected?: boolean;
  createdAt: string;
};
export type OperationState = {
  ready: boolean;
  busy: boolean;
  submitting?: boolean;
  record?: OperationRecord;
  error?: string;
  blocked?: boolean;
  dismissedFeedbackKey?: string;
};
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
type Request = <T>(path: string, init?: RequestInit) => Promise<T>;
export const operationPrefix = "fondeka-reseller-operation:v1:";
const positiveId = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
const validKey = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(v);
function validBody(kind: OperationKind, body: Json) {
  if (kind === "redeem")
    return (
      (cents(body.points) ?? 0) > 0 && !!currency(body.currency) && validKey(body.idempotencyKey)
    );
  if (kind === "fund")
    return (
      (cents(body.amount) ?? 0) > 0 &&
      Number.isSafeInteger(body.requirementsVersion) &&
      Number(body.requirementsVersion) >= 0 &&
      positiveId(object(body.paymentMethod).id) &&
      validKey(body.idempotencyKey)
    );
  return (
    positiveId(object(body.paymentMethod).id) &&
    ["PAY", "TV_RENEW", "TV_CHANGE", "TV_SUBSCRIBE"].includes(String(body.operationType))
  );
}
function validPath(kind: OperationKind, path: string) {
  return kind === "fund"
    ? /^\/customer-api\/resellers\/enrollment-payments(?:\?countryCode=[A-Z]{2})?$/.test(path)
    : kind === "redeem"
      ? path === `${resellerPath}/redeem`
      : /^\/customer-api\/bill-payments\/bill-products\/[1-9][0-9]*\/pay$/.test(path);
}
export function parseOperation(value: unknown, kind: OperationKind): OperationRecord {
  const a = object(value);
  if (
    a.version !== 1 ||
    a.kind !== kind ||
    typeof a.path !== "string" ||
    !validPath(kind, a.path) ||
    (!positiveId(a.transactionId) && !validBody(kind, object(a.body))) ||
    (a.transactionId != null && !positiveId(a.transactionId)) ||
    typeof a.createdAt !== "string" ||
    !Number.isFinite(Date.parse(a.createdAt))
  )
    throw new Error(
      "Saved payment recovery is unavailable. Contact support before starting another operation.",
    );
  return a as OperationRecord;
}
export function operationResolved(record?: OperationRecord) {
  if (!record) return false;
  return (
    record.rejected === true ||
    (record.kind === "fund"
      ? fundingResolved(record.result)
      : terminalStatus(record.result?.status))
  );
}
/** Polling must not reopen a dismissed pending sale; a terminal result must. */
export function resellerSaleFeedback(state: OperationState) {
  const record = state.record;
  if (record) {
    const phase = operationResolved(record)
      ? !record.rejected && record.result?.status === "COMPLETED"
        ? "completed"
        : "failed"
      : !record.transactionId && !state.busy
        ? "uncertain"
        : "pending";
    return { phase, key: `${record.createdAt}:${phase}` };
  }
  if (state.submitting) return { phase: "submitting", key: "submitting" };
  if (state.ready && state.error) return { phase: "error", key: `error:${state.error}` };
}
/** Durable before-send recovery. An unacknowledged bill POST is never replayed: that customer endpoint has no idempotency contract. */
export class ResellerOperation {
  private state: OperationState = { ready: false, busy: false };
  private active = true;
  private listeners = new Set<() => void>();
  private key: string;
  constructor(
    private options: {
      accountKey: string;
      kind: OperationKind;
      storage: Storage;
      request: Request;
      lock: <T>(name: string, run: () => Promise<T>) => Promise<T>;
      uuid?: () => string;
    },
  ) {
    this.key = operationPrefix + options.accountKey + ":" + options.kind;
  }
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  dispose() {
    this.active = false;
    this.listeners.clear();
  }
  private update(change: Partial<OperationState>) {
    if (this.active) {
      this.state = { ...this.state, ...change };
      this.listeners.forEach((fn) => fn());
    }
  }
  private read() {
    const raw = this.options.storage.getItem(this.key);
    return raw ? parseOperation(JSON.parse(raw), this.options.kind) : undefined;
  }
  private save(record: OperationRecord) {
    this.options.storage.setItem(this.key, JSON.stringify(record));
    this.update({ record });
  }
  private readDismissedFeedback() {
    try {
      return this.options.storage.getItem(this.key + ":dismissed-feedback") || undefined;
    } catch {
      // Optional display preferences must not block payment recovery.
    }
  }
  dismissFeedback(key: string) {
    if (!this.active) return;
    this.update({ dismissedFeedbackKey: key });
    try {
      // Keep display preferences separate so an in-flight status read cannot overwrite them.
      this.options.storage.setItem(this.key + ":dismissed-feedback", key);
    } catch {
      // The popup still closes when browser storage is unavailable.
    }
  }
  private async exclusive(run: () => Promise<void>) {
    if (!this.active || this.state.busy) return;
    this.update({ busy: true, error: undefined });
    try {
      await this.options.lock(this.key, async () => {
        if (this.active) await run();
      });
    } catch (error) {
      this.update({
        error:
          error instanceof Error
            ? error.message
            : "The operation could not be confirmed. Check its status before trying again.",
      });
    } finally {
      this.update({ busy: false });
    }
  }
  async initialize() {
    await this.exclusive(async () => {
      try {
        this.update({
          record: this.read(),
          dismissedFeedbackKey: this.readDismissedFeedback(),
          ready: false,
          blocked: false,
        });
        if (this.state.record || this.options.kind === "fund") await this.reconcile();
        this.update({ ready: true, blocked: false });
      } catch (error) {
        this.update({ ready: true, blocked: true });
        throw error;
      }
    });
  }
  private accept(record: OperationRecord, value: unknown, fromStatus = false) {
    const result = object(value),
      id = result.transactionId ?? result.id;
    if (
      !positiveId(id) ||
      (record.transactionId && id !== record.transactionId) ||
      typeof (record.kind === "fund" ? result.paymentStatus : result.status) !== "string"
    )
      throw new Error(
        "The payment response could not be verified. Check its status before continuing.",
      );
    if (record.kind === "fund" && typeof result.enrollmentStatus !== "string")
      throw new Error("Enrollment status is unavailable. Check again.");
    if (
      record.kind === "redeem" &&
      !fromStatus &&
      (currency(result.redeemedCurrency) !== currency(record.body.currency) ||
        cents(result.redeemedPoints) !== cents(record.body.points))
    )
      throw new Error("The commission credit could not be verified.");
    this.save({ ...record, transactionId: id, result: { ...record.result, ...result } });
  }
  private async reconcile() {
    const record = this.read();
    this.update({ record });
    if (record?.rejected) return;
    if (record?.transactionId) {
      const path =
        record.kind === "fund"
          ? `${resellerPath}/enrollment-payments/${record.transactionId}`
          : `/customer-api/transactions/${record.transactionId}`;
      const result = await this.options.request<unknown>(path);
      if (!this.active) return;
      this.accept(record, result, true);
    } else if (this.options.kind === "fund") {
      const result = await this.options.request<unknown>(
        `${resellerPath}/enrollment-payments/current`,
      );
      if (!this.active || result == null) return;
      // A server-side current payment cannot replace an unacknowledged saved key.
      if (record) {
        this.update({
          error:
            "An enrollment payment exists. Retry the original request to identify its outcome.",
        });
        return;
      }
      const a = object(result);
      if (!positiveId(a.transactionId))
        throw new Error("Enrollment payment recovery is unavailable.");
      this.accept(
        {
          version: 1,
          kind: "fund",
          path: `${resellerPath}/enrollment-payments`,
          body: {},
          createdAt: new Date().toISOString(),
          transactionId: a.transactionId,
        },
        a,
      );
    }
  }
  async check() {
    await this.exclusive(async () => {
      await this.reconcile();
      this.update({ blocked: false, ready: true });
    });
  }
  async submit(path: string, body: Json, beforeSend?: () => Promise<void>, context?: Json) {
    if (!this.active || this.state.busy) return;
    this.update({ submitting: true });
    try {
      await this.exclusive(async () => {
        if (!this.state.ready || this.state.blocked)
          throw new Error("Load payment recovery before continuing.");
        const previous = this.read();
        if (previous) {
          this.update({ record: previous });
          throw new Error("Resolve the previous operation before starting another one.");
        }
        if (beforeSend) await beforeSend();
        if (!this.active) return;
        const key = `rs_${(this.options.uuid ?? (() => crypto.randomUUID()))()}`;
        const record = parseOperation(
          {
            version: 1,
            kind: this.options.kind,
            path,
            body: this.options.kind === "sale" ? body : { ...body, idempotencyKey: key },
            context,
            createdAt: new Date().toISOString(),
          },
          this.options.kind,
        );
        this.save(record);
        await this.send(record);
      });
    } finally {
      this.update({ submitting: false });
    }
  }
  private async send(record: OperationRecord) {
    try {
      const value = await this.options.request<unknown>(record.path, {
        method: "POST",
        body: JSON.stringify(record.body),
      });
      // Persist an acknowledgement for its original account even if it signed out during the request.
      this.accept(record, value);
    } catch (error) {
      const status = (error as { status?: number }).status;
      if ([400, 403, 404, 422].includes(status || 0)) this.save({ ...record, rejected: true });
      if (record.kind === "fund" && status === 409) {
        const current = object(
          await this.options.request(`${resellerPath}/enrollment-payments/current`),
        );
        // A conflict definitively rejects this submission; the server's pending ID is authoritative.
        if (positiveId(current.transactionId)) {
          this.accept({ ...record, transactionId: current.transactionId }, current);
          return;
        }
        // An empty current read cannot disprove the saved request. Keep its original key.
      }
      throw error;
    }
  }
  async retry() {
    await this.exclusive(async () => {
      const record = this.read();
      if (!record || record.rejected || this.state.blocked) return;
      if (record.transactionId) {
        await this.reconcile();
        return;
      }
      if (record.kind === "sale")
        throw new Error(
          "The sale outcome is uncertain. Contact support before making another purchase for this customer.",
        );
      await this.send(record);
    });
  }
  async finish(beforeClear: () => Promise<void>) {
    await this.exclusive(async () => {
      const record = this.read();
      if (!operationResolved(record))
        throw new Error("This operation is still pending. Check its status.");
      await beforeClear();
      if (!this.active) return;
      this.options.storage.removeItem(this.key);
      try {
        this.options.storage.removeItem(this.key + ":dismissed-feedback");
      } catch {
        // A stale display preference cannot match the next operation's feedback key.
      }
      this.update({
        record: undefined,
        dismissedFeedbackKey: undefined,
        error: undefined,
        blocked: false,
        ready: true,
      });
    });
  }
}
