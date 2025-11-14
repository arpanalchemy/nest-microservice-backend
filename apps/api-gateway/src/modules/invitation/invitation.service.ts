import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { addHours } from 'date-fns';
import {
  CreateInvitationDto,
  CreateBulkInvitationDto,
  UpdateInvitationDto, // Add this import
} from '@libs/dto/invitation/invitation.dto';
import { Invitation } from '@libs/entity/invitation.entity';
import { RbacService } from '../rbac/rbac.service';
import { CognitoService } from '../cognito/cognito.service';
import { EmailService } from '../utils/email.service';
import { UserService } from '../user/user.service';
import { applyPaginationSearchAndSort, formatListResponse } from '@libs/utils';
import { QueryOptions } from '@libs/interfaces/query-options-interface';

@Injectable()
export class InvitationService {
  constructor(
    @InjectRepository(Invitation, 'central_db')
    private invitationRepository: Repository<Invitation>,
    private emailService: EmailService,
    private userService: UserService,
  ) {}

  async createInvitation(
    createInvitationDto: CreateInvitationDto,
  ): Promise<{ message: string }> {
    // Ensure tenantId is provided
    if (!createInvitationDto.tenantId) {
      throw new BadRequestException('tenantId is required to invite a user.');
    }
    // Check if user already exists with this email
    const existingUsers = await this.userService.findUsersByEmail(createInvitationDto.email, createInvitationDto.tenantId);
    if (existingUsers && existingUsers.length > 0) {
      throw new BadRequestException('A user with this email already exists. Cannot invite again.');
    }

    // Check if invitation already exists and is not expired
    const existingInvitation = await this.invitationRepository.findOne({
      where: {
        email: createInvitationDto.email,
        isUsed: false,
        expiresAt: MoreThan(new Date()),
      },
    });

    if (existingInvitation) {
      throw new BadRequestException(
        'An active invitation already exists for this email',
      );
    }

    // Generate invitation token
    const token = uuidv4();
    const expiresAt = addHours(new Date(), 72);

    // Create invitation record
    const invitation = this.invitationRepository.create({
      ...createInvitationDto,
      token,
      expiresAt,
    });

    await this.invitationRepository.save(invitation);

    // Generate invitation link
    const frontendUrl = process.env.FRONTEND_URL;
    const invitationLink = `${frontendUrl}/signup?token=${token}&tenant_id=${createInvitationDto.tenantId}`;

    // Send invitation email
    await this.emailService.sendInvitationEmail({
      to: createInvitationDto.email,
      invitationLink,
      userName: createInvitationDto.name,
      role: createInvitationDto.role,
    });

    return {
      message: 'Invitation sent successfully',
    };
  }

  async validateInvitation(token: string): Promise<Invitation> {
    const invitation = await this.invitationRepository.findOne({
      where: {
        token,
        isUsed: false,
        expiresAt: MoreThan(new Date()),
      },
    });

    if (!invitation) {
      throw new BadRequestException("Invalid or expired link. If you've already signed up, please log in.");
      
    }

    return invitation;
  }

  async markInvitationAsUsed(token: string): Promise<void> {
    await this.invitationRepository.update({ token }, { isUsed: true });
  }

  async createBulkInvitations(
    createBulkInvitationDto: CreateBulkInvitationDto,
    tenantId: string,
    invitedById?: string
  ): Promise<{
    message: string;
    results: { email: string; status: string; message?: string }[];
  }> {
    const results = [];

    // Fetch inviter's name if invitedById is present
    let inviterName = 'unknown';
    try{
      if (invitedById) {
        const inviter = await this.userService.findOne(invitedById, tenantId);
        inviterName = inviter?.name || 'unknown';
      }
    }catch(err){
      inviterName ='unknown';
    }

    console.log('inviterName', inviterName)

    for (const invitationDto of createBulkInvitationDto.invitations) {
      try {
        const email = invitationDto.email.toLowerCase();
        // Check if user already exists with this email
        const existingUsers = await this.userService.findUsersByEmail(email, tenantId);
        if (existingUsers && existingUsers.length > 0) {
          results.push({
            email: email,
            status: 'failed',
            message: 'A user with this email already exists. Cannot invite again.',
          });
          continue;
        }
        // Check if invitation already exists and is not expired
        const existingInvitation = await this.invitationRepository.findOne({
          where: {
            email: invitationDto.email,
            isUsed: false,
            expiresAt: MoreThan(new Date()),
          },
        });

        if (existingInvitation) {
          results.push({
            email: email,
            status: 'failed',
            message: 'User already invited',
          });
          continue;
        }

        // Generate invitation token
        const token = uuidv4();
        const expiresAt = addHours(new Date(), 72);

        // Create invitation record
        const invitation = this.invitationRepository.create({
          ...invitationDto,
          email: email,
          token,
          expiresAt,
          tenantId,
          invitedById,
          inviterName
        });

        await this.invitationRepository.save(invitation);

        // Generate invitation link
        const frontendUrl = process.env.FRONTEND_URL;
        const invitationLink = `${frontendUrl}/register?token=${token}`;


        // // todo : Send invitation email
        await this.emailService.sendInvitationEmail({
          to: invitationDto.email,
          invitationLink: invitationLink,
          userName: invitationDto.name,
          role: invitationDto.role,
        });



        results.push({
          email: email,
          token,
          status: 'success',
          invitedBy: inviterName,
        });
      } catch (error) {
        results.push({
          email: invitationDto.email,
          status: 'failed',
          message: error.message,
        });
      }
    }

    return {
      message: 'Bulk invitation process completed',
      results,
    };
  }

