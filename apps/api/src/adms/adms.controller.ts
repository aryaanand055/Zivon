import { Body, Controller, Get, Header, HttpCode, Post, Query } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "../auth/decorators";
import { AdmsService } from "./adms.service";

// The device speaks plain HTTP at /iclock/* (excluded from the /api prefix, see configure.ts).
// No login: the device's serial number must be whitelisted.
@Public() @SkipThrottle()
@Controller("iclock")
export class AdmsController {
  constructor(private adms: AdmsService) {}

  @Get("cdata") @Header("Content-Type", "text/plain")
  async hello(@Query("SN") sn?: string) { await this.adms.device(sn); return this.adms.handshake(sn!); }

  @Post("cdata") @HttpCode(200) @Header("Content-Type", "text/plain")
  async push(@Query("SN") sn: string | undefined, @Query("table") table: string | undefined, @Body() body: unknown) {
    const d = await this.adms.device(sn);
    await this.adms.receive(d.id, table, typeof body === "string" ? body : "", sn!);
    return "OK";
  }

  @Get("getrequest") @Header("Content-Type", "text/plain")
  async poll(@Query("SN") sn?: string) { await this.adms.device(sn); return "OK"; }

  @Post("devicecmd") @HttpCode(200) @Header("Content-Type", "text/plain")
  async cmdResult(@Query("SN") sn?: string) { await this.adms.device(sn); return "OK"; }
}
