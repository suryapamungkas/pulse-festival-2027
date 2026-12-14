import { createHmac, timingSafeEqual } from "node:crypto";

const toBase64Url = (value: string | Buffer): string => Buffer.from(value).toString("base64url");

export function signTicket(ticketId: string, eventId: string, secret: string): string {
  const sig = createHmac("sha256", secret).update(`${ticketId}.${eventId}`).digest();
  return `${toBase64Url(ticketId)}.${toBase64Url(eventId)}.${toBase64Url(sig)}`;
}

function verifyWithSingleSecret(
  token: string,
  secret: string,
): { ticketId: string; eventId: string } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [a, b, c] = parts;
  if (!a || !b || !c) return null;

  try {
    const ticketId = Buffer.from(a, "base64url").toString("utf8");
    const eventId = Buffer.from(b, "base64url").toString("utf8");
    if (!ticketId || !eventId) return null;

    const expected = createHmac("sha256", secret).update(`${ticketId}.${eventId}`).digest();
    const given = Buffer.from(c, "base64url");
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      return null;
    }
    return { ticketId, eventId };
  } catch {
    return null;
  }
}

// Supports dual-secret key rotation (AGENTS.md 14.3)
export function verifyTicket(
  token: string,
  primarySecret: string,
  previousSecret?: string,
): { ticketId: string; eventId: string } | null {
  const primary = verifyWithSingleSecret(token, primarySecret);
  if (primary) return primary;
  if (previousSecret) {
    return verifyWithSingleSecret(token, previousSecret);
  }
  return null;
}
