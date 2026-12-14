import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { listSchema, PaymentsService, recordSchema, refundSchema, voidSchema } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private svc: PaymentsService) {}

  // Trainers may record payments but have no payments list (admins only).
  @Roles("ADMIN", "TRAINER") @Post()
  record(@CurrentUser() u: AuthUser, @Body() body: unknown, @Req() req: Request) { return this.svc.record(parse(recordSchema, body), u, req.ip); }

  @Roles("ADMIN") @Get()
  list(@Query() q: unknown) { return this.svc.list(parse(listSchema, q)); }

  @Roles("ADMIN", "TRAINER") @Get(":id/invoice.pdf")
  async pdf(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Res() res: Response) {
    const { buffer, filename } = await this.svc.invoicePdf(id, u);
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${filename}"`, "Content-Length": String(buffer.length) }).send(buffer);
  }

  @Roles("ADMIN") @Post(":id/void") @HttpCode(200)
  void(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) { return this.svc.void(id, parse(voidSchema, body).reason, u, req.ip); }

  @Roles("ADMIN") @Post(":id/refund")
  refund(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown, @Req() req: Request) { return this.svc.refund(id, parse(refundSchema, body), u, req.ip); }

  @Roles("ADMIN") @Post(":id/resend") @HttpCode(200)
  resend(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.resend(id, u, req.ip); }
}
