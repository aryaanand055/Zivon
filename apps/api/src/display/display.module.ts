import { Module } from "@nestjs/common";
import { RewardsModule } from "../rewards/rewards.module";
import { DisplayController } from "./display.controller";
import { DisplayService } from "./display.service";

@Module({ imports: [RewardsModule], controllers: [DisplayController], providers: [DisplayService] })
export class DisplayModule {}
