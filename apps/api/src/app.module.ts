import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ApiExceptionFilter } from "@/common/api-exception.filter";
import { JwtAuthGuard } from "@/common/jwt-auth.guard";
import { RateLimitGuard } from "@/common/rate-limit.guard";
import { ResponseTransformInterceptor } from "@/common/response-transform.interceptor";
import { RolesGuard } from "@/common/roles.guard";
import { InfraModule } from "@/infra/infra.module";
import { AdminModule } from "@/modules/admin/admin.module";
import { AuthModule } from "@/modules/auth/auth.module";
import { BookingsModule } from "@/modules/bookings/bookings.module";
import { CinemaModule } from "@/modules/cinema/cinema.module";
import { EventsModule } from "@/modules/events/events.module";
import { PaymentsModule } from "@/modules/payments/payments.module";
import { RealtimeModule } from "@/modules/realtime/realtime.module";
import { TicketsModule } from "@/modules/tickets/tickets.module";

@Module({
  imports: [
    InfraModule,
    RealtimeModule,
    AuthModule,
    EventsModule,
    CinemaModule,
    BookingsModule,
    PaymentsModule,
    TicketsModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseTransformInterceptor },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
})
export class AppModule {}
