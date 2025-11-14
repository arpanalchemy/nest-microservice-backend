import {
  Controller,
  Post,
  Body,
  UseGuards,
  Get,
  Query,
  BadRequestException,
  Request,
  Param,
  Patch, // Added Param import
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { InvitationService } from './invitation.service';
import {
  CreateInvitationDto,
  CreateBulkInvitationDto,
  UpdateInvitationDto, // Add this import
} from '@libs/dto/invitation/invitation.dto';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { Roles } from '../../decorators/roles.decorator';
import { Request as ExpressRequest } from 'express';
import { StrictRateLimit, LenientRateLimit } from '@libs/decorators/rate-limit.decorator';

@ApiTags('invitations')
@Controller('invitations')
export class InvitationController {
  constructor(private readonly invitationService: InvitationService) {}


  @Post('bulk')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('super-admin', 'admin')
  @StrictRateLimit(5, 60000) // 5 bulk invitations per minute
  @ApiOperation({ summary: 'Create multiple user invitations (up to 5)' })
  @ApiResponse({
    status: 201,
    description: 'Bulk invitations processed successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request or too many invitations',
  })
  async createBulkInvitations(
    @Body() createBulkInvitationDto: CreateBulkInvitationDto,  @Request() req: ExpressRequest
  ) {
    let tenantId: string;

    if (req.user.role === 'super-admin') {
      // Super-admin can invite to any tenant, but tenantId must be provided
      if (!createBulkInvitationDto.tenantId) {
        throw new BadRequestException('tenantId is required for super-admin invitations');
      }
      tenantId = createBulkInvitationDto.tenantId;
    } else {
      // Regular admin users can only invite to their own tenant
      tenantId = req.user.tenantId;
      
      // Security check: Ensure the request doesn't try to invite to a different tenant
      if (createBulkInvitationDto.tenantId && createBulkInvitationDto.tenantId !== req.user.tenantId) {
        throw new BadRequestException('You can only invite users to your own tenant');
      }
    }
    
    return this.invitationService.createBulkInvitations(
      createBulkInvitationDto,
      tenantId,
      req.user.id
    );
  }

  @Post('resend/:id')
  @UseGuards(JwtGuard)
  @StrictRateLimit(10, 60000) // 10 resends per minute
  @ApiOperation({ summary: 'Resend an unused invitation for a given invitation id (admin only)' })
  @ApiResponse({ status: 200, description: 'Invitation resent or error message' })
  async resendInvitation(
    @Param('id') id: string,
    @Request() req: ExpressRequest,
  ) {
    if (!id) {
      throw new BadRequestException('Invitation id is required');
    }
    const tenantId = req.user.tenantId;
    const invitedById = req.user.id;
    return this.invitationService.resendInvitation(id, tenantId, invitedById);
  }

  @Get('validate')
  @LenientRateLimit(50, 60000) // 50 validations per minute
  @ApiOperation({ summary: 'Validate an invitation token' })
  @ApiResponse({ status: 200, description: 'Invitation is valid' })
  @ApiResponse({ status: 400, description: 'Invalid or expired invitation' })
  async validateInvitation(@Query('token') token: string) {
    if (!token) {
      throw new BadRequestException('Token is required');
    }
    return this.invitationService.validateInvitation(token);
  }

  @Get()
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin', 'read-only')
  @LenientRateLimit(100, 60000) // 100 requests per minute
  @ApiOperation({ summary: 'Get all invitations for the current tenant (Admin only)' })
  @ApiResponse({ status: 200, description: 'List of invitations' })
  async getInvitations(
    @Request() req: ExpressRequest,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('sortBy') sortBy?: string,
    @Query('role') role?: string,
    @Query('isUsed') isUsed?: string,
  ) {
    const tenantId = req.user.tenantId;
    return this.invitationService.getInvitationsByTenant(tenantId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      sortBy,
      filters: { role, isUsed}
    });
  }

  @Patch(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  @ApiOperation({ summary: 'Update an invitation (admin only)' })
  @ApiResponse({ status: 200, description: 'Invitation updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid request or invitation already accepted' })
  async updateInvitation(
    @Body() updateInvitationDto: UpdateInvitationDto,
    @Request() req: ExpressRequest,
    @Param('id') id: string,
  ) {
    return this.invitationService.updateInvitation(id, updateInvitationDto, req.user.tenantId, req.user.id,);
  }
}
