import { Global, Injectable, Module } from "@nestjs/common";
import { Subject } from "rxjs";

export interface ScanEvent {
  type: "check_in" | "check_out";
  sessionId: string;
  personId: string;
  name: string;
  isStaff: boolean;
  // Discreet codes only. The public screen never shows the reason in detail.
  notice: null | "no_membership" | "suspended";
  at: Date;
}

/** In-process feed of accepted scans. The virtual gym display (Phase 5) subscribes to this. */
@Injectable()
export class AttendanceEvents {
  readonly scans = new Subject<ScanEvent>();
  /** A big milestone reached by a check-in (100th visit, 4-week streak...). The entrance screen celebrates it. */
  readonly milestones = new Subject<{ sessionId: string; personId: string; kind: string }>();
}

/** Global so rewards, attendance and the entrance screen can share one feed without importing each other. */
@Global()
@Module({ providers: [AttendanceEvents], exports: [AttendanceEvents] })
export class EventsModule {}
