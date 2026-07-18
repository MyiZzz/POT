import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("https://pot.example/", {
      headers: { accept: "text/html", host: "pot.example", "x-forwarded-proto": "https" },
    }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("renders the POT read-only showcase", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>POT — PoE2 Market Research Console<\/title>/i);
  assert.match(html, /Read-only showcase/);
  assert.match(html, /Research assistance, never a trading bot/);
  assert.match(html, /Live data intentionally disconnected/);
  assert.match(html, /property="og:image" content="https:\/\/pot\.example\/og\.png"/);
  assert.doesNotMatch(html, /codex-preview|\/api\/|Refresh Market/);
});
