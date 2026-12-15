import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { challengeSchema, ChallengesService } from "./challenges.service";
import { boardSchema, requestSchema, searchSchema, SocialService } from "./social.service";

/** Friends, leaderboards and challenges as the member sees them. */
@Roles("MEMBER") @Controller("me")
export class MeSocialController {
  constructor(private social: SocialService, private challenges: ChallengesService) {}
  @Get("friends") friends(@CurrentUser() u: AuthUser) { return this.social.overview(u.id); }
  @Get("friends/search") search(@CurrentUser() u: AuthUser, @Query() q: unknown) { return this.social.search(u.id, parse(searchSchema, q).q); }
  @Post("friends/requests") @HttpCode(200) request(@CurrentUser() u: AuthUser, @Body() b: unknown) { return this.social.request(u.id, parse(requestSchema, b).personId); }
  @Post("friends/requests/:id/accept") @HttpCode(200) accept(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.social.accept(u.id, id); }
  @Delete("friends/requests/:id") remove(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.social.removeRequest(u.id, id); }
  @Get("friends/:personId") profile(@CurrentUser() u: AuthUser, @Param("personId", ParseUUIDPipe) id: string) { return this.social.profile(u.id, id); }
  @Get("leaderboard") board(@CurrentUser() u: AuthUser, @Query() q: unknown) { return this.social.leaderboard(u.id, parse(boardSchema, q)); }

  @Get("challenges") list(@CurrentUser() u: AuthUser) { return this.challenges.list(u.id); }
  @Get("challenges/:id") one(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.challenges.detail(u.id, id); }
  @Post("challenges/:id/join") @HttpCode(200) join(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.challenges.join(u.id, id); }
  @Post("challenges/:id/leave") @HttpCode(200) leave(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string) { return this.challenges.leave(u.id, id); }
}

/** Challenge setup (B18): admins only. */
@Roles("ADMIN") @Controller("challenges")
export class ChallengesAdminController {
  constructor(private challenges: ChallengesService) {}
  @Get() list() { return this.challenges.adminList(); }
  @Post() create(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.challenges.create(u.id, parse(challengeSchema, b), req.ip); }
  @Get(":id") one(@Param("id", ParseUUIDPipe) id: string) { return this.challenges.adminDetail(id); }
  @Patch(":id") edit(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.challenges.update(u.id, id, b, req.ip); }
  @Post(":id/cancel") @HttpCode(200) cancel(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.challenges.cancel(u.id, id, req.ip); }
  @Post("settle") @HttpCode(200) async settle() { return { settled: await this.challenges.settleDue() }; }
}
