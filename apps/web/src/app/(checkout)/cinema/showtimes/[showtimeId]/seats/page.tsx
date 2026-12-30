import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchCinemaShowtimeSeats } from "@/lib/cinema-data";
import { CinemaSeatMapExperience } from "@/components/cinema/CinemaSeatMapExperience";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ showtimeId: string }>;
  searchParams: Promise<{ perf?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { showtimeId } = await params;
  const res = await fetchCinemaShowtimeSeats(showtimeId);
  if (!res) {
    return { title: "Jadwal Tayang Tidak Ditemukan" };
  }
  const { snapshot } = res;
  return {
    title: `${snapshot.movie.title} (${snapshot.movie.ageRating}) — ${snapshot.cinema.name}`,
    description: `Pilih kursi studio 3D untuk ${snapshot.movie.title} di ${snapshot.cinema.name} (${snapshot.studio.name}) pukul ${snapshot.timeWib}.`,
  };
}

export default async function CinemaShowtimeSeatsPage({ params, searchParams }: PageProps) {
  const [{ showtimeId }, { perf }] = await Promise.all([params, searchParams]);
  const res = await fetchCinemaShowtimeSeats(showtimeId);
  if (!res) {
    notFound();
  }

  return (
    <CinemaSeatMapExperience
      initialSnapshot={res.snapshot}
      showcaseMode={res.showcaseMode}
      showPerfHud={perf === "1"}
    />
  );
}
