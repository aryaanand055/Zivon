import { Module } from "@nestjs/common";
import { MerchAdminController, MeMerchController } from "./merch.controller";
import { MerchService } from "./merch.service";

@Module({ controllers: [MeMerchController, MerchAdminController], providers: [MerchService], exports: [MerchService] })
export class MerchModule {}
