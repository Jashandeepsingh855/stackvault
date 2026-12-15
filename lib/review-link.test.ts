import test from "node:test";
import assert from "node:assert/strict";
import {
  extractCandidateUrlFromInput,
  extractCidFromUrl,
  extractMapsPreviewPlaceUrl,
  extractPlaceIdFromHtml,
  extractPlaceIdFromUrl,
  extractRedirectUrlFromHtml,
  fetchGoogleUrlWithValidatedRedirects,
  isAllowedGoogleFetchHost,
  isShortGoogleMapsUrl,
  resolveReviewLinkFromData,
  shouldAutoResolveReviewLink,
  unwrapGoogleConsentOrContinueUrl,
} from "./review-link.ts";

test("extractPlaceIdFromUrl extracts ChIJ from query params and !1s segments", () => {
  assert.equal(
    extractPlaceIdFromUrl(
      "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4"
    ),
    "ChIJN1t_tDeuEmsRUsoyG83frY4"
  );
  assert.equal(
    extractPlaceIdFromUrl(
      "https://www.google.com/maps/search/?api=1&query=Cafe&query_place_id=ChIJrTLr-GyuEmsRBfy61i59si0"
    ),
    "ChIJrTLr-GyuEmsRBfy61i59si0"
  );
  assert.equal(
    extractPlaceIdFromUrl(
      "https://www.google.com/maps/place/Studio/@30.73,76.77,17z/data=!3m1!4b1!4m6!3m5!1sChIJAQAAQAAaEDkR1234567890A!8m2!3d30.73!4d76.77"
    ),
    "ChIJAQAAQAAaEDkR1234567890A"
  );
});

test("extractCidFromUrl converts hex pair second token using BigInt", () => {
  const cid = extractCidFromUrl(
    "https://www.google.com/maps/place/Demo/@30.7,76.7,17z/data=!4m6!3m5!1s0x390fed0000000001:0x9f1a2b3c4d5e6f70!8m2"
  );
  assert.equal(cid, BigInt("0x9f1a2b3c4d5e6f70").toString(10));
});

test("resolveReviewLinkFromData follows exact Place ID -> HTML -> CID -> passthrough order", () => {
  const fromUrl = resolveReviewLinkFromData(
    "https://www.google.com/maps/place/Test/data=!3m1!1sChIJN1t_tDeuEmsRUsoyG83frY4",
    '{"other":"ChIJZZZZZZZZZZZZZZZZZZZZZZZ"}'
  );
  assert.deepEqual(fromUrl, {
    ok: true,
    type: "writereview",
    placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4",
    reviewUrl:
      "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
  });

  const fromHtml = resolveReviewLinkFromData(
    "https://www.google.com/maps/place/Test/@30.7,76.7,17z",
    '<script>window.APP_DATA=["ChIJN1t_tDeuEmsRUsoyG83frY4"];</script>'
  );
  assert.deepEqual(fromHtml, {
    ok: true,
    type: "writereview",
    placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4",
    reviewUrl:
      "https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4",
  });

  const fromCid = resolveReviewLinkFromData(
    "https://www.google.com/maps/place/Test/data=!1s0x390f1234:0xdeadbeef",
    "<html><body>No ChIJ here</body></html>"
  );
  assert.deepEqual(fromCid, {
    ok: true,
    type: "cid",
    cid: BigInt("0xdeadbeef").toString(10),
    reviewUrl: `https://maps.google.com/?cid=${BigInt("0xdeadbeef").toString(10)}`,
  });

  const passthrough = resolveReviewLinkFromData("https://example.com/reviews");
  assert.deepEqual(passthrough, {
    ok: false,
    type: "passthrough",
    reviewUrl: "https://example.com/reviews",
    message:
      "Could not extract Place ID automatically; kept original Maps link.",
  });
});

test("extractPlaceIdFromHtml requires 20+ trailing chars", () => {
  assert.equal(extractPlaceIdFromHtml("ChIJshort"), null);
  assert.equal(
    extractPlaceIdFromHtml("foo ChIJ12345678901234567890 bar"),
    "ChIJ12345678901234567890"
  );
});

test("extractMapsPreviewPlaceUrl decodes &amp; and restricts to www.google.com/maps/preview/place", () => {
  const sampleHtml =
    '<link href="/maps/preview/place?authuser=0&amp;hl=en&amp;pb=%211m1" as="fetch">';
  assert.equal(
    extractMapsPreviewPlaceUrl(sampleHtml),
    "https://www.google.com/maps/preview/place?authuser=0&hl=en&pb=%211m1"
  );
  assert.equal(extractMapsPreviewPlaceUrl("<div>no preview</div>"), null);
});

test("Google Maps host checks & SSRF allowlist behave safely", () => {
  assert.equal(isShortGoogleMapsUrl("https://maps.app.goo.gl/abc123"), true);
  assert.equal(isShortGoogleMapsUrl("https://goo.gl/maps/abc123"), true);
  assert.equal(isShortGoogleMapsUrl("https://share.google/xyz789"), true);
  assert.equal(isAllowedGoogleFetchHost("maps.app.goo.gl"), true);
  assert.equal(isAllowedGoogleFetchHost("share.google"), true);
  assert.equal(isAllowedGoogleFetchHost("consent.google.com"), true);
  assert.equal(isAllowedGoogleFetchHost("www.google.co.in"), true);
  assert.equal(isAllowedGoogleFetchHost("127.0.0.1"), false);
  assert.equal(isAllowedGoogleFetchHost("localhost"), false);
  assert.equal(shouldAutoResolveReviewLink("maps.app.goo.gl/xyz"), true);
  assert.equal(shouldAutoResolveReviewLink("https://maps.google.com/?cid=123456"), true);
  assert.equal(
    shouldAutoResolveReviewLink("https://www.google.com/maps/place/Cafe"),
    true
  );
  assert.equal(shouldAutoResolveReviewLink("https://example.com/page"), false);
});

