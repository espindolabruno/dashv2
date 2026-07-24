import { Controller, Get, Param, Post, SetMetadata } from '@nestjs/common';
import { ClientsService } from './clients.service';
import { IS_TENANT_EXEMPT_KEY } from '../common/guards/tenant.guard';

@Controller('clients')
@SetMetadata(IS_TENANT_EXEMPT_KEY, true) // GET /clients is exempt from TenantGuard (sidebar requirement)
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  async findAll() {
    return this.clientsService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.clientsService.findOne(id);
  }

  @Post('sync')
  async syncFromDrive() {
    return this.clientsService.syncClientsFromDrive();
  }
}
