import type { Metadata } from "next";
import type { City } from "@pulse/shared";
import { fetchCinemaCatalog } from "@/lib/cinema-data";
import { CinemaCatalogClient } from "@/components/cinema/CinemaCatalogClient";
import { FooterSection } from "@/components/sections/FooterSection";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PULSE Cinema — Studio 3D Pemesanan Tiket Bioskop",
  description:
    "Pilih kota Surabaya atau Jakarta, film, jadwal tayang WIB, dan cek pandangan kursi bioskop secara langsung dalam Studio 3D interaktif.",
};

interface PageProps {
  searchParams: Promise<{ city?: string }>;
}

export default async function CinemaCatalogPage({ searchParams }: PageProps) {
  const { city } = await searchParams;
  const initialCity: City = city === "jakarta" ? "jakarta" : "surabaya";
  const { catalog, showcaseMode } = await fetchCinemaCatalog(initialCity);

  return (
    <>
      <CinemaCatalogClient
        initialCatalog={catalog}
        initialCity={initialCity}
        showcaseMode={showcaseMode}
      />
      <FooterSection />
    </>
  );
}