  /**
   * Fetch all invitations for a tenant, including inviter's name
   */
  async getInvitationsByTenant(
    tenantId: string,
    queryOptions: QueryOptions = {}
  ){
    const { role, isUsed } = (queryOptions?.filters || {}) as { role?: string; isUsed?: "1" | "0" };
    const queryBuilder = this.invitationRepository
      .createQueryBuilder('invitation')
      .where('invitation.tenantId = :tenantId', { tenantId })
      // .andWhere('invitation.isUsed = :isUsed', { isUsed: false })
      .select([
        'invitation.id',
        'invitation.email',
        'invitation.name',
        'invitation.role',
        'invitation.createdAt',
        'invitation.inviterName',
      ]);

    // Add filter conditions if provided
    if (role) {
      const roles = role.split(',').map(r => r.trim());
      if (roles.length > 1) {
        queryBuilder.andWhere('invitation.role IN (:...roles)', { roles });
      } else {
        queryBuilder.andWhere('invitation.role = :role', { role: roles[0] });
      }
    }
    if (isUsed) {
      queryBuilder.andWhere('invitation.isUsed = :isUsed', { isUsed:  isUsed === '1' });
    }

    applyPaginationSearchAndSort(queryBuilder, {
     ...queryOptions,
     searchableFields: ['name', 'email'],
    });

    const [items, total] = await queryBuilder.getManyAndCount();
    return formatListResponse(
      items,
      total,
      queryOptions.page || 1,
      queryOptions.limit || total
    );
  }

  async updateInvitation(
    id: string,
    updateInvitationDto: UpdateInvitationDto,
    tenantId: string,
    invitedById: string,
  ): Promise<any> {
    const invitation = await this.invitationRepository.findOne({ where: { id, tenantId } });
    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.isUsed) {
      throw new BadRequestException('Invitation has already been accepted. Email cannot be changed.');
    }

    // If email is being changed
    if (updateInvitationDto.email && updateInvitationDto.email !== invitation.email) {
      // Soft delete the current invitation
      await this.invitationRepository.softDelete(invitation.id);
      // Re-invite with new email, same other details
      const bulkDto: CreateBulkInvitationDto = {
        invitations: [{
          email: updateInvitationDto.email,
          name: updateInvitationDto.name || invitation.name,
          role: (updateInvitationDto.role || invitation.role) as any,
          tenantId: invitation.tenantId,
        }],
        tenantId: invitation.tenantId,
      };
      const result = await this.createBulkInvitations(bulkDto, tenantId, invitedById);
      return { message: 'Invitation email updated and resent', result };
    }

    //  Only name or role is updated
    Object.assign(invitation, updateInvitationDto)
    await this.invitationRepository.save(invitation);
    return { message: 'Invitation updated' };
    
  }

  /**
   * Resend an invitation: delete the unused invitation by id, and send a new one with the same role and name.
   */
  async resendInvitation(
    id: string,
    tenantId: string,
    invitedById: string
  ): Promise<{
    message: string;
    results: { email: string; status: string; message?: string }[];
  }> {
    // Find the invitation by id and tenantId
    const existingInvitation = await this.invitationRepository.findOneBy(
      {id}
    );

    if (!existingInvitation || existingInvitation?.isUsed) {
      return {
        message: 'No active invitation found to resend',
        results: [{ email: '', status: 'failed', message: 'No active invitation found to resend' }],
      };
    }


    // Soft delete the old invitation
    await this.invitationRepository.softDelete(existingInvitation.id);

    // Prepare new invitation data
    const bulkDto: CreateBulkInvitationDto = {
      invitations: [{
        email: existingInvitation.email,
        name: existingInvitation.name,
        role: existingInvitation.role as any,
        tenantId: existingInvitation.tenantId,
      }],
      tenantId: existingInvitation.tenantId,
    };

    // Reuse bulk invitation method
    return this.createBulkInvitations(bulkDto, tenantId, invitedById);
  }
}
