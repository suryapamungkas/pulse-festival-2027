import type { City } from "@pulse/shared";
import { fetchCinemaCatalog } from "@/lib/cinema-data";
import { CinemaCatalogClient } from "@/components/cinema/CinemaCatalogClient";
import { CinemaFooter } from "@/components/cinema/CinemaFooter";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ city?: string; date?: string }>;
}

export default async function HomePage({ searchParams }: PageProps) {
  const { city, date } = await searchParams;
  const initialCity: City = city === "jakarta" ? "jakarta" : "surabaya";
  const { catalog, showcaseMode } = await fetchCinemaCatalog(initialCity, date);

  return (
    <>
      {showcaseMode ? (
        <div
          role="status"
          className="border-b border-accent-violet/40 bg-bg-elevated px-4 py-2 text-center font-mono text-[11px] uppercase tracking-widest text-fg-muted"
        >
          <span className="font-bold text-accent-violet">MODE SHOWCASE</span> · Eksplorasi penuh
          Jadwal Film, Denah 2D & Studio 3D PULSE Cinema aktif — hubungkan server API untuk booking
          real-time & pembayaran Midtrans.
        </div>
      ) : null}
      <CinemaCatalogClient
        initialCatalog={catalog}
        initialCity={initialCity}
        showcaseMode={showcaseMode}
      />
      <CinemaFooter />
    </>
  );
}
