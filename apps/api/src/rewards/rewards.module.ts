import { Module, OnModuleInit } from "@nestjs/common";
import { CatalogAdminController, MeRewardsController, RewardsAdminController } from "./rewards.controller";
import { CharacterService } from "./character.service";
import { RewardsService } from "./rewards.service";

@Module({
  controllers: [MeRewardsController, RewardsAdminController, CatalogAdminController],
  providers: [RewardsService, CharacterService],
  exports: [RewardsService, CharacterService],
})
export class RewardsModule implements OnModuleInit {
  constructor(private rewards: RewardsService, private chars: CharacterService) {}
  // First start: create the default achievements and the starting store catalog.
  async onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    await this.rewards.ensureAchievements().catch(() => {});
    await this.chars.seedCatalog().catch(() => {});
  }
}
