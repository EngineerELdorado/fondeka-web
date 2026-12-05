import test from "node:test";
import assert from "node:assert/strict";
import {
  BrowserApprovalFlow,
  browserApprovalContext,
  type BrowserApprovalContext,
} from "../src/lib/browser-approval";
import { DeviceError } from "../src/lib/device-session";

const pending = (overrides = {}) => ({
  newDeviceId: "browser",
  status: "PENDING",
  expiresAt: "2026-12-05T12:10:00Z",
  approverDevices: [
    { deviceId: "phone", deviceName: "My iPhone", platform: "IOS" },
    { deviceId: "android", deviceName: "Pixel", platform: "ANDROID" },
  ],
  ...overrides,
});

test("only this request's trusted mobile approvers are displayed, excluding WEB, self and malformed duplicates", () => {
  const context = browserApprovalContext(
    pending({
      approverDevices: [
        ...pending().approverDevices,
        { deviceId: "browser", platform: "IOS" },
        { deviceId: "other-browser", deviceName: "Chrome", platform: "WEB" },
        { deviceId: "phone", deviceName: "Duplicate", platform: "IOS" },
        { deviceName: "Missing identifier", platform: "ANDROID" },
        { deviceId: "unknown", platform: "UNKNOWN" },
        null,
      ],
    }),
    "browser",
  );
  assert.deepEqual(context.approverDevices, pending().approverDevices);
  assert.equal(context.expiresAt, Date.parse(pending().expiresAt));
  for (const value of [
    null,
    {},
    pending({ newDeviceId: "another-device" }),
    pending({ status: "NONE" }),
  ])
    assert.deepEqual(browserApprovalContext(value, "browser"), { approverDevices: [] });
});

