import { Controller, Get, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuditModule } from "./audit/audit.service";
import { Public } from "./auth/decorators";
import { AuthModule } from "./auth/auth.module";
import { JwtAuthGuard, RolesGuard } from "./auth/guards";
import { PackagesModule } from "./packages/packages.module";
import { PrismaModule } from "./prisma/prisma.service";
import { SettingsModule } from "./settings/settings.module";

@Controller()
class HealthController {
  @Public() @Get("health")
  health() { return { ok: true }; }
}

// Further feature modules (people, subscriptions, payments, adms, attendance...) are added per build-plan phase.
@Module({
  imports: [
    ThrottlerModule.forRoot({ throttlers: [{ limit: 300, ttl: 60_000 }], skipIf: () => process.env.NODE_ENV === "test" }),
    PrismaModule, AuditModule, SettingsModule, AuthModule, PackagesModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
