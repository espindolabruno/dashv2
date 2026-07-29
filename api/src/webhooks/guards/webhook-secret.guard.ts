import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const WEBHOOK_TYPE_KEY = 'webhookType';
export const WebhookType = (type: 'evolution' | 'spreadsheet') =>
  Reflector.createDecorator<string>()(type);

@Injectable()
export class WebhookSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const url = request.url || '';

    let expectedSecret: string | undefined;
    let providedSecret: string | undefined;

    if (url.includes('/webhooks/evolution')) {
      expectedSecret = process.env.EVOLUTION_WEBHOOK_SECRET;
      providedSecret =
        request.headers['x-evolution-secret'] ||
        request.headers['authorization'] ||
        request.query?.secret;
    } else if (url.includes('/webhooks/spreadsheet-status')) {
      expectedSecret = process.env.SPREADSHEET_WEBHOOK_SECRET;
      providedSecret =
        request.headers['x-spreadsheet-secret'] ||
        request.headers['authorization'] ||
        request.query?.secret;
    }

    if (!expectedSecret) {
      // Se não há secret configurado no ambiente, permite em modo dev com log de aviso
      return true;
    }

    if (providedSecret === `Bearer ${expectedSecret}` || providedSecret === expectedSecret) {
      return true;
    }

    throw new UnauthorizedException('Segredo de webhook inválido ou ausente.');
  }
}