function fixture() {
  let now = Date.parse("2026-12-05T12:00:00Z");
  let approved = false;
  let error: unknown;
  let context: BrowserApprovalContext = browserApprovalContext(pending(), "browser");
  const calls: string[] = [];
  const timers = new Map<number, { run: () => void; delay: number }>();
  let timerId = 0;
  const client = {
    register: async () => {
      calls.push("register");
      return { verified: false, message: "", pollAfterSeconds: 4 };
    },
    approved: async () => {
      calls.push("status-and-proof");
      if (error) throw error;
      return approved;
    },
    pending: async () => {
      calls.push("pending");
      return context;
    },
  };
  const flow = new BrowserApprovalFlow(client, {
    now: () => now,
    schedule: (run, delay) => {
      const id = ++timerId;
      timers.set(id, { run, delay });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    cancel: (id) => {
      timers.delete(id as unknown as number);
    },
  });
  const settle = async () => {
    await flow.check();
  };
  const tick = async () => {
    assert.equal(timers.size, 1);
    const [id, timer] = [...timers][0];
    timers.delete(id);
    now += timer.delay;
    timer.run();
    await settle();
  };
  return {
    flow,
    client,
    calls,
    timers,
    tick,
    settle,
    approve: () => {
      approved = true;
    },
    fail: (value: unknown) => {
      error = value;
    },
    context: (value: BrowserApprovalContext) => {
      context = value;
    },
    expire: () => {
      now = Date.parse(pending().expiresAt) + 1;
    },
  };
}

test("automatic checks finish only after server approval, with one registration and no trust decision", async () => {
  const f = fixture();
  f.flow.start();
  await f.settle();
  assert.equal(f.flow.snapshot().phase, "waiting");
  assert.equal([...f.timers.values()][0].delay, 4000);
  await f.tick();
  assert.equal(f.flow.snapshot().phase, "waiting");
  f.approve();
  await f.tick();
  assert.equal(f.flow.snapshot().phase, "approved");
  assert.equal(f.calls.filter((call) => call === "register").length, 1);
  assert.equal(f.calls.at(-1), "status-and-proof");
  assert.equal(f.timers.size, 0);
});

test("hidden tabs pause polling; returning checks once, and unmounting cancels future checks", async () => {
  const f = fixture();
  f.flow.start();
  await f.settle();
  f.flow.setVisible(false);
  assert.equal(f.timers.size, 0);
  f.flow.setVisible(true);
  await f.settle();
  assert.equal(f.calls.filter((call) => call === "status-and-proof").length, 1);
  assert.equal(f.timers.size, 1);
  f.flow.stop();
  assert.equal(f.timers.size, 0);
});

test("duplicate mounting and manual checks share in-flight registration and status reads", async () => {
  const f = fixture();
  let finish!: (value: boolean) => void;
  f.client.approved = () => {
    f.calls.push("status-and-proof");
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  f.flow.start();
  f.flow.stop();
  f.flow.start();
  await f.settle();
  assert.equal(f.calls.filter((call) => call === "register").length, 1);
  const checks = [f.flow.check(), f.flow.check()];
  await Promise.resolve();
  assert.equal(f.calls.filter((call) => call === "status-and-proof").length, 1);
  f.flow.stop();
  finish(false);
  await Promise.all(checks);
  assert.equal(f.timers.size, 0);
});

test("temporary outages retain approvers, back off, and recover without sending another request", async () => {
  const f = fixture();
  f.flow.start();
  await f.settle();
  f.fail(new Error("Offline"));
  await f.tick();
  assert.equal(f.flow.snapshot().networkIssue, true);
  assert.equal(f.flow.snapshot().approverDevices.length, 2);
  assert.equal([...f.timers.values()][0].delay, 8000);
  await f.tick();
  assert.equal([...f.timers.values()][0].delay, 16000);
  f.fail(undefined);
  await f.tick();
  assert.equal(f.flow.snapshot().networkIssue, false);
  assert.equal([...f.timers.values()][0].delay, 4000);
  assert.equal(f.calls.filter((call) => call === "register").length, 1);
  f.flow.stop();
});

test("expired requests stop polling and need an explicit resend; approval wins over an expired deadline", async () => {
  const f = fixture();
  f.flow.start();
  await f.settle();
  f.expire();
  // The backend can prune an expired account-wide request and return NONE.
  f.context({ approverDevices: [] });
  await f.flow.check();
  assert.equal(f.flow.snapshot().phase, "expired");
  assert.equal(f.timers.size, 0);
  assert.equal(f.calls.filter((call) => call === "register").length, 1);
  await f.flow.resend();
  assert.equal(f.calls.filter((call) => call === "register").length, 2);
  f.approve();
  await f.flow.check();
  assert.equal(f.flow.snapshot().phase, "approved");
});

test("rejected access and failed proof stop automatic retries and never grant access", async () => {
  for (const code of ["BROWSER_APPROVAL_REJECTED", "BROWSER_VERIFICATION_FAILED"]) {
    const f = fixture();
    f.flow.start();
    await f.settle();
    f.fail(new DeviceError("Failed", 403, code));
    await f.tick();
    assert.equal(
      f.flow.snapshot().phase,
      code === "BROWSER_APPROVAL_REJECTED" ? "rejected" : "error",
    );
    assert.equal(f.timers.size, 0);
    assert.equal(f.calls.filter((call) => call === "register").length, 1);
    if (code === "BROWSER_VERIFICATION_FAILED") {
      f.fail(undefined);
      f.approve();
      await f.flow.check();
      assert.equal(f.flow.snapshot().phase, "approved");
    }
  }
});

test("unavailable device details do not prevent checking server approval", async () => {
  const f = fixture();
  f.client.pending = async () => {
    throw new Error("Unavailable");
  };
  f.flow.start();
  await f.settle();
  assert.equal(f.flow.snapshot().phase, "waiting");
  assert.equal(f.flow.snapshot().networkIssue, true);
  f.approve();
  await f.tick();
  assert.equal(f.flow.snapshot().phase, "approved");
});
