import { isIP } from "node:net";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { AppError } from "../core/errors/AppError.js";

export function limitRequests(
  limit: number,
  windowMs: number,
  trustProxyHops: 0 | 1,
  renderEdge = false,
) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // With trust disabled, direct requests and Vite share the socket-based limit.
    validate: { xForwardedForHeader: trustProxyHops !== 0 },
    // On Render Free, inbound traffic passes the public edge. Cloudflare overwrites this
    // header. Ignore the client-controlled forwarding chain when assigning rate limits.
    ...(renderEdge && {
      keyGenerator: (request) => {
        const edgeIp = request.get("CF-Connecting-IP");
        const address = edgeIp && isIP(edgeIp) ? edgeIp : request.socket.remoteAddress;
        return ipKeyGenerator(address ?? "unknown");
      },
    }),
    handler: (_request, _response, next) =>
      next(new AppError(429, "RATE_LIMIT_EXCEEDED", "Too many requests. Try again later.")),
  });
}
