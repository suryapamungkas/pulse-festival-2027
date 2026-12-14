import { HttpStatus, Injectable } from "@nestjs/common";
import { BookingStatus } from "@prisma/client";
import { ERROR_CODES, type TicketItem, type TicketQrResponse } from "@pulse/shared";
import { ApiException } from "@/common/api-exception";
import { getEnv } from "@/infra/env";
import { PrismaService } from "@/infra/prisma.service";
import { signTicket } from "@/infra/ticket-crypto";

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  async listMyTickets(userId: string): Promise<TicketItem[]> {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        bookingSeat: {
          booking: {
            userId,
            status: BookingStatus.PAID,
          },
        },
      },
      include: {
        bookingSeat: {
          include: {
            booking: {
              include: {
                event: true,
                user: { select: { name: true } },
              },
            },
            eventSeat: {
              include: {
                section: true,
              },
            },
          },
        },
      },
      orderBy: [
        { bookingSeat: { booking: { event: { startAt: "asc" } } } },
        { bookingSeat: { booking: { createdAt: "desc" } } },
      ],
    });

    return tickets.map((ticket) => {
      const bs = ticket.bookingSeat;
      const booking = bs.booking;
      const seat = bs.eventSeat;
      return {
        id: ticket.id,
        eventId: booking.event.id,
        eventSlug: booking.event.slug,
        eventTitle: booking.event.title,
        eventVenue: booking.event.venue,
        eventStartAt: booking.event.startAt.toISOString(),
        eventEndAt: booking.event.endAt.toISOString(),
        sectionName: seat.section.name,
        sectionColor: seat.section.color,
        row: seat.row,
        number: seat.number,
        priceAtBook: bs.priceAtBook,
        holderName: booking.user.name,
        checkedInAt: ticket.checkedInAt ? ticket.checkedInAt.toISOString() : null,
        checkedInBy: ticket.checkedInBy,
        bookingId: booking.id,
      };
    });
  }

  async getTicketQr(ticketId: string, userId: string): Promise<TicketQrResponse> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        bookingSeat: {
          include: {
            booking: { select: { userId: true, eventId: true, status: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new ApiException(ERROR_CODES.NOT_FOUND, HttpStatus.NOT_FOUND, "Tiket tidak ditemukan.");
    }

    if (ticket.bookingSeat.booking.userId !== userId) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Anda tidak memiliki akses ke QR tiket ini.",
      );
    }

    if (ticket.bookingSeat.booking.status !== BookingStatus.PAID) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Tiket belum aktif karena pembayaran belum lunas.",
      );
    }

    // Do not expose active QR token for already checked-in tickets (AGENTS.md 7.5)
    if (ticket.checkedInAt) {
      return {
        ticketId: ticket.id,
        token: "",
        checkedInAt: ticket.checkedInAt.toISOString(),
      };
    }

    const token = signTicket(
      ticket.id,
      ticket.bookingSeat.booking.eventId,
      getEnv().QR_SIGNING_SECRET,
    );

    return {
      ticketId: ticket.id,
      token,
      checkedInAt: null,
    };
  }
}
