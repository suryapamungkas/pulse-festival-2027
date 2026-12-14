import { notFound } from "next/navigation";
import { fetchEventSeatsData } from "@/lib/public-data";
import { SeatMapExperience } from "@/components/seatmap/SeatMapExperience";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ section?: string }>;
}

export default async function EventSeatsPage({ params, searchParams }: PageProps) {
  const [{ slug }, { section }] = await Promise.all([params, searchParams]);
  const result = await fetchEventSeatsData(slug);
  if (!result) {
    notFound();
  }

  return (
    <SeatMapExperience
      initialSnapshot={result.snapshot}
      initialSectionId={section ?? null}
      showcaseMode={result.showcaseMode}
    />
  );
}