test("extractCandidateUrlFromInput, consent unwrapping, and HTML redirect fallback work cleanly", () => {
  assert.equal(
    extractCandidateUrlFromInput("Check out Noir Roastery!\nhttps://maps.app.goo.gl/AbCd123"),
    "https://maps.app.goo.gl/AbCd123"
  );
  assert.equal(
    extractPlaceIdFromUrl(
      "https://www.google.com/maps/search/?api=1&query=place_id:ChIJN1t_tDeuEmsRUsoyG83frY4"
    ),
    "ChIJN1t_tDeuEmsRUsoyG83frY4"
  );
  assert.equal(
    unwrapGoogleConsentOrContinueUrl(
      "https://consent.google.com/m?continue=https%3A%2F%2Fwww.google.com%2Fmaps%2Fplace%2FDemo%2Fdata%3D%211sChIJN1t_tDeuEmsRUsoyG83frY4"
    ),
    "https://www.google.com/maps/place/Demo/data=!1sChIJN1t_tDeuEmsRUsoyG83frY4"
  );
  assert.equal(
    extractRedirectUrlFromHtml(
      '<html><head><meta http-equiv="refresh" content="0;url=https://www.google.com/maps/place/Cafe/@30.7,76.7,17z?hl=en"></head></html>',
      "https://maps.app.goo.gl/xyz"
    ),
    "https://www.google.com/maps/place/Cafe/@30.7,76.7,17z?hl=en"
  );
  assert.equal(
    extractMapsPreviewPlaceUrl('["\\/maps\\/preview\\/place?pb=1\\u0026hl=en"]', "https://www.google.co.in"),
    "https://www.google.co.in/maps/preview/place?pb=1&hl=en"
  );
});

test("fetchGoogleUrlWithValidatedRedirects allows valid Google hops and blocks SSRF targets & non-HTTPS", async () => {
  // 1. Follows bounded Google-to-Google HTTPS redirects (<= 5 hops)
  const visited: string[] = [];
  const validFetch: typeof fetch = async (input) => {
    const url = String(input);
    visited.push(url);
    if (url.startsWith("https://maps.app.goo.gl/")) {
      return new Response(null, {
        status: 302,
        headers: {
          location: "https://www.google.com/maps/place/Test/data=!1sChIJN1t_tDeuEmsRUsoyG83frY4",
        },
      });
    }
    return new Response("<html>ok</html>", { status: 200 });
  };

  const okResult = await fetchGoogleUrlWithValidatedRedirects(
    "https://maps.app.goo.gl/abc",
    { fetchImpl: validFetch, maxHops: 5 }
  );
  assert.equal(okResult.response.status, 200);
  assert.equal(visited.length, 2);
  assert.equal(
    okResult.finalUrl,
    "https://www.google.com/maps/place/Test/data=!1sChIJN1t_tDeuEmsRUsoyG83frY4"
  );

  // 2. Blocks redirect to internal metadata / non-Google host BEFORE second fetch runs
  const blockedCalls: string[] = [];
  const ssrfRedirectFetch: typeof fetch = async (input) => {
    blockedCalls.push(String(input));
    return new Response(null, {
      status: 302,
      headers: { location: "http://169.254.169.254/latest/meta-data/" },
    });
  };

  await assert.rejects(
    () =>
      fetchGoogleUrlWithValidatedRedirects("https://maps.google.com/?cid=123", {
        fetchImpl: ssrfRedirectFetch,
      }),
    /Blocked non-HTTPS redirect hop|Blocked redirect hop to disallowed host/
  );
  assert.equal(blockedCalls.length, 1);

  // 3. Blocks HTTPS redirect to external non-Google domain
  const externalCalls: string[] = [];
  const externalRedirectFetch: typeof fetch = async (input) => {
    externalCalls.push(String(input));
    return new Response(null, {
      status: 302,
      headers: { location: "https://evil.example.com/steal" },
    });
  };
  await assert.rejects(
    () =>
      fetchGoogleUrlWithValidatedRedirects("https://www.google.com/maps/preview/place?pb=1", {
        fetchImpl: externalRedirectFetch,
      }),
    /Blocked redirect hop to disallowed host/
  );
  assert.equal(externalCalls.length, 1);

  // 4. Rejects chains exceeding maxHops (5)
  let hopCounter = 0;
  const loopFetch: typeof fetch = async () => {
    hopCounter += 1;
    return new Response(null, {
      status: 302,
      headers: { location: `https://www.google.com/maps?hop=${hopCounter}` },
    });
  };
  await assert.rejects(
    () =>
      fetchGoogleUrlWithValidatedRedirects("https://www.google.com/maps?hop=0", {
        fetchImpl: loopFetch,
        maxHops: 5,
      }),
    /Exceeded maximum Google redirect hops/
  );
});
