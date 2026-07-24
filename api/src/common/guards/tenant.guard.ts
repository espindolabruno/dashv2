import {
  CanActivate,
  ExecutionContext,
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

export const IS_TENANT_EXEMPT_KEY = 'isTenantExempt';

/**
 * TenantGuard — Aplica o Artigo 6 da Constituição.
 * Garante que todo endpoint de negócio possua um clientId válido fornecido
 * na query ('?clientId=...'), no parâmetro de rota ou no header 'X-Client-ID'.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const isExempt = this.reflector.getAllAndOverride<boolean>(IS_TENANT_EXEMPT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic || isExempt) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const clientId =
      request.query?.clientId ||
      request.params?.clientId ||
      request.headers['x-client-id'];

    if (!clientId || typeof clientId !== 'string' || clientId.trim() === '') {
      throw new BadRequestException(
        'Artigo 6 Violado: clientId é obrigatório em requisições de negócio.',
      );
    }

    request.clientId = clientId.trim();
    return true;
  }
}
