"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Camera, CameraOff, CheckCircle2, QrCode, XCircle } from "lucide-react";
import {
  ERROR_CODES,
  formatWibDateTime,
  ROLES,
  type AdminShowtimeItem,
  type CheckInResult,
} from "@pulse/shared";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { spring } from "@/lib/motion-tokens";
import { AdminShell } from "@/components/admin/AdminShell";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface ScanFeedback {
  tone: "green" | "yellow" | "red";
  title: string;
  message: string;
  holderName?: string;
  seatInfo?: string;
  checkedInAt?: string;
}

// Gate QR Scanner for STAFF & ADMIN (AGENTS.md 7.6 & 14.2):
// - Dynamically loads html5-qrcode (compatible with Chrome Android & Safari iOS)
// - Atomic server check-in with clear GREEN (valid), YELLOW (already used + timestamp), RED (invalid)
function ScannerContent() {
  const [showtimes, setShowtimes] = React.useState<AdminShowtimeItem[]>([]);
  const [selectedEventId, setSelectedEventId] = React.useState("");
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [manualToken, setManualToken] = React.useState("");
  const [checking, setChecking] = React.useState(false);
  const [feedback, setFeedback] = React.useState<ScanFeedback | null>(null);

  const scannerRef = React.useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const lastScannedRef = React.useRef<{ token: string; ts: number }>({ token: "", ts: 0 });

  React.useEffect(() => {
    void apiFetch<AdminShowtimeItem[]>("/admin/showtimes").then((list) => {
      setShowtimes(list);
      if (list[0]) setSelectedEventId(list[0].eventId);
    });
  }, []);

  const verifyToken = React.useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim();
      if (!token || !selectedEventId || checking) return;

      // Debounce identical camera frames for 2.5 seconds
      const now = Date.now();
      if (lastScannedRef.current.token === token && now - lastScannedRef.current.ts < 2500) {
        return;
      }
      lastScannedRef.current = { token, ts: now };

      setChecking(true);
      try {
        const res = await apiFetch<CheckInResult>("/admin/checkin", {
          method: "POST",
          body: { token, eventId: selectedEventId },
        });
        setFeedback({
          tone: "green",
          title: "VALID — SILAKAN MASUK",
          message: res.message,
          holderName: res.holderName,
          seatInfo:
            res.sectionName && res.seatLabel
              ? `${res.sectionName} · Kursi ${res.seatLabel}`
              : undefined,
          checkedInAt: res.checkedInAt ? formatWibDateTime(res.checkedInAt) : undefined,
        });
      } catch (err) {
        if (err instanceof ApiClientError && err.code === ERROR_CODES.TICKET_ALREADY_USED) {
          const prevTime = err.details?.checkedInAt as string | undefined;
          setFeedback({
            tone: "yellow",
            title: "SUDAH DIGUNAKAN",
            message: err.message,
            holderName: err.details?.holderName as string | undefined,
            seatInfo:
              err.details?.sectionName && err.details?.seatLabel
                ? `${String(err.details.sectionName)} · Kursi ${String(err.details.seatLabel)}`
                : undefined,
            checkedInAt: prevTime ? formatWibDateTime(prevTime) : undefined,
          });
        } else {
          setFeedback({
            tone: "red",
            title: "TIDAK VALID",
            message:
              err instanceof Error
                ? err.message
                : "Token QR ditolak atau tidak sesuai dengan event ini.",
          });
        }
      } finally {
        setChecking(false);
      }
    },
    [selectedEventId, checking],
  );

  const stopCamera = React.useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // Ignore stop errors if already stopped
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("pulse-qr-reader");
      scannerRef.current = scanner;
      setCameraActive(true);

      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          void verifyToken(decodedText);
        },
        () => {
          // Ignore per-frame no-QR decode noise
        },
      );
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? `Kamera tidak dapat diakses (${err.message}). Gunakan input token manual di bawah.`
          : "Kamera tidak tersedia pada perangkat ini.",
      );
    }
  };

  React.useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-accent-lime">
          CHECK-IN GERBANG ATOMIK
        </p>
        <h1 className="mt-1 font-display text-4xl uppercase tracking-wide text-fg sm:text-5xl">
          SCANNER QR TIKET
        </h1>
      </div>

      {/* Showtime Selector (matches eventId strictly per AGENTS.md 14.3) */}
      <div className="border border-border bg-bg-elevated p-4">
        <label
          htmlFor="scanner-showtime"
          className="block font-mono text-xs uppercase tracking-widest text-fg-muted"
        >
          Jadwal Tayang Aktif di Pintu Studio
        </label>
        <select
          id="scanner-showtime"
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="mt-2 min-h-11 w-full border border-border bg-bg px-3.5 font-mono text-xs text-fg"
        >
          {showtimes.map((st) => (
            <option key={st.id} value={st.eventId}>
              {st.movieTitle} ({st.ageRating}) · {st.cinemaName} · {st.studioName} · {st.dateWib}{" "}
              {st.timeWib}
            </option>
          ))}
        </select>
      </div>

      {/* Feedback Banner (Green / Yellow / Red) */}
      <div aria-live="assertive">
        <AnimatePresence mode="wait">
          {feedback ? (
            <motion.div
              key={`${feedback.tone}-${feedback.checkedInAt ?? feedback.message}`}
              initial={{ opacity: 0, scale: 0.95, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={spring.snappy}
              role="alert"
              className={`border-2 p-5 ${
                feedback.tone === "green"
                  ? "border-success bg-success/15 text-fg"
                  : feedback.tone === "yellow"
                    ? "border-warning bg-warning/15 text-fg"
                    : "border-danger bg-danger/15 text-fg"
              }`}
            >
              <div className="flex items-start gap-3.5">
                {feedback.tone === "green" ? (
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-success" aria-hidden="true" />
                ) : feedback.tone === "yellow" ? (
                  <AlertTriangle className="h-8 w-8 shrink-0 text-warning" aria-hidden="true" />
                ) : (
                  <XCircle className="h-8 w-8 shrink-0 text-danger" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <p className="font-display text-3xl uppercase tracking-wide">{feedback.title}</p>
                  <p className="text-sm">{feedback.message}</p>
                  {feedback.holderName ? (
                    <p className="font-mono text-xs">
                      Pemegang: <strong>{feedback.holderName}</strong>
                    </p>
                  ) : null}
                  {feedback.seatInfo ? (
                    <p className="font-mono text-xs text-accent-lime">{feedback.seatInfo}</p>
                  ) : null}
                  {feedback.checkedInAt ? (
                    <p className="font-mono text-xs text-fg-muted">
                      Waktu Check-in: <strong>{feedback.checkedInAt}</strong>
                    </p>
                  ) : null}
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Camera Viewport */}
      <div className="border border-border bg-bg-elevated p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-fg">
            <QrCode className="h-4 w-4 text-accent-lime" aria-hidden="true" />
            KAMERA QR
          </span>
          {cameraActive ? (
            <Button type="button" variant="danger" size="sm" onClick={stopCamera}>
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              Matikan Kamera
            </Button>
          ) : (
            <Button type="button" variant="primary" size="sm" onClick={startCamera}>
              <Camera className="h-4 w-4" aria-hidden="true" />
              Aktifkan Kamera
            </Button>
          )}
        </div>

        <div
          id="pulse-qr-reader"
          className={`mt-4 overflow-hidden border border-border bg-bg ${
            cameraActive ? "min-h-64" : "flex min-h-36 items-center justify-center"
          }`}
        >
          {!cameraActive ? (
            <p className="px-4 text-center font-mono text-xs text-fg-muted">
              Tekan &ldquo;Aktifkan Kamera&rdquo; untuk memindai QR langsung di Chrome Android /
              Safari iOS.
            </p>
          ) : null}
        </div>

        {cameraError ? (
          <p className="mt-3 text-xs text-warning" role="status">
            {cameraError}
          </p>
        ) : null}
      </div>

      {/* Manual Token Verification Fallback */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verifyToken(manualToken);
        }}
        className="space-y-4 border border-border bg-bg-elevated p-5"
      >
        <Input
          label="Verifikasi Manual Token QR"
          hint="Tempel token HMAC bertanda tangan dari layar Tiket Saya jika kamera tidak tersedia."
          value={manualToken}
          onChange={(e) => setManualToken(e.target.value)}
          placeholder="base64url.base64url.signature"
        />
        <Button
          type="submit"
          variant="secondary"
          size="md"
          loading={checking}
          disabled={!manualToken.trim() || !selectedEventId}
          className="w-full"
        >
          Verifikasi & Check-in Tiket
        </Button>
      </form>
    </div>
  );
}

export default function AdminScannerPage() {
  return (
    <AdminShell allowedRoles={[ROLES.STAFF, ROLES.ADMIN]}>
      <ScannerContent />
    </AdminShell>
  );
}
