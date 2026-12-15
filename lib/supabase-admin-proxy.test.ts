import test from "node:test";
import assert from "node:assert/strict";
import {
  isAdminIdentityFromClaims,
  verifyPlatformAdminSession,
} from "./supabase/admin.ts";
import { validateSupabaseProxyPath } from "./supabase/proxy-path.ts";

test("validateSupabaseProxyPath blocks signup, admin, traversal, and non-allowlisted paths", () => {
  assert.equal(validateSupabaseProxyPath("/supabase/auth/v1/signup").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/auth/v1/signup/otp").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/auth/v1/signup?foo=bar").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/auth/v1/admin/users").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/functions/v1/secret").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/realtime/v1/websocket").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase/rest/v1/../auth/v1/admin").allowed, false);
  assert.equal(validateSupabaseProxyPath("/supabase").allowed, false);

  const authToken = validateSupabaseProxyPath("/supabase/auth/v1/token");
  assert.equal(authToken.allowed, true);
  assert.equal(authToken.normalizedSubPath, "/auth/v1/token");

  const restCards = validateSupabaseProxyPath("/supabase/rest/v1/cards");
  assert.equal(restCards.allowed, true);
  assert.equal(restCards.normalizedSubPath, "/rest/v1/cards");

  const storageLogos = validateSupabaseProxyPath("/supabase/storage/v1/object/business-logos/demo.png");
  assert.equal(storageLogos.allowed, true);
  assert.equal(storageLogos.normalizedSubPath, "/storage/v1/object/business-logos/demo.png");
});

test("isAdminIdentityFromClaims and verifyPlatformAdminSession enforce strict admin allowlist and fail closed", async () => {
  assert.equal(isAdminIdentityFromClaims(null), false);
  assert.equal(
    isAdminIdentityFromClaims(
      { sub: "user-1", email: "user@example.com", app_metadata: {} },
      { adminUserIds: "9104bee3-fd72-4ddc-8026-35869fc49d19", adminEmails: "owner@qrnova.online" }
    ),
    false
  );
  assert.equal(
    isAdminIdentityFromClaims(
      { sub: "9104BEE3-FD72-4DDC-8026-35869FC49D19", email: "other@example.com" },
      { adminUserIds: "9104bee3-fd72-4ddc-8026-35869fc49d19" }
    ),
    true
  );
  assert.equal(
    isAdminIdentityFromClaims(
      { sub: "user-2", email: "Owner@QRNova.online" },
      { adminEmails: "owner@qrnova.online" }
    ),
    true
  );
  assert.equal(
    isAdminIdentityFromClaims({ sub: "user-3", app_metadata: { role: "admin" } }),
    true
  );

  // Fails closed if RPC returns false or errors
  const deniedRpc = {
    rpc: async () => ({ data: false, error: null }),
  };
  assert.equal(
    await verifyPlatformAdminSession(deniedRpc, { sub: "non-admin", email: "x@y.com" }),
    false
  );

  const throwingRpc = {
    rpc: async () => {
      throw new Error("RPC unavailable");
    },
  };
  assert.equal(
    await verifyPlatformAdminSession(throwingRpc, { sub: "non-admin" }),
    false
  );

  const allowedRpc = {
    rpc: async () => ({ data: true, error: null }),
  };
  assert.equal(
    await verifyPlatformAdminSession(allowedRpc, { sub: "9104bee3-fd72-4ddc-8026-35869fc49d19" }),
    true
  );
});
