import { describe, expect, it } from "vitest";
import { createMidtransSignature, isValidMidtransSignature } from "../infra/midtrans.service";
import { signTicket, verifyTicket } from "../infra/ticket-crypto";

describe("Ticket QR cryptography & Midtrans signature verification", () => {
  const secretV1 = "pulse-test-qr-secret-v1-at-least-32-chars";
  const secretV2 = "pulse-test-qr-secret-v2-at-least-32-chars";

  it("signs and verifies ticket tokens without leaking personal data", () => {
    const token = signTicket("tkt_abc123", "evt_pulse2027", secretV1);
    const verified = verifyTicket(token, secretV1);
    expect(verified).toEqual({ ticketId: "tkt_abc123", eventId: "evt_pulse2027" });

    // Tampered payload fails verification
    const tampered = token.slice(0, -4) + "AAAA";
    expect(verifyTicket(tampered, secretV1)).toBeNull();
  });

  it("supports dual-secret QR key rotation", () => {
    const oldToken = signTicket("tkt_old", "evt_pulse2027", secretV1);
    expect(verifyTicket(oldToken, secretV2)).toBeNull();
    expect(verifyTicket(oldToken, secretV2, secretV1)).toEqual({
      ticketId: "tkt_old",
      eventId: "evt_pulse2027",
    });
  });

  it("verifies Midtrans SHA-512 webhook signatures with constant-time comparison", () => {
    const serverKey = "SB-Mid-server-test-key";
    const sig = createMidtransSignature("PULSE-bk1-1700000", "200", "2500000.00", serverKey);

    expect(
      isValidMidtransSignature(
        {
          order_id: "PULSE-bk1-1700000",
          status_code: "200",
          gross_amount: "2500000.00",
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(true);

    // Altered amount fails verification
    expect(
      isValidMidtransSignature(
        {
          order_id: "PULSE-bk1-1700000",
          status_code: "200",
          gross_amount: "1000.00",
          signature_key: sig,
        },
        serverKey,
      ),
    ).toBe(false);
  });
});
