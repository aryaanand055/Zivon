import { Global, Injectable, Module } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

/** Every later feature writes here. Rows are never updated or deleted. */
@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}
  async log(e: AuditEntry) {
    await this.prisma.auditLog.create({
      data: {
        actorId: e.actorId ?? null,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId ?? null,
        beforeJson: (e.before ?? undefined) as never,
        afterJson: (e.after ?? undefined) as never,
        ip: e.ip ?? null,
      },
    });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
