import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { cancelSchema, MerchService, ordersQuery, productPatch, productSchema, saleSchema, statusSchema, stockSchema, variantPatch, variantSchema } from "./merch.service";

/** Merchandise as the member sees it (A13, A15). */
@Roles("MEMBER") @Controller("me")
export class MeMerchController {
  constructor(private svc: MerchService) {}
  @Get("merch") catalogue(@CurrentUser() u: AuthUser) { return this.svc.catalogue(u.id); }
  @Post("merch/:variantId/redeem") @HttpCode(200)
  redeem(@CurrentUser() u: AuthUser, @Param("variantId", ParseUUIDPipe) id: string, @Req() req: Request) { return this.svc.redeem(u.id, id, req.ip); }
  @Get("orders") orders(@CurrentUser() u: AuthUser) { return this.svc.myOrders(u.id); }
}

/** Merchandise admin (B20): admins only. */
@Roles("ADMIN") @Controller("merch")
export class MerchAdminController {
  constructor(private svc: MerchService) {}
  @Get("products") products() { return this.svc.products(); }
  @Post("products") create(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.createProduct(parse(productSchema, b), u.id, req.ip); }
  @Patch("products/:id") update(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.updateProduct(id, parse(productPatch, b), u.id, req.ip); }
  @Post("products/:id/variants") addVariant(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.addVariant(id, parse(variantSchema, b), u.id, req.ip); }
  @Patch("variants/:id") updateVariant(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.updateVariant(id, parse(variantPatch, b), u.id, req.ip); }
  @Post("variants/:id/stock") @HttpCode(200) stock(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.adjustStock(id, parse(stockSchema, b), u.id, req.ip); }
  @Get("variants/:id/movements") movements(@Param("id", ParseUUIDPipe) id: string) { return this.svc.movements(id); }
  @Get("low-stock") low() { return this.svc.lowStock(); }

  @Get("orders") orders(@Query() q: unknown) { return this.svc.orders(parse(ordersQuery, q)); }
  @Post("orders/:id/status") @HttpCode(200) status(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.setStatus(id, parse(statusSchema, b).status, u.id, req.ip); }
  @Post("orders/:id/cancel") @HttpCode(200) cancel(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) { return this.svc.cancel(id, parse(cancelSchema, b).reason, u.id, req.ip); }
  @Post("sales") record(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) { return this.svc.recordSale(parse(saleSchema, b), u.id, req.ip); }
}
