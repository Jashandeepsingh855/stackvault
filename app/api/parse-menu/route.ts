import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  createClient,
  getAuthenticatedServerContext,
  isSupabaseServerConfigured,
} from "@/lib/supabase/server";
import {
  buildTailoredCustomTheme,
  detectMenuVibeAndTheme,
  extractMenuJsonObject,
  normalizeMenuSections,
  type MenuSection,
} from "@/lib/menus";

export const dynamic = "force-dynamic";

type AiProviderId = "openrouter" | "gemini";

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB
const SUPPORTED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "application/pdf",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

const OPENROUTER_FREE_MODELS = [
  "openrouter/free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "qwen/qwen3.8-27b:free",
] as const;

const GEMINI_FREE_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
] as const;

const MENU_EXTRACTION_PROMPT = `You are a culinary menu extraction engine.
Read the uploaded menu image or PDF carefully and return ONLY valid JSON (no markdown fences) matching this exact shape:
{
  "restaurantName": "string",
  "tagline": "string",
  "themeSuggestion": {
    "cuisineStyle": "string (e.g. Artisanal Coffee & Roastery, Charcoal Tandoor Grill, Coastal Seafood Kitchen)",
    "primaryAccent": "#hex (light high-contrast highlight matching brand/cuisine vibe)",
    "surfaceBg": "#hex (rich deep obsidian/charcoal surface background)"
  },
  "sections": [
    {
      "title": "Section Name (e.g. Starters, Espresso Bar, Mains, Desserts)",
      "items": [
        {
          "name": "Clean inferred dish name",
          "price": "Price text (e.g. 240 or 240 / 380 or $12)",
          "description": "Concise appetite-focused description inferred from menu text",
          "dietType": "veg | non_veg | egg",
          "isAvailable": true
        }
      ]
    }
  ]
}

Rules:
1. Extract EVERY dish visible in the menu cleanly into logical sections.
2. If an item title on the menu is abbreviated or noisy, infer a clean, readable dish name from the title + description.
3. Determine dietType accurately from symbols (green/red/brown dot), section names, or ingredients ("veg", "non_veg", or "egg").
4. Preserve numeric prices cleanly (keep multi-size pricing like "180 / 280" if printed). Leave empty "" only if market price / unpriced.
5. Never invent fake dishes that are not in the uploaded menu.`;

class ParseMenuApiError extends Error {
  status: number;
  provider: AiProviderId;
  modelTried?: string;
  details?: string;

  constructor(
    message: string,
    status: number,
    provider: AiProviderId,
    modelTried?: string,
    details?: string
  ) {
    super(message);
    this.status = status;
    this.provider = provider;
    this.modelTried = modelTried;
    this.details = details;
  }
}

function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^['"]|['"]$/g, "").trim();
}

/**
 * Safely read server secrets across Cloudflare Workers (`getCloudflareContext`),
 * global OpenNext context symbol, and Node `process.env`.
 */
async function readWorkerEnvVar(name: string): Promise<string> {
  const fromProcess = cleanEnvValue(process.env?.[name]);
  if (fromProcess) return fromProcess;

  try {
    const symbol = Symbol.for("__cloudflare-context__");
    const globalObj = globalThis as unknown as Record<
      symbol,
      { env?: Record<string, unknown> } | undefined
    >;
    const fromSymbol = cleanEnvValue(globalObj[symbol]?.env?.[name]);
    if (fromSymbol) return fromSymbol;
  } catch {
    // Ignore global symbol lookup issues
  }

  try {
    const ctx = await getCloudflareContext({ async: true });
    const cfEnv = ctx?.env as unknown as Record<string, unknown> | undefined;
    const fromCf = cleanEnvValue(cfEnv?.[name]);
    if (fromCf) return fromCf;
  } catch {
    // Expected in local Next.js dev or tests without initOpenNextCloudflareForDev
  }

  return "";
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function resolveUploadedMime(file: File): string | null {
  const rawType = (file.type || "").toLowerCase().trim();
  const mappedType = rawType === "image/jpg" ? "image/jpeg" : rawType;
  if (SUPPORTED_MIME_TYPES.has(mappedType)) {
    return mappedType;
  }
  const lowerName = (file.name || "").toLowerCase().trim();
  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (lowerName.endsWith(ext)) {
      return mime;
    }
  }
  return null;
}

