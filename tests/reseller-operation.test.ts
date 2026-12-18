import test from "node:test";
import assert from "node:assert/strict";
import {
  ResellerOperation,
  operationPrefix,
  operationResolved,
  resellerSaleFeedback,
  type OperationKind,
} from "../src/lib/reseller-operation";
import type { Json } from "../src/lib/reseller";
function fixture(
  kind: OperationKind,
  handler: (path: string, init?: RequestInit) => Promise<unknown>,
  accountKey = "account-a",
  saved = new Map<string, string>(),
) {
  const calls: { path: string; init?: RequestInit }[] = [];
  const storage = {
    getItem: (key: string) => saved.get(key) || null,
    setItem: (key: string, value: string) => {
      saved.set(key, value);
    },
    removeItem: (key: string) => {
      saved.delete(key);
    },
  };
  const client = new ResellerOperation({
    accountKey,
    kind,
    storage,
    lock: async (_name, run) => run(),
    uuid: () => "stable-fixture",
    request: async <T>(path: string, init?: RequestInit) => {
      calls.push({ path, init });
      return (await handler(path, init)) as T;
    },
  });
  return { client, calls, saved, storage };
}
const fundBody: Json = {
  requirementsVersion: 4,
  enrollmentGeneration: 2,
  amount: 100,
  paymentMethod: { id: 8, feeApplicationMode: "EXCLUSIVE" },
};
const fundPath = "/customer-api/resellers/enrollment-payments?countryCode=CD";
test("sale feedback appears before submission and advances to a confirmed receipt without another purchase", async () => {
  const f = fixture("sale", async (_path, init) =>
    init?.method === "POST"
      ? { transactionId: 18, status: "PROCESSING", internalReference: "SALE-18" }
      : { id: 18, status: "COMPLETED", receipt: { payload: { tokens: ["TEST-TOKEN"] } } },
  );
  await f.client.initialize();
  const phases: string[] = [];
  f.client.subscribe(() => {
    const feedback = resellerSaleFeedback(f.client.getSnapshot());
    if (feedback) phases.push(feedback.phase);
  });
  await f.client.submit(
    "/customer-api/bill-payments/bill-products/3/pay",
    { operationType: "PAY", paymentMethod: { id: 8 } },
    async () => {
      assert.equal(resellerSaleFeedback(f.client.getSnapshot())?.phase, "submitting");
      assert.equal(f.calls.length, 0);
    },
  );
  const pending = resellerSaleFeedback(f.client.getSnapshot())!;
  assert.equal(pending.phase, "pending");
  assert.equal(resellerSaleFeedback({ ...f.client.getSnapshot(), busy: true })?.key, pending.key);
  await f.client.check();
  const completed = resellerSaleFeedback(f.client.getSnapshot())!;
  assert.equal(completed.phase, "completed");
  assert.notEqual(completed.key, pending.key);
  assert.deepEqual(f.client.getSnapshot().record?.result?.receipt, {
    payload: { tokens: ["TEST-TOKEN"] },
  });
  assert.equal(f.client.getSnapshot().record?.result?.internalReference, "SALE-18");
  assert.equal(f.calls.filter((call) => call.init?.method === "POST").length, 1);
  assert.ok(phases.includes("submitting"));
  assert.ok(phases.includes("completed"));
});
test("sale feedback distinguishes uncertain outcomes and failures and resets only after acknowledgement", async () => {
  assert.equal(resellerSaleFeedback({ ready: false, busy: true }), undefined);
  assert.equal(resellerSaleFeedback({ ready: true, busy: true }), undefined);
  const f = fixture("sale", async () => {
    throw new Error("offline");
  });
  await f.client.initialize();
  await f.client.submit("/customer-api/bill-payments/bill-products/3/pay", {
    operationType: "PAY",
    paymentMethod: { id: 8 },
  });
  assert.equal(resellerSaleFeedback(f.client.getSnapshot())?.phase, "uncertain");
  const record = f.client.getSnapshot().record!;
  assert.equal(
    resellerSaleFeedback({
      ...f.client.getSnapshot(),
      record: { ...record, transactionId: 18, result: { status: "FAILED" } },
    })?.phase,
    "failed",
  );
  assert.equal(
    resellerSaleFeedback({ ...f.client.getSnapshot(), record: { ...record, rejected: true } })
      ?.phase,
    "failed",
  );
  await f.client.finish(async () => {});
  assert.equal(resellerSaleFeedback(f.client.getSnapshot())?.phase, "uncertain");
});
test("closing a completed sale stays dismissed after recovery without removing its receipt", async () => {
  const result = {
    id: 18,
    status: "COMPLETED",
    receipt: { status: "COMPLETED", payload: { tokens: ["TEST-TOKEN"] } },
  };
  const original = fixture("sale", async () => result);
  await original.client.initialize();
  await original.client.submit("/customer-api/bill-payments/bill-products/3/pay", {
    operationType: "PAY",
    paymentMethod: { id: 8 },
  });
  const key = resellerSaleFeedback(original.client.getSnapshot())!.key;
  original.client.dismissFeedback(key);
  original.client.dispose();

  const restored = fixture("sale", async () => result, "account-a", original.saved);
  const visible: boolean[] = [];
  restored.client.subscribe(() => {
    const state = restored.client.getSnapshot();
    const feedback = resellerSaleFeedback(state);
    if (feedback) visible.push(state.dismissedFeedbackKey !== feedback.key);
  });
  await restored.client.initialize();
  assert.ok(visible.length > 0);
  assert.ok(
    visible.every((open) => !open),
    "recovery must not briefly reopen the popup",
  );
  assert.equal(restored.client.getSnapshot().dismissedFeedbackKey, key);
  assert.deepEqual(restored.client.getSnapshot().record?.result?.receipt, result.receipt);
  assert.equal(restored.calls.filter((call) => call.init?.method === "POST").length, 0);
  await restored.client.finish(async () => {});
  assert.equal(restored.saved.size, 0);
});
test("a dismissed pending sale still announces completion after returning to the page", async () => {
  const original = fixture("sale", async () => ({ id: 18, status: "PROCESSING" }));
  await original.client.initialize();
  await original.client.submit("/customer-api/bill-payments/bill-products/3/pay", {
    operationType: "PAY",
    paymentMethod: { id: 8 },
  });
  const pending = resellerSaleFeedback(original.client.getSnapshot())!.key;
  original.client.dismissFeedback(pending);
  original.client.dispose();

  let resolve!: (value: unknown) => void;
  const restored = fixture(
    "sale",
    async () =>
      new Promise((done) => {
        resolve = done;
      }),
    "account-a",
    original.saved,
  );
  const recovering = restored.client.initialize();
  assert.equal(restored.client.getSnapshot().dismissedFeedbackKey, pending);
  assert.equal(resellerSaleFeedback(restored.client.getSnapshot())?.key, pending);
  restored.client.dismissFeedback(pending);
  resolve({ id: 18, status: "COMPLETED" });
  await recovering;
  const completed = resellerSaleFeedback(restored.client.getSnapshot())!;
  assert.equal(completed.phase, "completed");
  assert.notEqual(completed.key, restored.client.getSnapshot().dismissedFeedbackKey);

  const otherAccount = fixture("sale", async () => undefined, "account-b", original.saved);
  await otherAccount.client.initialize();
  assert.equal(otherAccount.client.getSnapshot().dismissedFeedbackKey, undefined);
});
test("two tabs share the operation lock and cannot authorize two requests", async () => {
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) || null,
    setItem: (key: string, value: string) => {
      saved.set(key, value);
    },
    removeItem: (key: string) => {
      saved.delete(key);
    },
  };
  let queue = Promise.resolve();
  const lock = async <T>(_name: string, run: () => Promise<T>) => {
    const previous = queue;
    let release!: () => void;
    queue = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await run();
    } finally {
      release();
    }
  };
  let posts = 0;
  const request = async <T>() => {
    posts++;
    return {
      transactionId: 55,
      status: "COMPLETED",
      redeemedPoints: 1,
      redeemedCurrency: "USD",
    } as T;
  };
  const a = new ResellerOperation({
    accountKey: "same-account",
    kind: "redeem",
    storage,
    request,
    lock,
  });
  const b = new ResellerOperation({
    accountKey: "same-account",
    kind: "redeem",
    storage,
    request,
    lock,
  });
  await Promise.all([a.initialize(), b.initialize()]);
  await Promise.all([
    a.submit("/customer-api/resellers/redeem", { points: 1, currency: "USD" }),
    b.submit("/customer-api/resellers/redeem", { points: 1, currency: "USD" }),
  ]);
  assert.equal(posts, 1);
  assert.ok(b.getSnapshot().record);
  assert.match(b.getSnapshot().error!, /previous operation/);
});
test("lost funding responses and a 204 current read preserve the exact original payload and key", async () => {
  let lost = true;
  const f = fixture("fund", async (_path, init) => {
    if (!init?.method) return undefined;
    if (lost) throw new Error("offline");
    return { transactionId: 30, paymentStatus: "PROCESSING", enrollmentStatus: "PENDING" };
  });
  await f.client.initialize();
  await f.client.submit(fundPath, fundBody);
  const original = f.calls.find((c) => c.init?.method === "POST")!.init!.body;
  assert.ok(f.saved.size);
  assert.equal(f.client.getSnapshot().record?.body.idempotencyKey, "rs_stable-fixture");
  await f.client.check();
  assert.ok(f.client.getSnapshot().record);
  lost = false;
  await f.client.retry();
  assert.equal(f.calls.filter((c) => c.init?.method === "POST")[1].init?.body, original);
  assert.equal(f.client.getSnapshot().record?.transactionId, 30);
  assert.equal(operationResolved(f.client.getSnapshot().record), false);
});
test("known enrollment payments use status reads and remain blocked while activation is pending", async () => {
  const f = fixture("fund", async (path) =>
    path.endsWith("/current") || path.endsWith("/30")
      ? { transactionId: 30, paymentStatus: "COMPLETED", enrollmentStatus: "PENDING" }
      : undefined,
  );
  await f.client.initialize();
  await f.client.retry();
  assert.equal(
    f.calls.some((c) => c.init?.method === "POST"),
    false,
  );
  assert.equal(operationResolved(f.client.getSnapshot().record), false);
  await f.client.finish(async () => {});
  assert.ok(f.client.getSnapshot().record);
});
test("unacknowledged customer bill purchases are never replayed, including after reload", async () => {
  const f = fixture("sale", async () => {
    throw new Error("lost response");
  });
  await f.client.initialize();
  await f.client.submit("/customer-api/bill-payments/bill-products/3/pay", {
    operationType: "PAY",
    paymentMethod: { id: 8 },
    accountNumber: "001234567890",
    amount: 10,
  });
  await f.client.retry();
  assert.equal(f.calls.length, 1);
  const next = fixture(
    "sale",
    async () => {
      throw new Error("must not send");
    },
    "account-a",
    f.saved,
  );
  await next.client.initialize();
  await next.client.retry();
  assert.equal(next.calls.length, 0);
  assert.match(next.client.getSnapshot().error!, /uncertain/);
});
test("redemption replays retain the original amount, currency and key and verify the wallet credit", async () => {
  let lost = true;
  const f = fixture("redeem", async () => {
    if (lost) throw new Error("offline");
    return {
      transactionId: 55,
      status: "COMPLETED",
      redeemedPoints: 5,
      redeemedCurrency: "USD",
      availablePoints: 2,
    };
  });
  await f.client.initialize();
  await f.client.submit("/customer-api/resellers/redeem", { points: 5, currency: "USD" });
  const original = f.calls[0].init?.body;
  lost = false;
  await f.client.retry();
  assert.equal(f.calls[1].init?.body, original);
  assert.equal(operationResolved(f.client.getSnapshot().record), true);
  let refreshed = false;
  await f.client.finish(async () => {
    refreshed = true;
  });
  assert.equal(refreshed, true);
  assert.equal(f.saved.size, 0);
});
test("storage failures, malformed recovery and failed current-payment reads block new authorizations", async () => {
  const f = fixture("fund", async () => {
    throw new Error("unavailable");
  });
  await f.client.initialize();
  await f.client.submit(fundPath, fundBody);
  assert.equal(
    f.calls.some((c) => c.init?.method === "POST"),
    false,
  );
  const broken = fixture("sale", async () => undefined);
  broken.saved.set(operationPrefix + "account-a:sale", "broken");
  await broken.client.initialize();
  assert.equal(broken.client.getSnapshot().blocked, true);
  const noStorage = new ResellerOperation({
    kind: "redeem",
    accountKey: "a",
    storage: {
      getItem: () => null,
      setItem: () => {
        throw new Error("storage");
      },
      removeItem: () => {},
    },
    request: async () => {
      throw new Error("Must not POST");
    },
    lock: async (_name, run) => run(),
  });
  await noStorage.initialize();
  await noStorage.submit("/customer-api/resellers/redeem", { points: 1, currency: "USD" });
  assert.equal(noStorage.getSnapshot().record, undefined);
});
test("account scopes isolate pending operations and disposed clients cannot start a payment", async () => {
  const a = fixture("redeem", async () => {
    throw new Error("offline");
  });
  await a.client.initialize();
  await a.client.submit("/customer-api/resellers/redeem", { points: 1, currency: "USD" });
  const b = fixture("redeem", async () => undefined, "account-b", a.saved);
  await b.client.initialize();
  assert.equal(b.client.getSnapshot().record, undefined);
  b.client.dispose();
  await b.client.submit("/customer-api/resellers/redeem", { points: 1, currency: "USD" });
  assert.equal(b.calls.length, 0);
});
test("only a confirmed terminal operation clears, and a failed refresh preserves recovery", async () => {
  const f = fixture("sale", async (_path, init) =>
    init?.method === "POST"
      ? { transactionId: 12, status: "PROCESSING" }
      : { id: 12, status: "COMPLETED", receipt: { payload: { tokens: ["TEST-NOT-PAYABLE"] } } },
  );
  await f.client.initialize();
  await f.client.submit("/customer-api/bill-payments/bill-products/3/pay", {
    operationType: "PAY",
    paymentMethod: { id: 8 },
  });
  await f.client.check();
  assert.equal(operationResolved(f.client.getSnapshot().record), true);
  await f.client.finish(async () => {
    throw new Error("refresh failed");
  });
  assert.equal(f.saved.size, 1);
  await f.client.finish(async () => {});
  assert.equal(f.saved.size, 0);
});
