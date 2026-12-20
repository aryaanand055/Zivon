import { AttendanceModule } from "../attendance/attendance.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PeopleController } from "./people.controller";
import { PeopleService } from "./people.service";

@Module({ imports: [AuthModule, AttendanceModule], controllers: [PeopleController], providers: [PeopleService], exports: [PeopleService] })
export class PeopleModule {}
