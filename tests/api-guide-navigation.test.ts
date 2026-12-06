import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Webhook } from "lucide-react";
import { ApiGuideNavigation } from "../src/components/api-guide-navigation";
import {
  apiGuideMenuItems,
  apiGuideMenuTracks,
  apiGuideTracks,
  guideMenuGroupForTrack,
  guideLesson,
  guideTrack,
  type GuideMenuGroup,
  type GuideTrack,
} from "../src/lib/api-guide-content";

const icons = Object.fromEntries(apiGuideTracks.map((track) => [track.icon, Webhook])) as Record<
  GuideTrack["icon"],
  typeof Webhook
>;
const titles = ["Mobile money payments", "Crypto payments", "Bill payments"];
function render(group?: GuideMenuGroup["id"], ready = true) {
  return renderToStaticMarkup(
    createElement(ApiGuideNavigation, {
      current: "webhooks",
      currentLesson: "envelope",
      currentGroup: group,
      completed: [],
      onSelect() {},
      onOpenCatalog() {},
      icons,
      billPaymentsApiReady: ready,
      billPaymentsApiAvailability: { ELECTRICITY: ready, TELEVISION: false },
    }),
  );
}
function section(html: string, index: number) {
  const start = html.indexOf(`<strong>${titles[index]}</strong>`);
  const end = titles[index + 1]
    ? html.indexOf(`<strong>${titles[index + 1]}</strong>`)
    : html.length;
  assert.ok(start >= 0);
  return html.slice(start, end);
}

test("each payment menu offers Webhooks before its Reference section with no standalone duplicate", () => {
  const html = render("crypto");
  assert.equal((html.match(/>Webhooks</g) || []).length, 3);
  for (let index = 0; index < titles.length; index++) {
    const menu = section(html, index);
    assert.ok(menu.indexOf(">Webhooks<") >= 0);
    assert.ok(menu.indexOf(">Webhooks<") < menu.indexOf(">Reference<"));
  }
  assert.ok(!apiGuideMenuItems.some((item) => item.kind === "guide" && item.id === "webhooks"));
  assert.equal(apiGuideMenuTracks.filter((track) => track.id === "webhooks").length, 1);
});

test("webhook links keep exactly one parent and selected link active, including direct links", () => {
  const groups = ["mobile-money", "crypto", "bills"] as const;
  for (const [index, group] of groups.entries()) {
    assert.equal(guideMenuGroupForTrack("webhooks", group), group);
    const html = render(group);
    assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
    assert.equal((html.match(/data-active="true"/g) || []).length, 1);
    assert.match(section(html, index), /aria-current="page"/);
  }
  assert.equal(guideMenuGroupForTrack("webhooks"), "mobile-money");
  assert.equal(guideMenuGroupForTrack("webhooks", "unknown"), "mobile-money");
  assert.equal(guideMenuGroupForTrack("crypto-collection", "bills"), "crypto");
  assert.equal(guideMenuGroupForTrack("overview", "crypto"), undefined);
});

test("unavailable bill guides keep their webhook link disabled without closing other channels", () => {
  const html = render("mobile-money", false);
  const billWebhook = section(html, 2)
    .match(/<button[^>]*>[\s\S]*?>Webhooks<[\s\S]*?<\/button>/g)
    ?.at(-1);
  assert.ok(billWebhook);
  // Locate the webhook button independently from the preceding disabled bill actions.
  const buttons = [...section(html, 2).matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)];
  assert.match(buttons.find((button) => button[0].includes(">Webhooks<"))![0], /disabled=""/);
  for (const index of [0, 1]) {
    const buttons = [...section(html, index).matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)];
    assert.doesNotMatch(
      buttons.find((button) => button[0].includes(">Webhooks<"))![0],
      /disabled=/,
    );
  }
});

test("bill status lookup is separate from the webhook guide while preserving existing status links", () => {
  const status = guideLesson(guideTrack("bill-payments"), "confirmation");
  assert.deepEqual(status.title, ["Check payment status", "Consulter le statut du paiement"]);
  assert.equal(status.example?.method, "GET");
  assert.match(status.example!.path, /\/bill-payments\/\{reference\}$/);
  assert.ok(!status.confirmation);
  assert.doesNotMatch(
    [...status.summary, ...(status.tips || []).flat()].join(" "),
    /webhook|HMAC/i,
  );
});
