import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ERROR_CODES, type Role } from "@pulse/shared";
import { ApiException } from "./api-exception";
import { AuthenticatedUser, ROLES_KEY } from "./auth.decorators";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw new ApiException(
        ERROR_CODES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        "Autentikasi diperlukan.",
      );
    }

    if (!requiredRoles.includes(user.role)) {
      throw new ApiException(
        ERROR_CODES.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        "Peran akun Anda tidak memiliki izin untuk aksi ini.",
      );
    }

    return true;
  }
}
