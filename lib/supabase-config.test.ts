import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SUPABASE_UPSTREAM_URL,
  buildSupabaseProxyTargetUrl,
  getSupabaseBrowserConfig,
  getSupabaseEnvConfig,
  getSupabaseStorageKey,
  getSupabaseUpstreamUrl,
  isNonProductionOrStagingEnv,
} from "./supabase/config.ts";

test("getSupabaseEnvConfig handles missing, quoted, invalid, staging, and production env vars safely", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const prevUpstream = process.env.SUPABASE_UPSTREAM_URL;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const prevUseProxy = process.env.NEXT_PUBLIC_SUPABASE_USE_PROXY;
  const prevAppEnv = process.env.APP_ENV;
  const prevPublicAppEnv = process.env.NEXT_PUBLIC_APP_ENV;
  const prevNodeEnv = process.env.NODE_ENV;

  try {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_UPSTREAM_URL;
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_USE_PROXY;
    delete process.env.APP_ENV;
    delete process.env.NEXT_PUBLIC_APP_ENV;
    assert.equal(getSupabaseEnvConfig(), null);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-valid-url";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    assert.equal(getSupabaseEnvConfig(), null);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "ftp://example.supabase.co";
    assert.equal(getSupabaseEnvConfig(), null);

    process.env.NEXT_PUBLIC_SUPABASE_URL = ' "https://demo.supabase.co" ';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = " 'sb-anon-123' ";
    assert.deepEqual(getSupabaseEnvConfig(), {
      url: "https://demo.supabase.co",
      anonKey: "sb-anon-123",
      storageKey: "sb-demo-auth-token",
    });

    // Non-production / staging refuses silent fallback to DEFAULT_SUPABASE_UPSTREAM_URL
    process.env.NEXT_PUBLIC_APP_ENV = "staging";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "/supabase";
    process.env.NEXT_PUBLIC_SITE_URL = "https://staging.qrnova.online";
    assert.equal(isNonProductionOrStagingEnv(), true);
    assert.equal(getSupabaseUpstreamUrl(), null);
    assert.equal(getSupabaseEnvConfig(), null);
    assert.equal(getSupabaseBrowserConfig(), null);
    assert.throws(() =>
      buildSupabaseProxyTargetUrl("https://staging.qrnova.online/supabase/rest/v1/cards")
    );

    // Even if NODE_ENV=production during Cloudflare Worker build, staging flags still block prod fallback
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    assert.equal(isNonProductionOrStagingEnv(), true);
    assert.equal(getSupabaseUpstreamUrl(), null);
    assert.equal(getSupabaseEnvConfig(), null);

    // Explicit staging SUPABASE_UPSTREAM_URL resolves safely to the staging Supabase project
    process.env.SUPABASE_UPSTREAM_URL = "https://staging-demo.supabase.co";
    assert.equal(getSupabaseUpstreamUrl(), "https://staging-demo.supabase.co");
    assert.deepEqual(getSupabaseEnvConfig(), {
      url: "https://staging-demo.supabase.co",
      anonKey: "sb-anon-123",
      storageKey: "sb-staging-demo-auth-token",
    });
    assert.deepEqual(getSupabaseBrowserConfig(), {
      url: "https://staging.qrnova.online/supabase",
      anonKey: "sb-anon-123",
      storageKey: "sb-staging-demo-auth-token",
    });

    // Pure production (no staging markers) retains legacy compatibility if SUPABASE_UPSTREAM_URL omitted
    delete process.env.SUPABASE_UPSTREAM_URL;
    delete process.env.NEXT_PUBLIC_APP_ENV;
    process.env.NEXT_PUBLIC_SITE_URL = "https://qrnova.online";
    assert.equal(isNonProductionOrStagingEnv(), false);
    assert.equal(getSupabaseUpstreamUrl(), DEFAULT_SUPABASE_UPSTREAM_URL);
    assert.deepEqual(getSupabaseEnvConfig(), {
      url: DEFAULT_SUPABASE_UPSTREAM_URL,
      anonKey: "sb-anon-123",
      storageKey: getSupabaseStorageKey(DEFAULT_SUPABASE_UPSTREAM_URL),
    });
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;

    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;

    if (prevUpstream === undefined) delete process.env.SUPABASE_UPSTREAM_URL;
    else process.env.SUPABASE_UPSTREAM_URL = prevUpstream;

    if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;

    if (prevUseProxy === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_USE_PROXY;
    else process.env.NEXT_PUBLIC_SUPABASE_USE_PROXY = prevUseProxy;

    if (prevAppEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = prevAppEnv;

    if (prevPublicAppEnv === undefined) delete process.env.NEXT_PUBLIC_APP_ENV;
    else process.env.NEXT_PUBLIC_APP_ENV = prevPublicAppEnv;

    if (prevNodeEnv === undefined) {
      delete (process.env as Record<string, string | undefined>).NODE_ENV;
    } else {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
    }
  }
});

test("buildSupabaseProxyTargetUrl preserves subpath, collapses double /supabase, and preserves query string", () => {
  const target = buildSupabaseProxyTargetUrl(
    "https://stackvault.workers.dev/supabase/rest/v1/cards?select=*&slug=eq.ajaypoonia",
    "https://azofzwtwsnrhutjitjdt.supabase.co"
  );
  assert.equal(
    target.toString(),
    "https://azofzwtwsnrhutjitjdt.supabase.co/rest/v1/cards?select=*&slug=eq.ajaypoonia"
  );

  const doublePrefix = buildSupabaseProxyTargetUrl(
    "https://stackvault.workers.dev/supabase/supabase/auth/v1/token?grant_type=password",
    "https://azofzwtwsnrhutjitjdt.supabase.co"
  );
  assert.equal(
    doublePrefix.toString(),
    "https://azofzwtwsnrhutjitjdt.supabase.co/auth/v1/token?grant_type=password"
  );

  const rootTarget = buildSupabaseProxyTargetUrl(
    "https://stackvault.workers.dev/supabase?foo=bar",
    "https://azofzwtwsnrhutjitjdt.supabase.co"
  );
  assert.equal(
    rootTarget.toString(),
    "https://azofzwtwsnrhutjitjdt.supabase.co/?foo=bar"
  );
});
