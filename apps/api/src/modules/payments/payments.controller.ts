import { Body, Controller, Headers, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { z } from "zod";
import { midtransWebhookSchema, type MidtransWebhookInput } from "@pulse/shared";
import { CurrentUser, Public, type AuthenticatedUser } from "@/common/auth.decorators";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { PaymentsService } from "./payments.service";

const simulateSchema = z.object({
  outcome: z.enum(["settlement", "deny", "expire"]).default("settlement"),
});

@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("bookings/:id/pay")
  @HttpCode(HttpStatus.OK)
  payBooking(
    @Param("id") bookingId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Headers("idempotency-key") idempotencyKey?: string,
  ) {
    return this.paymentsService.payBooking(bookingId, user.id, idempotencyKey);
  }

  @Public()
  @Post("payments/midtrans/webhook")
  @HttpCode(HttpStatus.OK)
  midtransWebhook(
    @Body(new ZodValidationPipe(midtransWebhookSchema)) payload: MidtransWebhookInput,
  ) {
    return this.paymentsService.handleMidtransWebhook(payload);
  }

  @Post("bookings/:id/pay/sandbox-simulate")
  @HttpCode(HttpStatus.OK)
  sandboxSimulate(
    @Param("id") bookingId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(simulateSchema))
    body: { outcome: "settlement" | "deny" | "expire" },
  ) {
    return this.paymentsService.simulateSandboxWebhook(bookingId, user.id, body.outcome);
  }
}
