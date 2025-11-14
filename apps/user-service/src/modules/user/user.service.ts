import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { User } from '../../../../../libs/entity/user.entity';
import { CreateUserDto, UpdateUserDto } from '@libs/dto/users';
import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from '@libs/database/database.service';
import {
  ResourceInternalException,
  ResourceNotFoundException,
  GrpcBaseException,
} from '../../../../../libs/exceptions/grpc-base.exception';
import { applyPaginationSearchAndSort } from '@libs/utils';
import { QueryOptions } from '@libs/interfaces/query-options-interface';
import { formatListResponse, ErrorHandlerService } from '@libs/utils';

interface NameCountResult {
  name: string;
  count: string;
}

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  private readonly MODULE_NAME = 'user';

  constructor(private databaseService: DatabaseService, private errorHandler: ErrorHandlerService) {}

  async create(
    createUserDto: CreateUserDto,
    dbOptions: { tenantId: string; dbName: string },
  ): Promise<User> {
    try {
      this.logger.log(
        `Creating user with data: ${JSON.stringify(createUserDto)} for tenant: ${dbOptions.tenantId} ..........`,
      );
      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);
      const user = userRepository.create({
        ...createUserDto,
        ...(createUserDto.id ? { id: createUserDto.id } : {}),
      });
      const savedUser = await userRepository.save(user);
      this.logger.log(
        `User created successfully: ${JSON.stringify(savedUser)}`,
      );
      return savedUser;
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'create');
    }
  }

  async findAll(
    queryOptions: QueryOptions,
    dbOptions: { tenantId: string; dbName: string }
  ) {
    const { role, active, authMethod } = (queryOptions?.filters || {}) as { role: string; active: "1" | "0" | 'undefined'; authMethod: string };
    try {
      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);
      const queryBuilder = userRepository.createQueryBuilder('user');
      queryBuilder
        .select([
          'user.id',
          'user.email',
          'user.name',
          'user.role',
          'user.active',
          'user.lastActivity',
          'user.authMethod',
          'user.createdAt',
          'user.updatedAt',
          'invitedBy.id',
          'invitedBy.name',
        ])
        .leftJoin('user.invitedBy', 'invitedBy');

      // Add filter conditions if provided
      if (role && role !== 'undefined') {
        const roles = role.split(',').map(r => r.trim());
        if (roles.length > 1) {
          queryBuilder.andWhere('user.role IN (:...roles)', { roles });
        } else {
          queryBuilder.andWhere('user.role = :role', { role: roles[0] });
        }
      }
      if ( active && active !== 'undefined') {
        queryBuilder.andWhere('user.active = :active', { active: active === "1"});
      }
      if (authMethod && authMethod !== 'undefined') {
        const authMethods = authMethod.split(',').map(a => a.trim());
        if (authMethods.length > 1) {
          queryBuilder.andWhere('user.authMethod IN (:...authMethods)', { authMethods });
        } else {
          queryBuilder.andWhere('user.authMethod = :authMethod', { authMethod: authMethods[0] });
        }
      }

      if(['invitedBy:ASC', 'invitedBy:DESC'].includes(queryOptions.sortBy as string)){
        const sortOrder = queryOptions.sortBy?.split(':')[1] === 'ASC' ? 'ASC' : 'DESC'
        queryBuilder.addOrderBy(
          `invitedBy.name`, sortOrder
        );

       delete queryOptions.sortBy;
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
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'findAll');
    }
  }

  async findOne(
    id: string,
    dbOptions: { tenantId: string; dbName: string }
  ): Promise<any> {
    try {
      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);
      const user = await userRepository.findOne({
        where: { id },
        relations: ['invitedBy'],
        select: [
          'id',
          'email',
          'name',
          'role',
          'createdAt',
          'updatedAt',
          'lastActivity',
          'invitedBy',
          'active',
          'authMethod',
          'showGuide'
        ],
      });
      // if (!user) throw new ResourceNotFoundException('User', id, this.MODULE_NAME);
  
      return user;
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'findOne');
    }
  }

  async update(
    id: string,
    updateUserDto: UpdateUserDto,
    dbOptions: { tenantId: string; dbName: string }
  ): Promise<any> {
    try {
      const user = await this.findOne(id, dbOptions);
     
      const updatedUser = {
        ...user,
        ...updateUserDto,
        updatedAt: new Date(),
      };
      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);
      await userRepository.save({
        ...updatedUser,
      });
      return this.findOne(id, dbOptions);
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'update');
    }
  }

  async remove(
    id: string,
    dbOptions: { tenantId: string; dbName: string },
  ): Promise<void> {
    try {
      // check if the user exists or not
      const user = await this.findOne(id, dbOptions);

      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);

      // Only update email if not already prefixed
      let newEmail = user.email;
      if (!user.email.startsWith(`deleted-${id}-`)) {
        newEmail = `deleted-${id}-${user.email}`;
      }

      await userRepository.update(id, { 
        deletedAt: new Date(), 
        active: false, 
        email: newEmail 
      });
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'remove');
    }
  }

  async toggleActive(
    id: string,
    dbOptions: { tenantId: string; dbName: string }
  ): Promise<void> {
    try {
      const connection = await this.databaseService.getTenantConnection(
        dbOptions.tenantId,
        dbOptions.dbName,
      );
      const userRepository = connection.getRepository(User);
      const user = await userRepository.findOne({ where: { id } });
      if (!user) {
        throw new ResourceNotFoundException('User', id, this.MODULE_NAME);
      }
      user.active = !user.active;
      await userRepository.save(user);
    } catch (error) {
      throw this.errorHandler.handle(error, this.MODULE_NAME, 'toggleActive');
    }
  }
}
