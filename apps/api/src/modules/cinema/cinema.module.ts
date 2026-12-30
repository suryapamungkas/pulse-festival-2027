import { Module } from "@nestjs/common";
import { CinemaController } from "./cinema.controller";
import { CinemaService } from "./cinema.service";
import { SystemController } from "./system.controller";

@Module({
  controllers: [CinemaController, SystemController],
  providers: [CinemaService],
  exports: [CinemaService],
})
export class CinemaModule {}
