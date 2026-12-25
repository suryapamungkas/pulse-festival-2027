import { Controller, Get, Param, Query } from "@nestjs/common";
import { cinemaCatalogQuerySchema, type City } from "@pulse/shared";
import { Public } from "@/common/auth.decorators";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { CinemaService } from "./cinema.service";

@Controller("cinema")
export class CinemaController {
  constructor(private readonly cinemaService: CinemaService) {}

  @Public()
  @Get("catalog")
  getCatalog(
    @Query(new ZodValidationPipe(cinemaCatalogQuerySchema))
    query: {
      city?: City;
      date?: string;
    },
  ) {
    return this.cinemaService.getCatalog(query);
  }

  @Public()
  @Get("showtimes/:id/seats")
  getShowtimeSeats(@Param("id") id: string) {
    return this.cinemaService.getShowtimeSeats(id);
  }
}
