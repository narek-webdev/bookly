import { z } from "zod";

export class AuthConfigurationError extends Error {}

const positiveInteger = (maximum: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.int().max(maximum));

const authEnvironment = z.object({
  JWT_SECRET: z
    .string()
    .refine((value) => Buffer.byteLength(value, "utf8") >= 32 && new Set(value).size >= 12),
  JWT_EXPIRES_IN: z.literal("1h").default("1h"),
  APP_ORIGIN: z.string().optional(),
  TRUST_PROXY_HOPS: z.enum(["0", "1"]).default("0"),
  API_RATE_LIMIT: positiveInteger(100_000).prefault("300"),
  AUTH_RATE_LIMIT: positiveInteger(100_000).prefault("10"),
  API_RATE_WINDOW_MS: positiveInteger(86_400_000).prefault("60000"),
  AUTH_RATE_WINDOW_MS: positiveInteger(86_400_000).prefault("900000"),
  JSON_BODY_LIMIT_BYTES: positiveInteger(1_048_576).prefault("16384"),
});

export interface ApiSecurityConfig {
  origin: string;
  secureCookies: boolean;
  trustProxyHops: 0 | 1;
  renderEdge?: boolean;
  apiRateLimit: number;
  apiRateWindowMs: number;
  authRateLimit: number;
  authRateWindowMs: number;
  jsonBodyLimitBytes: number;
}

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = authEnvironment.safeParse(env);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path[0]))];
    throw new AuthConfigurationError(`Check these authentication settings: ${fields.join(", ")}.`);
  }

  const data = result.data;
  const production = env.NODE_ENV === "production";
  const renderEdge = production && env.RENDER === "true" && env.RENDER_SERVICE_TYPE === "web";
  const origin =
    data.APP_ORIGIN ??
    (renderEdge ? env.RENDER_EXTERNAL_URL : undefined) ??
    (production ? "" : "http://127.0.0.1:5173");
  const parsed = URL.parse(origin);
  if (
    !parsed ||
    !["https:", "http:"].includes(parsed.protocol) ||
    parsed.origin !== origin ||
    (production && parsed.protocol !== "https:")
  ) {
    throw new AuthConfigurationError(
      "Set APP_ORIGIN to an exact HTTP origin with no trailing slash. Production requires HTTPS.",
    );
  }

  const security: ApiSecurityConfig = {
    origin,
    secureCookies: production,
    renderEdge,
    trustProxyHops: data.TRUST_PROXY_HOPS === "1" ? 1 : 0,
    apiRateLimit: data.API_RATE_LIMIT,
    apiRateWindowMs: data.API_RATE_WINDOW_MS,
    authRateLimit: data.AUTH_RATE_LIMIT,
    authRateWindowMs: data.AUTH_RATE_WINDOW_MS,
    jsonBodyLimitBytes: data.JSON_BODY_LIMIT_BYTES,
  };

  return { secret: data.JWT_SECRET, security };
}
