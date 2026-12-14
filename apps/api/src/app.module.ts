import { Controller, Get, Module } from "@nestjs/common";

@Controller()
class HealthController {
  @Get("health")
  health() { return { ok: true }; }
}

// Feature modules (auth, people, packages, subscriptions, payments, adms, attendance...) are added per build-plan phase.
@Module({ controllers: [HealthController] })
export class AppModule {}
