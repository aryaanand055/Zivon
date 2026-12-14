import { Injectable } from "@nestjs/common";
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
}
