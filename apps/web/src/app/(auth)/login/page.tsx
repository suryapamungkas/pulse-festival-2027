"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "motion/react";
import { ArrowRight, Lock } from "lucide-react";
import { loginSchema, type LoginInput } from "@pulse/shared";
import { duration, ease } from "@/lib/motion-tokens";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const login = useAuthStore((s) => s.login);
  const pushToast = useToastStore((s) => s.push);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const user = await login(values);
      pushToast({
        variant: "success",
        title: `Selamat datang, ${user.name}`,
        description: "Sesi aman Anda telah aktif.",
      });
      router.push(redirect);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Gagal masuk.");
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
        <div className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-accent-lime">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          AUTENTIKASI AMAN
        </div>
        <h1 className="mt-2 font-display text-4xl uppercase tracking-wide text-fg">
          MASUK KE PULSE CINEMA
        </h1>
        <p className="mt-2 text-sm text-fg-muted">
          Masuk untuk memesan kursi studio 3D real-time, melihat tiket QR, atau mengakses panel
          operasional.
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
            autoComplete="current-password"
            required
            error={errors.password?.message}
            {...register("password")}
          />

          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Masuk Sekarang
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <p className="mt-6 border-t border-border pt-5 text-center text-sm text-fg-muted">
          Belum punya akun?{" "}
          <Link
            href={`/register${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`}
            className="font-mono text-xs font-bold uppercase tracking-wider text-accent-lime underline underline-offset-4"
          >
            Daftar di sini
          </Link>
        </p>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-[60dvh] items-center justify-center font-mono text-xs text-fg-muted">
          Memuat halaman masuk...
        </div>
      }
    >
      <LoginFormContent />
    </React.Suspense>
  );
}
