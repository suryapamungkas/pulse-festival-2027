import { redirect } from "next/navigation";

interface PageProps {
  params: Promise<{ showtimeId: string }>;
  searchParams: Promise<{ perf?: string; webgl?: string }>;
}

export default async function LegacyCinemaShowtimeRedirectPage({
  params,
  searchParams,
}: PageProps) {
  const [{ showtimeId }, { perf, webgl }] = await Promise.all([params, searchParams]);
  const qs = new URLSearchParams();
  if (perf) qs.set("perf", perf);
  if (webgl) qs.set("webgl", webgl);
  const suffix = qs.toString();
  redirect(`/showtimes/${showtimeId}/seats${suffix ? `?${suffix}` : ""}`);
}
