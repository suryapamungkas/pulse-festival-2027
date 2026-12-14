import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@pulse/shared";
import { CurrentUser, Public, type AuthenticatedUser } from "@/common/auth.decorators";
import { ZodValidationPipe } from "@/common/zod-validation.pipe";
import { getEnv, resolveCookieSameSite } from "@/infra/env";
import { AuthService, CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from "./auth.service";

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private setAuthCookies(
    res: Response,
    refreshToken: string,
    csrfToken: string,
    maxAgeMs: number,
  ): void {
    const env = getEnv();
    const sameSite = resolveCookieSameSite(env);
    const secure = env.NODE_ENV === "production" || sameSite === "none";
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure,
      sameSite,
      path: "/",
      maxAge: maxAgeMs,
    });
    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure,
      sameSite,
      path: "/",
      maxAge: maxAgeMs,
    });
  }

  private clearAuthCookies(res: Response): void {
    const env = getEnv();
    const sameSite = resolveCookieSameSite(env);
    const secure = env.NODE_ENV === "production" || sameSite === "none";
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/", sameSite, secure });
    res.clearCookie(CSRF_COOKIE_NAME, { path: "/", sameSite, secure });
  }

  @Public()
  @Post("auth/register")
  async register(
    @Body(new ZodValidationPipe(registerSchema)) input: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.register(input);
    this.setAuthCookies(res, issued.refreshToken, issued.csrfToken, issued.refreshMaxAgeMs);
    return issued.session;
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("auth/login")
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const issued = await this.authService.login(input);
    this.setAuthCookies(res, issued.refreshToken, issued.csrfToken, issued.refreshMaxAgeMs);
    return issued.session;
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("auth/refresh")
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const issued = await this.authService.refresh(rawRefresh);
    this.setAuthCookies(res, issued.refreshToken, issued.csrfToken, issued.refreshMaxAgeMs);
    return issued.session;
  }

  @HttpCode(HttpStatus.OK)
  @Post("auth/logout")
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await this.authService.logout(rawRefresh);
    this.clearAuthCookies(res);
    return result;
  }

  @Get("me")
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }
}
