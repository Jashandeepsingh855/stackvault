"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Lock,
  Mail,
  Loader2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { QRNovaLogo } from "./QRNovaLogo";
import { useEditorialReveal } from "@/lib/useEditorialReveal";

export function LoginForm({ isConfigured }: { isConfigured: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEditorialReveal(containerRef);

  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isConfigured) {
      setError(
        "Supabase environment variables are not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) throw signInError;
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className="min-h-screen bg-[#E4E6E5] text-[#151617] flex flex-col items-center justify-center px-4 py-12"
    >
      <div className="w-full max-w-md bg-[#F4F5F4] rounded-[34px] border border-white/80 shadow-[0_28px_80px_-28px_rgba(21,22,23,0.2)] p-4 sm:p-6 space-y-5">
        {/* Brand Header */}
        <div
          data-reveal-hero
          className="flex flex-col items-center text-center space-y-2.5 pt-2"
        >
          <div className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-white border border-[#E6E8E7] shadow-xs">
            <QRNovaLogo size="xs" />
          </div>
          <h1 className="font-heading text-3xl font-bold text-[#151617] tracking-[-0.03em] leading-tight">
            Dynamic QR hubs &amp; smart standees.
          </h1>
          <p className="text-sm text-[#6A6D6B] max-w-sm">
            Sign in to manage all-in-one business QR standees and Google review links.
          </p>
        </div>

        {/* Setup Warning if env vars missing */}
        {!isConfigured && (
          <div
            data-reveal-hero
            className="rounded-2xl border border-[#ECD0A6] bg-[#F5E0C0]/60 p-4 flex items-start gap-3 text-xs text-[#151617]"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Supabase Setup Required</p>
              <p className="mt-0.5 text-[#151617]/80">
                Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code>{" "}
                and{" "}
                <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>{" "}
                to <code className="font-mono">.env.local</code> and run{" "}
                <code className="font-mono">supabase-setup.sql</code>.
              </p>
            </div>
          </div>
        )}

        {/* Auth Card */}
        <div
          data-reveal-hero
          className="bg-white rounded-[26px] border border-[#E6E8E7] shadow-xs p-6 space-y-5"
        >
          <div className="space-y-1 border-b border-[#E6E8E7] pb-3.5">
            <h2 className="font-heading text-base font-bold text-[#151617]">
              Workspace Sign In
            </h2>
            <p className="text-xs text-[#6A6D6B]">
              Private studio console — access is restricted to authorized
              accounts.
            </p>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-[#151617]"
              >
                Account Email
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@agency.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-sm text-[#151617] placeholder:text-[#6A6D6B]/70 focus:bg-white focus:border-[#151617] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[#151617]"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6A6D6B]"
                  aria-hidden="true"
                />
                <input
                  id="password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-[#F4F5F4] border border-[#E6E8E7] text-sm text-[#151617] placeholder:text-[#6A6D6B]/70 focus:bg-white focus:border-[#151617] focus:outline-none transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="tr-btn-press w-full py-3 px-5 rounded-full bg-[#212224] hover:bg-[#151617] disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <p className="text-[11px] text-[#6A6D6B] text-center leading-relaxed">
            Sessions persist automatically across browser restarts via secure
            HTTP cookies.
          </p>
        </div>
      </div>
    </div>
  );
}
