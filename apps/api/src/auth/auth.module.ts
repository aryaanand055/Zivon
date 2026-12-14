import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";

@Module({
  imports: [JwtModule.registerAsync({
    global: true,
    useFactory: () => {
      const secret = process.env.JWT_ACCESS_SECRET;
      if (!secret || (process.env.NODE_ENV === "production" && secret === "change-me"))
        throw new Error("JWT_ACCESS_SECRET must be set to a long random value");
      return { secret, signOptions: { expiresIn: "15m" } };
    },
  })],
  controllers: [AuthController],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
