import test from "node:test";
import assert from "node:assert/strict";
import {
  checkFailoverWorkerHealth,
  getFailoverWorkerBaseUrl,
  readProfileThroughFailoverWorker,
  readQrThroughFailoverWorker,
} from "./qr-failover.ts";

test("getFailoverWorkerBaseUrl normalizes valid Worker URLs and rejects invalid ones", () => {
  assert.equal(
    getFailoverWorkerBaseUrl(' "https://smartqr-failover.demo.workers.dev/" '),
    "https://smartqr-failover.demo.workers.dev"
  );
  assert.equal(getFailoverWorkerBaseUrl("javascript:alert(1)"), null);
  assert.equal(getFailoverWorkerBaseUrl(""), null);
});

test("readQrThroughFailoverWorker returns supabase and d1-fallback sources cleanly", async () => {
  const sampleCard = {
    id: "uuid-1",
    code: "royal-cafe",
    slug: "royal-cafe",
    business_name: "Royal Cafe",
    destination_url: "https://g.page/r/royal-cafe/review",
    logo_url: null,
    qr_color: "#151617",
    qr_label: "Review Royal Cafe",
    scan_count: 10,
    is_active: true,
    start_date: null,
    end_date: null,
    deleted_at: null,
  };

  const d1Hit = await readQrThroughFailoverWorker(" Royal-Cafe ", {
    workerUrl: "https://smartqr-failover.workers.dev",
    fetchImpl: async (input) => {
      assert.equal(
        String(input),
        "https://smartqr-failover.workers.dev/api/qr/royal-cafe"
      );
      return new Response(
        JSON.stringify({ ok: true, source: "d1-fallback", data: sampleCard }),
        {
          status: 200,
          headers: { "X-Data-Source": "d1-fallback" },
        }
      );
    },
  });

  assert.equal(d1Hit.ok, true);
  if (d1Hit.ok) {
    assert.equal(d1Hit.source, "d1-fallback");
    assert.equal(d1Hit.card.destination_url, sampleCard.destination_url);
  }

  const outage = await readQrThroughFailoverWorker("royal-cafe", {
    workerUrl: "https://smartqr-failover.workers.dev",
    fetchImpl: async () => {
      throw new Error("Network unreachable");
    },
  });

  assert.equal(outage.ok, false);
  if (!outage.ok) {
    assert.equal(outage.status, 503);
    assert.equal(outage.source, "unavailable");
    assert.match(outage.error, /Network unreachable/);
  }
});

test("readProfileThroughFailoverWorker and health check degrade gracefully", async () => {
  const unconfigured = await readProfileThroughFailoverWorker("client-1");
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.status, 0);

  const profileHit = await readProfileThroughFailoverWorker("client-1", {
    workerUrl: "https://smartqr-failover.workers.dev",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          ok: true,
          source: "supabase",
          data: {
            id: "client-1",
            user_id: "u1",
            business_name: "Maple Cafe",
            owner_name: "Raj",
            phone: "+919876543210",
            email: "hi@maple.test",
            notes: null,
            status: "active",
          },
        }),
        { status: 200, headers: { "X-Data-Source": "supabase" } }
      ),
  });

  assert.equal(profileHit.ok, true);
  if (profileHit.ok) {
    assert.equal(profileHit.source, "supabase");
    assert.equal(profileHit.profile.business_name, "Maple Cafe");
  }

  const health = await checkFailoverWorkerHealth({
    workerUrl: "https://smartqr-failover.workers.dev",
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ ok: true, mode: "supabase-primary-d1-failover" }),
        { status: 200 }
      ),
  });
  assert.deepEqual(health, {
    ok: true,
    mode: "supabase-primary-d1-failover",
  });
});
