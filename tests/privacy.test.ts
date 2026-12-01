import { expect, it } from "vitest";
import { sanitize } from "../src/server/privacy";
import { validateUrl } from "../src/server/jobs";
import {liveUrl} from '../src/server/live/budget';
import {engagementPlan} from '../src/server/live/engagement-plan';
it.each(['?bqrl=fixture_share','?igsh=fixture_share&utm_source=ig_web_copy_link','?bqrl=fixture_share&igsh=fixture_share#shared'])('accepts shared post parameters and sends only the canonical URL to acquisition: %s',suffix=>{
  const canonical='https://www.instagram.com/p/FIXTURE_ONLY/',raw='https://instagram.com/p/FIXTURE_ONLY'+suffix;
  expect(validateUrl(raw)).toBe(canonical);expect(liveUrl(raw)).toBe(canonical);
  const plan=engagementPlan(raw,true);expect(plan.url).toBe(canonical);
  expect(plan.steps.map(step=>'directUrls' in step.input?step.input.directUrls:step.input.posts)).toEqual([[canonical],[canonical],[canonical]]);
});
it("removes images and credentials recursively from raw payloads", () => {
  expect(
    sanitize({
      caption: "safe",
      imageUrls: ["secret-url"],
      nested: { displayUrl: "url", cookie: "secret", text: "hello" },
      visionObservation: "ice",
    }),
  ).toEqual({
    caption: "safe",
    nested: { text: "hello" },
    visionObservation: "ice",
  });
});
it("rejects foreign hosts, credentials and unsupported paths", () => {
  for (const u of [
    "https://evil.com/p/abc/",
    "https://instagram.com.evil.com/p/abc/",
    "http://instagram.com/p/abc/",
    "https://instagram.com/accounts/login/",
  ])
    expect(() => validateUrl(u)).toThrow();
  expect(validateUrl("https://instagram.com/reel/abc/?utm_source=x")).toBe(
    "https://www.instagram.com/reel/abc/",
  );
});
