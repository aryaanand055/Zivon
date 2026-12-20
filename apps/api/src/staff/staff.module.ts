import { AttendanceModule } from "../attendance/attendance.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PeopleModule } from "../people/people.module";
import { StaffController } from "./staff.controller";
import { StaffService } from "./staff.service";

@Module({ imports: [AuthModule, PeopleModule, AttendanceModule], controllers: [StaffController], providers: [StaffService] })
export class StaffModule {}
