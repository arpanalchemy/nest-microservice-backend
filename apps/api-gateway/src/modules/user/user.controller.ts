import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Headers,
  Request,
  UseGuards,
  ForbiddenException,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { UserService } from './user.service';
import { CreateUserDto, UpdateUserDto, UpdateShowGuideDto } from '@libs/dto/users';
import { UserCountResponseDto, UserSearchResponseDto, CurrentUserResponseDto } from './user.dto';
import { Request as ExpressRequest } from 'express';
import { JwtGuard } from './../../guards/jwt/jwt.guard';
import { RolesGuard } from './../../guards/roles/roles.guard';
import { Public } from '../../decorators/public.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { StrictRateLimit, LenientRateLimit } from '@libs/decorators/rate-limit.decorator';


@UseGuards(JwtGuard, RolesGuard)
@ApiTags('users')
@Controller('users')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @ApiOperation({ summary: 'Get current logged-in user info' })
  @ApiResponse({ status: 200, description: 'Return current logged-in user info.', type: CurrentUserResponseDto })
  @UseGuards(JwtGuard)
  @Get('me')
  @LenientRateLimit(100, 60000) // 100 requests per minute
  async getCurrentUser(@Request() req: ExpressRequest): Promise<any> {
    const userInfo = req.user;
    // Update lastActivity timestamp
    if (userInfo.tenantId && userInfo.id) {
      try {
        await this.userService.update(userInfo.id, { lastActivity: new Date() }, userInfo.tenantId);
      } catch (e) {
        // Log but do not block user info return
        console.error('Failed to update lastActivity:', e);
      }
    }
    // If user has tenantId, get additional details from user service
    if (userInfo.tenantId && userInfo.id) {
      try {
        const userDetails = await this.userService.findOne(userInfo.id, userInfo.tenantId);
        console.log(userDetails)
        console.log(userInfo)
        return {
          ...userInfo,
          ...userDetails,
          // Ensure we don't override the authentication info
          id: userInfo.id,
          email: userInfo.email,
          role: userInfo.role,
          tenantId: userInfo.tenantId,
          cognitoUserId: userInfo.cognitoUserId,
          active: userInfo.active,
          showGuide: userDetails.showGuide
        };
      } catch (error) {
        // If we can't get user details, return basic info
        return userInfo;
      }
    }
    return userInfo;
  }


  @ApiOperation({ summary: 'Get users with name counts' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Return users with name counts.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Get('name-counts')
  @LenientRateLimit(50, 60000) // 50 requests per minute
  async findNameCounts(@Headers('x-tenant-id') tenantId: string) {
    return this.userService.findNameCounts(tenantId);
  }

  @ApiOperation({ summary: 'Create a new user' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 201, description: 'User successfully created.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Post()
  @StrictRateLimit(10, 60000) // 10 user creations per minute
  async create(
    @Body() createUserDto: CreateUserDto,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    return this.userService.create(createUserDto, tenantId);
  }

  @ApiOperation({ summary: 'Get all users' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Return all users.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Get()
  @LenientRateLimit(100, 60000) // 100 requests per minute
  async findAll(@Request() req: ExpressRequest, 
  @Query('page') page?: number,
  @Query('limit') limit?: number,
  @Query('search') search?: string,
  @Query('sortBy') sortBy?: string,
  @Query('role') role?: string,
  @Query('active') active?: string,
  @Query('authMethod') authMethod?: string,)
  {
    // Access the user
    return this.userService.findAll(req.user.tenantId, {
      page, limit, search, sortBy, filters: {
        role, active, authMethod
      }
    });
  }

  @ApiOperation({ summary: 'Get a user by id' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'Return the user.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'User or tenant not found.' })
  @Get(':id')
  @LenientRateLimit(100, 60000) // 100 requests per minute
  async findOne(
    @Param('id') id: string,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    return this.userService.findOne(id, tenantId);
  }

  @ApiOperation({ summary: 'Update show guide flag for current user' })
  @ApiResponse({ status: 200, description: 'Show guide flag updated successfully.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  @Patch('show-guide')
  @UseGuards(JwtGuard)
  @LenientRateLimit(50, 60000) // 50 requests per minute
  async updateShowGuide(
    @Body() updateShowGuideDto: UpdateShowGuideDto,
    @Request() req: ExpressRequest,
  ) {
    const userId = req.user.id;
    const tenantId = req.user.tenantId;
    await this.userService.update(userId, { showGuide: updateShowGuideDto.showGuide }, tenantId);
    return { message: 'Show guide flag updated successfully.' };
  }

  @ApiOperation({ summary: 'Update a user' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'User successfully updated.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  @ApiResponse({ status: 404, description: 'User or tenant not found.' })
  @Patch(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  @StrictRateLimit(20, 60000) // 20 updates per minute (admin only)
  async update(
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
    @Request() req: ExpressRequest,
  ) {
    // Prevent self-edit
    if (req.user?.id === id) throw new ForbiddenException('Admins cannot edit their own user record.')
    return this.userService.update(id, updateUserDto, req.user.tenantId);
  }

  @ApiOperation({ summary: 'Delete a user' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'User successfully deleted.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  @ApiResponse({ status: 404, description: 'User or tenant not found.' })
  @Delete(':id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async remove(
    @Param('id') id: string,
    @Request() req: ExpressRequest,
  ) {
    // Prevent self-delete
    if (req.user?.id === id) throw new ForbiddenException('Admins cannot delete their own user record.');
    return this.userService.remove(id, req.user.tenantId);
  }

  @ApiOperation({ summary: 'Get users by email' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({
    status: 200,
    description: 'Return users with matching email.',
    type: UserSearchResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Get('search/email/:email')
  async findUsersByEmail(
    @Param('email') email: string,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    return this.userService.findUsersByEmail(email, tenantId);
  }

  @ApiOperation({ summary: 'Get user count' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({
    status: 200,
    description: 'Return total user count.',
    type: UserCountResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'Tenant not found.' })
  @Get('count/total')
  async getUserCount(@Headers('x-tenant-id') tenantId: string) {
    const count = await this.userService.getUserCount(tenantId);
    return { count };
  }


  @ApiOperation({ summary: 'Toggle user active flag' })
  @ApiHeader({ name: 'x-tenant-id', required: true, description: 'Tenant ID' })
  @ApiResponse({ status: 200, description: 'User active flag toggled.' })
  @ApiResponse({ status: 400, description: 'Bad request.' })
  @ApiResponse({ status: 404, description: 'User or tenant not found.' })
  @Patch('toggle-active/:id')
  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  async toggleActive(
    @Param('id') id: string,
    @Request() req: ExpressRequest,
  ) {
    const tenantId = req.user.tenantId;
    await this.userService.toggleActive(id, tenantId);
    return { message: 'User active flag toggled successfully.' };
  }
}
