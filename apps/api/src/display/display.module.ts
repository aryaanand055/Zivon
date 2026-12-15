import { Module } from "@nestjs/common";
import { AttendanceModule } from "../attendance/attendance.module";
import { DisplayController } from "./display.controller";
import { DisplayService } from "./display.service";

@Module({ imports: [AttendanceModule], controllers: [DisplayController], providers: [DisplayService] })
export class DisplayModule {}
