import { createHash, timingSafeEqual } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { getEnv } from "./env";
import { logger } from "./logger";

export interface MidtransSignaturePayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}

export function isValidMidtransSignature(
  payload: MidtransSignaturePayload,
  serverKey: string,
): boolean {
  const expected = createHash("sha512")
    .update(payload.order_id + payload.status_code + payload.gross_amount + serverKey)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(payload.signature_key, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): string {
  return createHash("sha512")
    .update(orderId + statusCode + grossAmount + serverKey)
    .digest("hex");
}

export interface SnapTransactionInput {
  orderId: string;
  grossAmount: number;
  customerName: string;
  customerEmail: string;
  items: Array<{ id: string; name: string; price: number; quantity: number }>;
}

export interface SnapTransactionResult {
  token: string;
  redirectUrl: string | null;
  sandboxSimulated: boolean;
}

@Injectable()
export class MidtransService {
  isPlaceholderSandboxKey(): boolean {
    const env = getEnv();
    return (
      !env.MIDTRANS_IS_PRODUCTION &&
      (env.MIDTRANS_SERVER_KEY === "SB-Mid-server-xxxx" ||
        env.MIDTRANS_SERVER_KEY.endsWith("-xxxx"))
    );
  }

  async createSnapTransaction(input: SnapTransactionInput): Promise<SnapTransactionResult> {
    const env = getEnv();

    // When placeholder sandbox keys are configured locally, return a deterministic
    // sandbox token so local E2E flow can test signed webhook settlement without external credentials.
    if (this.isPlaceholderSandboxKey()) {
      const token = `snap-sandbox-${Buffer.from(input.orderId).toString("base64url").slice(0, 24)}`;
      return {
        token,
        redirectUrl: null,
        sandboxSimulated: true,
      };
    }

    const endpoint = env.MIDTRANS_IS_PRODUCTION
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";

    const authHeader = Buffer.from(`${env.MIDTRANS_SERVER_KEY}:`).toString("base64");

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: input.orderId,
          gross_amount: input.grossAmount,
        },
        customer_details: {
          first_name: input.customerName,
          email: input.customerEmail,
        },
        item_details: input.items,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      logger.error(
        { component: "midtrans", status: response.status, orderId: input.orderId, body: text },
        "Midtrans Snap transaction creation failed",
      );
      throw new Error(`Midtrans Snap API error (${response.status})`);
    }

    const json = (await response.json()) as { token: string; redirect_url?: string };
    return {
      token: json.token,
      redirectUrl: json.redirect_url ?? null,
      sandboxSimulated: false,
    };
  }
}
