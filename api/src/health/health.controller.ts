import { Controller, Get } from '@nestjs/common';

/**
 * Health check endpoint — exceção explícita do Artigo 6 (sem filtro client_id).
 * Retorna {"status":"ok"} para indicar que a API está no ar.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): { status: string; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
