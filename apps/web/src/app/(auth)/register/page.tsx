"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "motion/react";
import { ArrowRight, UserPlus } from "lucide-react";
import { registerSchema, type RegisterInput } from "@pulse/shared";
import { duration, ease } from "@/lib/motion-tokens";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const registerAccount = useAuthStore((s) => s.register);
  const pushToast = useToastStore((s) => s.push);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      const user = await registerAccount(values);
      pushToast({
        variant: "success",
        title: "Akun berhasil dibuat",
        description: `Halo ${user.name}, Anda sudah siap memilih kursi.`,
      });
      router.push(redirect);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Pendaftaran gagal.");
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: duration.base, ease: ease.outExpo }}
        className="border border-border bg-bg-elevated p-7 sm:p-8"
      >
        <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-accent-pink">
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          AKUN PENGUNJUNG BARU
        </div>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide text-fg">
          DAFTAR PULSE CINEMA
        </h1>
        <p className="mt-2 text-sm text-fg-muted">
          Buat akun untuk memesan kursi bioskop Studio 3D dan akses tiket QR check-in eksklusif.
        </p>

        {serverError ? (
          <div
            role="alert"
            className="mt-5 border border-danger/50 bg-danger/10 px-4 py-3 text-xs text-danger"
          >
            {serverError}
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
          <Input
            label="Nama Lengkap"
            type="text"
            autoComplete="name"
            hint="Nama akan ditampilkan pada kartu tiket Anda."
            required
            error={errors.name?.message}
            {...register("name")}
          />

          <Input
            label="Alamat Email"
            type="email"
            autoComplete="email"
            hint="Format: nama@domain.com"
            required
            error={errors.email?.message}
            {...register("email")}
          />

          <Input
            label="Kata Sandi"
            type="password"
            autoComplete="new-password"
            hint="Minimal 8 karakter dan hindari kata sandi umum."
            required
            minLength={8}
            error={errors.password?.message}
            {...register("password")}
          />

          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Buat Akun
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <p className="mt-6 border-t border-border pt-5 text-center text-sm text-fg-muted">
          Sudah punya akun?{" "}
          <Link
            href={`/login${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
            className="font-mono text-xs font-bold uppercase tracking-wider text-accent-lime underline underline-offset-4"
          >
            Masuk di sini
          </Link>
        </p>
      </motion.div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60dvh] items-center justify-center font-mono text-xs text-fg-muted">
          Memuat halaman pendaftaran...
        </div>
      }
    >
      <RegisterFormContent />
    </React.Suspense>
  );
}
