import { redirect } from "next/navigation";

interface PageProps {
  searchParams: Promise<{ city?: string; date?: string }>;
}

export default async function LegacyCinemaRedirectPage({ searchParams }: PageProps) {
  const { city, date } = await searchParams;
  const params = new URLSearchParams();
  if (city === "surabaya" || city === "jakarta") params.set("city", city);
  if (date) params.set("date", date);
  const qs = params.toString();
  redirect(qs ? `/?${qs}` : "/");
}
