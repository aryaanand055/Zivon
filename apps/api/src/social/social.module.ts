import { Module, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { RewardsModule } from "../rewards/rewards.module";
import { ChallengesService } from "./challenges.service";
import { ChallengesAdminController, MeSocialController } from "./social.controller";
import { SocialService } from "./social.service";

@Module({ imports: [RewardsModule], controllers: [MeSocialController, ChallengesAdminController], providers: [SocialService, ChallengesService] })
export class SocialModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(private challenges: ChallengesService) {}
  // Pays out finished challenges shortly after midnight IST, and checks every 15 minutes in case the server was off.
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    const run = () => this.challenges.settleDue().catch(() => {});
    setTimeout(run, 20_000).unref();
    this.timer = setInterval(run, 15 * 60_000); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
