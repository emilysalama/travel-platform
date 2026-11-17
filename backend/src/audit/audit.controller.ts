import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Role } from '../common/enums';
import { Roles } from '../auth/decorators';
import { AuditService } from './audit.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

@ApiTags('audit')
@ApiCookieAuth()
@Roles(Role.ADMIN)
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'List admin audit entries (GEN-07)' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; page size is 10' })
  @ApiOkResponse({ description: 'Audit entries ordered newest first, with pagination metadata' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  @ApiForbiddenResponse({ description: 'Admin role is required' })
  async list(@Query() query: QueryAuditLogsDto) {
    return this.auditService.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'View one admin audit entry (GEN-07)' })
  @ApiParam({ name: 'id', description: 'Audit entry ObjectId' })
  @ApiOkResponse({ description: 'Audit entry details' })
  @ApiNotFoundResponse({ description: 'Audit entry not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  @ApiForbiddenResponse({ description: 'Admin role is required' })
  async getEntry(@Param('id') id: string) {
    return this.auditService.getEntry(id);
  }
}
