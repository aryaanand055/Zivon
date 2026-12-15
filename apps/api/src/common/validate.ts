import { BadRequestException } from "@nestjs/common";
import { ZodType } from "zod";

export function parse<T>(schema: ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    throw new BadRequestException({
      code: "VALIDATION",
      message: r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "),
    });
  }
  return r.data;
}
