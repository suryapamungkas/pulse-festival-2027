"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { CinemaRoomDimensions } from "./cinema-geometry";
import { CINEMA_3D_COLORS } from "./cinema-palette";

export type ScreenMediaMode = "video" | "poster";

interface ScreenVideoProps {
  room: CinemaRoomDimensions;
  posterUrl: string;
  movieTitle: string;
  videoSrc?: string;
  enableVideo: boolean;
  isPaused: boolean;
  reducedMotion: boolean;
  lightsOn: boolean;
  onMediaModeChange?: (mode: ScreenMediaMode) => void;
}

const DEFAULT_CINEMA_VIDEO_SRC = "/videos/pulse-cinema-preview.mp4";

// Fallback procedural cinema slate texture so the screen is never blank while loading or offline
function createFallbackPosterTexture(movieTitle: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 402;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 960, 402);
  grad.addColorStop(0, "#0D0F1D");
  grad.addColorStop(0.5, "#1E1B4B");
  grad.addColorStop(1, "#111827");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 402);

  // Subtle neon accent beam
  const glow = ctx.createRadialGradient(480, 200, 12, 480, 200, 360);
  glow.addColorStop(0, "rgba(198, 255, 61, 0.28)");
  glow.addColorStop(0.5, "rgba(167, 139, 250, 0.16)");
  glow.addColorStop(1, "rgba(13, 15, 29, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 960, 402);

  ctx.strokeStyle = "rgba(198, 255, 61, 0.45)";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 912, 354);

  ctx.fillStyle = "#C6FF3D";
  ctx.font = "bold 20px monospace";
  ctx.textAlign = "center";
  ctx.fillText("PULSE CINEMA · 2.39:1 SCOPE", 480, 150);

  ctx.fillStyle = "#F8FAFC";
  ctx.font = "bold 44px sans-serif";
  ctx.fillText(movieTitle.toUpperCase().slice(0, 28), 480, 218);

  ctx.fillStyle = "#94A3B8";
  ctx.font = "18px monospace";
  ctx.fillText("PILIH KURSI FAVORIT ANDA", 480, 270);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * 2.39:1 Cinema Projection Screen (PRD Sections 7 & 10):
 * - Displays movie poster fallback immediately (plus procedural slate while poster loads).
 * - Plays original muted, looped, playsInline MP4 preview on High & Medium tiers.
 * - Immediately pauses video & halts demand-loop invalidation when tab is hidden, scrolled
 *   off-screen, reduced motion is preferred, or Low quality tier is active.
 */
export function ScreenVideo({
  room,
  posterUrl,
  movieTitle,
  videoSrc = DEFAULT_CINEMA_VIDEO_SRC,
  enableVideo,
  isPaused,
  reducedMotion,
  lightsOn,
  onMediaModeChange,
}: ScreenVideoProps) {
  const { invalidate } = useThree();
  const [posterTexture, setPosterTexture] = React.useState<THREE.Texture | null>(null);
  const [videoTexture, setVideoTexture] = React.useState<THREE.VideoTexture | null>(null);
  const [videoReady, setVideoReady] = React.useState(false);

  const videoRef = React.useRef<VideoWithFrameCallback | null>(null);
  const shouldPlayVideo = enableVideo && !reducedMotion && !isPaused;

  // 1. Immediate procedural slate + async movie poster load
  React.useEffect(() => {
    let cancelled = false;
    const fallbackTex = createFallbackPosterTexture(movieTitle);
    setPosterTexture(fallbackTex);
    invalidate();

    let loadedPoster: THREE.Texture | null = null;
    if (posterUrl) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin("anonymous");
      loader.load(
        posterUrl,
        (tex) => {
          if (cancelled) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          loadedPoster = tex;
          setPosterTexture(tex);
          invalidate();
        },
        undefined,
        () => {
          // Keep procedural fallback slate silently if poster fails to load
        },
      );
    }

    return () => {
      cancelled = true;
      fallbackTex.dispose();
      loadedPoster?.dispose();
    };
  }, [posterUrl, movieTitle, invalidate]);

  // 2. Defer video creation until video is enabled & motion is allowed (zero wasted bytes on Low tier)
  React.useEffect(() => {
    if (!enableVideo || reducedMotion) {
      setVideoReady(false);
      setVideoTexture(null);
      return;
    }

    let disposed = false;
    const video = document.createElement("video") as VideoWithFrameCallback;
    video.src = videoSrc;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.width = 960;
    video.height = 402;
    video.crossOrigin = "anonymous";
    videoRef.current = video;

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    const handleCanPlay = () => {
      if (disposed) return;
      setVideoTexture(tex);
      setVideoReady(true);
      invalidate();
    };

    const handleError = () => {
      if (disposed) return;
      setVideoReady(false);
      setVideoTexture(null);
      invalidate();
    };

    video.addEventListener("loadeddata", handleCanPlay);
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("error", handleError);
    video.load();

    return () => {
      disposed = true;
      video.removeEventListener("loadeddata", handleCanPlay);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("error", handleError);
      video.pause();
      video.removeAttribute("src");
      video.load();
      videoRef.current = null;
      tex.dispose();
      setVideoReady(false);
      setVideoTexture(null);
    };
  }, [enableVideo, reducedMotion, videoSrc, invalidate]);

  // 3. Synchronize playback & frameloop="demand" invalidation with visibility/tier/reduced-motion
  React.useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoReady || !shouldPlayVideo) {
      if (video && !video.paused) {
        video.pause();
      }
      onMediaModeChange?.("poster");
      invalidate();
      return;
    }

    let active = true;
    let rvfcHandle: number | null = null;
    let intervalId: number | null = null;

    const pumpFrame = () => {
      if (!active || video.paused) return;
      invalidate();
      if (video.requestVideoFrameCallback) {
        rvfcHandle = video.requestVideoFrameCallback(pumpFrame);
      }
    };

    video
      .play()
      .then(() => {
        if (!active) return;
        onMediaModeChange?.("video");
        invalidate();
        if (video.requestVideoFrameCallback) {
          rvfcHandle = video.requestVideoFrameCallback(pumpFrame);
        } else {
          intervalId = window.setInterval(() => {
            if (!video.paused) invalidate();
          }, 42); // ~24 fps cinema cadence
        }
      })
      .catch(() => {
        if (!active) return;
        // Autoplay policy blocked: stay cleanly on poster texture
        setVideoReady(false);
        onMediaModeChange?.("poster");
        invalidate();
      });

    return () => {
      active = false;
      if (rvfcHandle !== null && video.cancelVideoFrameCallback) {
        video.cancelVideoFrameCallback(rvfcHandle);
      }
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      video.pause();
    };
  }, [videoReady, shouldPlayVideo, invalidate, onMediaModeChange]);

  const activeMap = shouldPlayVideo && videoReady && videoTexture ? videoTexture : posterTexture;

  return (
    <mesh position={[0, room.screenCenterY, 0.08]}>
      <planeGeometry args={[room.screenWidth, room.screenHeight]} />
      <meshStandardMaterial
        map={activeMap ?? undefined}
        emissiveMap={activeMap ?? undefined}
        color={activeMap ? CINEMA_3D_COLORS.screenEmissiveWhite : CINEMA_3D_COLORS.screenSurface}
        emissive={
          activeMap ? CINEMA_3D_COLORS.screenEmissiveWhite : CINEMA_3D_COLORS.screenGlowTint
        }
        emissiveIntensity={lightsOn ? 0.92 : 1.18}
        roughness={0.55}
        metalness={0}
        toneMapped={false}
      />
    </mesh>
  );
}
