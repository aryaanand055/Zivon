import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PaymentsModule } from "../payments/payments.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { MeController } from "./me.controller";
import { MeService } from "./me.service";
import { StaffMeasurementsController } from "./measurements.controller";

@Module({ imports: [AuthModule, PaymentsModule, SubscriptionsModule], controllers: [MeController, StaffMeasurementsController], providers: [MeService] })
export class MeModule {}