function extractMessageText(content: unknown): string {
  if (typeof content === "string") {
    return content.trim();
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const record = part as Record<string, unknown>;
          if (typeof record.text === "string") return record.text;
        }
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
}

function isRetryableModelFailure(status: number, message: string): boolean {
  if (status === 404 || status === 429 || status === 502 || status === 503) {
    return true;
  }
  return /no provider|no endpoints|not a valid model|model.*not found|does not support|temporarily unavailable|overloaded|rate.?limit/i.test(
    message
  );
}

async function parseWithGemini(params: {
  apiKey: string;
  base64: string;
  mimeType: string;
}): Promise<{ data: Record<string, unknown>; modelUsed: string }> {
  const attempts: string[] = [];
  let lastModel: string = GEMINI_FREE_MODELS[0];
  let lastError = "Gemini extraction failed.";
  let sawRateLimit = false;

  for (const model of GEMINI_FREE_MODELS) {
    lastModel = model;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      params.apiKey
    )}`;

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        signal: AbortSignal.timeout(40_000),
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": params.apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: MENU_EXTRACTION_PROMPT },
                {
                  inlineData: {
                    mimeType: params.mimeType,
                    data: params.base64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      lastError = msg;
      attempts.push(`${model}: ${msg}`);
      continue;
    }

    const payload = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      const msg = payload?.error?.message || `Gemini HTTP ${res.status}`;
      lastError = msg;
      attempts.push(`${model}: ${msg}`);

      if (res.status === 401 || res.status === 403) {
        throw new ParseMenuApiError(msg, 401, "gemini", model);
      }

      if (res.status === 429) {
        sawRateLimit = true;
      }

      if (isRetryableModelFailure(res.status, msg)) {
        continue;
      }

      throw new ParseMenuApiError(msg, 502, "gemini", model, attempts.join(" | "));
    }

    const text =
      payload?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("\n")
        .trim() ?? "";

    const extracted = extractMenuJsonObject(text);
    if (!extracted.ok) {
      lastError = extracted.error;
      attempts.push(`${model}: ${extracted.error}`);
      continue;
    }

    return { data: extracted.data, modelUsed: model };
  }

  throw new ParseMenuApiError(
    lastError,
    sawRateLimit ? 429 : 502,
    "gemini",
    lastModel,
    attempts.join(" | ")
  );
}

async function parseWithOpenRouter(params: {
  apiKey: string;
  base64: string;
  mimeType: string;
  fileName: string;
  referer: string;
}): Promise<{ data: Record<string, unknown>; modelUsed: string }> {
  const dataUri = `data:${params.mimeType};base64,${params.base64}`;
  const isPdf = params.mimeType === "application/pdf";
  const attempts: string[] = [];
  let lastModel: string = OPENROUTER_FREE_MODELS[0];
  let lastError = "OpenRouter extraction failed.";
  let sawRateLimit = false;

  for (const model of OPENROUTER_FREE_MODELS) {
    lastModel = model;
    const contentParts: Record<string, unknown>[] = isPdf
      ? [
          { type: "text", text: MENU_EXTRACTION_PROMPT },
          {
            type: "file",
            file: {
              filename: params.fileName || "menu.pdf",
              file_data: dataUri,
            },
          },
        ]
      : [
          { type: "text", text: MENU_EXTRACTION_PROMPT },
          {
            type: "image_url",
            image_url: { url: dataUri },
          },
        ];

    const requestBody: Record<string, unknown> = {
      model,
      temperature: 0.1,
      messages: [{ role: "user", content: contentParts }],
      ...(isPdf
        ? {
            plugins: [
              {
                id: "file-parser",
                pdf: { engine: "cloudflare-ai" },
              },
            ],
          }
        : {}),
    };

    let res: Response;
    try {
      res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(40_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
          "HTTP-Referer": params.referer,
          "X-Title": "QRNova Menu Importer",
        },
        body: JSON.stringify(requestBody),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      lastError = msg;
      attempts.push(`${model}: ${msg}`);
      continue;
    }

    const payload = (await res.json().catch(() => null)) as {
      model?: string;
      choices?: { message?: { content?: unknown } }[];
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      const msg = payload?.error?.message || `OpenRouter HTTP ${res.status}`;
      lastError = msg;
      attempts.push(`${model}: ${msg}`);

      if (res.status === 401 || res.status === 403) {
        throw new ParseMenuApiError(msg, 401, "openrouter", model);
      }

      if (res.status === 429) {
        sawRateLimit = true;
      }

      if (isRetryableModelFailure(res.status, msg)) {
        continue;
      }

      throw new ParseMenuApiError(
        msg,
        502,
        "openrouter",
        model,
        attempts.join(" | ")
      );
    }

    const text = extractMessageText(payload?.choices?.[0]?.message?.content);
    const extracted = extractMenuJsonObject(text);
    if (!extracted.ok) {
      lastError = extracted.error;
      attempts.push(`${model}: ${extracted.error}`);
      continue;
    }

    return { data: extracted.data, modelUsed: payload?.model || model };
  }

  throw new ParseMenuApiError(
    lastError,
    sawRateLimit ? 429 : 502,
    "openrouter",
    lastModel,
    attempts.join(" | ")
  );
}

export async function GET() {
  const [geminiKey, openrouterKey] = await Promise.all([
    readWorkerEnvVar("GEMINI_API_KEY"),
    readWorkerEnvVar("OPENROUTER_API_KEY"),
  ]);

  return NextResponse.json({
    providersAvailable: {
      gemini: Boolean(geminiKey),
      openrouter: Boolean(openrouterKey),
    },
  });
}

export async function POST(request: Request) {
  let activeProvider: AiProviderId = "openrouter";

  try {
    if (isSupabaseServerConfigured()) {
      let isAuthed = false;
      try {
        const ctx = await getAuthenticatedServerContext();
        isAuthed = Boolean(ctx?.userId);
      } catch {
        isAuthed = false;
      }

      if (!isAuthed) {
        try {
          const supabase = await createClient();
          const {
            data: { user },
          } = await supabase.auth.getUser();
          isAuthed = Boolean(user?.id);
        } catch {
          isAuthed = false;
        }
      }

      if (!isAuthed) {
        return NextResponse.json(
          {
            ok: false,
            error: "Your session expired. Refresh or sign in to extract menus.",
            provider: activeProvider,
          },
          { status: 401 }
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid multipart form upload.",
          provider: activeProvider,
        },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    const requestedProviderRaw = String(formData.get("provider") ?? "openrouter")
      .trim()
      .toLowerCase();
    const selectedProvider: AiProviderId =
      requestedProviderRaw === "gemini" ? "gemini" : "openrouter";
    activeProvider = selectedProvider;

    const formApiKey = String(formData.get("apiKey") ?? "").trim();

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Upload a menu image (PNG/JPG/WebP) or PDF file.",
          provider: selectedProvider,
        },
        { status: 400 }
      );
    }

    const normalizedMime = resolveUploadedMime(file);
    if (!normalizedMime) {
      return NextResponse.json(
        {
          ok: false,
          error: "Supported formats: PNG, JPG, WebP, or PDF.",
          provider: selectedProvider,
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: "Uploaded menu file must be between 1 byte and 12 MB.",
          provider: selectedProvider,
        },
        { status: 400 }
      );
    }

    const [envOpenRouterKey, envGeminiKey] = await Promise.all([
      readWorkerEnvVar("OPENROUTER_API_KEY"),
      readWorkerEnvVar("GEMINI_API_KEY"),
    ]);

    let resolvedProvider: AiProviderId = selectedProvider;
    let effectiveKey = "";

    if (selectedProvider === "openrouter") {
      if (formApiKey) {
        resolvedProvider = "openrouter";
        effectiveKey = formApiKey;
      } else if (envOpenRouterKey) {
        resolvedProvider = "openrouter";
        effectiveKey = envOpenRouterKey;
      } else if (envGeminiKey) {
        resolvedProvider = "gemini";
        effectiveKey = envGeminiKey;
      }
    } else {
      if (formApiKey) {
        resolvedProvider = "gemini";
        effectiveKey = formApiKey;
      } else if (envGeminiKey) {
        resolvedProvider = "gemini";
        effectiveKey = envGeminiKey;
      } else if (envOpenRouterKey) {
        resolvedProvider = "openrouter";
        effectiveKey = envOpenRouterKey;
      }
    }

    activeProvider = resolvedProvider;

    if (!effectiveKey) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "No API key found for OpenRouter or Gemini. Enter a key in the studio or configure OPENROUTER_API_KEY / GEMINI_API_KEY in Cloudflare.",
          provider: selectedProvider,
        },
        { status: 401 }
      );
    }

    const buffer = await file.arrayBuffer();
    const base64 = arrayBufferToBase64(buffer);

    let referer = "https://qrnova.online";
    try {
      referer =
        request.headers.get("origin") ||
        new URL(request.url).origin ||
        "https://qrnova.online";
    } catch {
      referer = "https://qrnova.online";
    }

    const extraction =
      resolvedProvider === "gemini"
        ? await parseWithGemini({
            apiKey: effectiveKey,
            base64,
            mimeType: normalizedMime,
          })
        : await parseWithOpenRouter({
            apiKey: effectiveKey,
            base64,
            mimeType: normalizedMime,
            fileName: file.name,
            referer,
          });

    const parsed = extraction.data;
    const restaurantName = String(
      parsed.restaurantName ?? parsed.restaurant_name ?? ""
    ).trim();
    const tagline = String(parsed.tagline ?? "").trim();
    const sections: MenuSection[] = normalizeMenuSections(parsed.sections);

    if (sections.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Could not extract dishes from this file. Try a clearer photo or PDF page.",
          provider: resolvedProvider,
          modelTried: extraction.modelUsed,
        },
        { status: 422 }
      );
    }

    const detected = detectMenuVibeAndTheme(restaurantName, sections);
    const themeHint =
      parsed.themeSuggestion && typeof parsed.themeSuggestion === "object"
        ? (parsed.themeSuggestion as {
            primaryAccent?: unknown;
            surfaceBg?: unknown;
          })
        : undefined;
    const customTheme = buildTailoredCustomTheme(
      restaurantName || detected.vibeLabel,
      detected.themeId,
      themeHint
    );

    return NextResponse.json({
      ok: true,
      providerUsed: resolvedProvider,
      modelUsed: extraction.modelUsed,
      restaurantName,
      tagline,
      sections,
      detectedVibe: detected.vibe,
      detectedVibeLabel: detected.vibeLabel,
      themeId: detected.themeId,
      customTheme,
      matchedKeywords: detected.matchedKeywords,
    });
  } catch (err) {
    if (err instanceof ParseMenuApiError) {
      console.error(
        "[parse-menu] Error:",
        err.provider,
        err.status,
        err.modelTried || "",
        err.details || err.message
      );
      return NextResponse.json(
        {
          ok: false,
          error: err.message,
          provider: err.provider,
          ...(err.modelTried ? { modelTried: err.modelTried } : {}),
          ...(err.details ? { details: err.details.slice(0, 400) } : {}),
        },
        { status: err.status }
      );
    }

    const message =
      err instanceof Error ? err.message : "Menu extraction failed unexpectedly.";
    console.error("[parse-menu] Unhandled failure:", err);
    return NextResponse.json(
      {
        ok: false,
        error: message,
        provider: activeProvider,
      },
      { status: 502 }
    );
  }
}
