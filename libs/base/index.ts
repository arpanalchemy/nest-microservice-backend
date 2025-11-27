/**
 * Base Module System
 * 
 * This module provides base classes and utilities for creating CRUD modules
 * in a NestJS microservice architecture.
 * 
 * Components:
 * - BaseService: Abstract service for microservices with multi-tenant support
 * - BaseGrpcController: Base gRPC controller for microservices
 * - BaseRestController: Base REST controller for API Gateway
 * - BaseApiGatewayService: Base service for API Gateway (gRPC client)
 * - BaseModuleHelper: Utilities for creating modules
 * - ModuleTemplateGenerator: Code generation templates
 */

export * from './base.service';
export * from './base-grpc.controller';
export * from './base-rest.controller';
export * from './base-api-gateway.service';
export * from './base-module.helper';

