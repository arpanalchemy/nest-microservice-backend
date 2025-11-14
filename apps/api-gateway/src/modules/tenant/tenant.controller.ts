import { Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { TenantService } from './tenant.service';
import { CreateTenantDto } from './tenant.dto';
import { Tenant } from './tenant.entity';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Roles } from '../../decorators/roles.decorator';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { StrictRateLimit, LenientRateLimit } from '@libs/decorators/rate-limit.decorator';

@ApiTags('tenants')
@Controller('tenants')
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  @ApiOperation({ summary: 'Create a new tenant' })
  @ApiResponse({ status: 201, description: 'Tenant successfully created.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 401, description: 'Unauthorized.' })
  @ApiResponse({ status: 403, description: 'Forbidden - Insufficient permissions.' })
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('super-admin')
  @Post()
  @StrictRateLimit(5, 60000) // 5 tenant creations per minute (super-admin only)
  async create(@Body() createTenantDto: CreateTenantDto): Promise<Tenant> {
    console.log('Request came to tenant controller...');
    try {
      return await this.tenantService.create(createTenantDto);
    } catch (error) {
      console.error('Tenant creation failed:', error);
      throw error;
    }
  }

  @ApiOperation({ summary: 'Get all tenants' })
  @ApiResponse({ status: 200, description: 'Return all tenants.' })
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('super-admin')
  @Get()
  @LenientRateLimit(100, 60000) // 100 requests per minute
  findAll(): Promise<Tenant[]> {
    return this.tenantService.findAll();
  }

  @ApiOperation({ summary: 'Get a tenant by id' })
  @ApiResponse({ status: 200, description: 'Return the tenant.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Get(':id')
  @LenientRateLimit(100, 60000) // 100 requests per minute
  findOne(@Param('id') id: string): Promise<Tenant | null> {
    return this.tenantService.findById(id);
  }
}
