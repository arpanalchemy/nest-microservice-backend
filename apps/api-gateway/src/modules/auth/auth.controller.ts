import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  ValidationPipe,
  UsePipes,
  UseInterceptors,
  Res,
  Req,
  Get,
  Query,
  NotFoundException,
  GoneException,
  UseGuards,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { StrictRateLimit } from '@libs/decorators/rate-limit.decorator';
import {
  SignUpDto,
  ConfirmSignUpDto,
  SignInDto,
  SetupMFADto,
  VerifyMFASetupDto,
  VerifyMFADto,
  GlobalSignOutDto,
  RefreshTokenDto,
  InitiateMfaSetupDto,
  ChangePasswordDto,
  VerifyPasswordDto,
  ResetMfaDto,
} from './dto/auth-dto';
import { AuthService } from './auth.service';
import { Response, Request } from 'express';
import { AccessTokenService } from '../utils/access-token.service';
import { JwtGuard } from '../../guards/jwt/jwt.guard';
import { console } from 'inspector';
import { RolesGuard } from '../../guards/roles/roles.guard';
import { Roles } from '../../decorators/roles.decorator';

@Controller('auth')
// @UsePipes(new ValidationPipe({
//   whitelist: true,
//   forbidNonWhitelisted: true,
//   transform: true,
//   validateCustomDecorators: true
// }))
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly accessTokenService: AccessTokenService
  ) {}

  @Post('signup')
  @StrictRateLimit(3, 60000) // 3 signups per minute
  async signUp(@Body() signUpDto: SignUpDto) {
    return this.authService.signUp(
      signUpDto.password,
      signUpDto.invitationToken,
    );
  }

  @Post('signin')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit(5, 60000) // 5 login attempts per minute
  async signIn(@Body() signInDto: SignInDto) {
    return this.authService.signIn(signInDto.email, signInDto.password, signInDto.tenantId);
  }

  @Post('verify-mfa-setup')
  @HttpCode(HttpStatus.OK)
  async verifyMFASetup(@Body() verifyMFASetupDto: VerifyMFASetupDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.verifyMFASetup(
      verifyMFASetupDto.session,
      verifyMFASetupDto.totpCode,
      verifyMFASetupDto.email,
      verifyMFASetupDto.tenantId,
    );
    if (result && typeof result === 'object' && 'accessToken' in result && result.accessToken) {
      res.cookie('accessToken', result.accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      delete result.accessToken;
    }
    if (result && typeof result === 'object' && 'refreshToken' in result && result.refreshToken) {
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      delete result.refreshToken;
    }
    if (verifyMFASetupDto.tenantId) {
      res.cookie('tenantId', verifyMFASetupDto.tenantId, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
    }
    return result;
  }

  @Post('verify-mfa')
  @HttpCode(HttpStatus.OK)
  async verifyMFA(@Body() verifyMFADto: VerifyMFADto, @Res({ passthrough: true }) res: Response) {
    const result = await this.authService.verifyMFA(
      verifyMFADto.session,
      verifyMFADto.totpCode,
      verifyMFADto.email,
      verifyMFADto.tenantId,
    );
    if (result && typeof result === 'object' && 'accessToken' in result && result.accessToken) {
      res.cookie('accessToken', result.accessToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      delete result.accessToken;
    }
    if (result && typeof result === 'object' && 'refreshToken' in result && result.refreshToken) {
      res.cookie('refreshToken', result.refreshToken, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
      delete result.refreshToken;
    }
    if (verifyMFADto.tenantId) {
      res.cookie('tenantId', verifyMFADto.tenantId, {
        httpOnly: true,
        secure: true,
        sameSite: 'none',
      });
    }
    return result;
  }

  @Post('initiate-mfa-setup')
  @HttpCode(HttpStatus.OK)
  async initiateMfaSetup(@Body() initiateMfaSetupDto: InitiateMfaSetupDto) {
    return this.authService.initiateMfaSetup(
      initiateMfaSetupDto.email,
      initiateMfaSetupDto.password,
      initiateMfaSetupDto.tenantId,
    );
  }

  @Post('global-signout')
  @HttpCode(HttpStatus.OK)
  async globalSignOut(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // Get accessToken from cookies instead of request body
    const accessToken = req.cookies?.accessToken;
    const tenantId = req.cookies?.tenantId
    
    if (!accessToken) {
      throw new ForbiddenException('Access token not found in cookies');
    }

    if (!tenantId) {
      throw new ForbiddenException('Tenant ID not found in cookies');
    }

    try {
      const result = await this.authService.globalSignOut(accessToken, tenantId);
      
      // Clear all authentication cookies
      res.clearCookie('accessToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('idToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('refreshToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('tenantId', { httpOnly: true, secure: true, sameSite: 'none' });
      
      return {
        status: 'success',
        message: (result as any).message || 'Successfully signed out',
        ...result
      };
    } catch (error) {
      // Even if signout fails, clear the cookies
      res.clearCookie('accessToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('idToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('refreshToken', { httpOnly: true, secure: true, sameSite: 'none' });
      res.clearCookie('tenantId', { httpOnly: true, secure: true, sameSite: 'none' });
      
      throw error;
    }
  }

  @Post('refresh-token')
  async refreshToken(@Res({ passthrough: true }) res: Response, @Req() req: Request) {
    // Get tokens and tenantId from cookies
    const refreshToken = req.cookies?.refreshToken;
    const tenantId = req.cookies?.tenantId;
    console.log('refreshToken ----->', refreshToken, tenantId)
    const result = await this.authService.refreshToken(refreshToken, tenantId);

    if (result && typeof result === 'object' && 'AuthenticationResult' in result && result.AuthenticationResult) {
      const { AccessToken, RefreshToken } = result.AuthenticationResult;
      if (AccessToken) {
        res.cookie('accessToken', AccessToken, {
          httpOnly: true,
          secure: true,
          sameSite: 'none',
        });
      }
      if (RefreshToken) {
        res.cookie('refreshToken', RefreshToken, {
          httpOnly: true,
          secure: true,
          sameSite: 'none',
        });
      }
      if (tenantId) {
        res.cookie('tenantId', tenantId, {
          httpOnly: true,
          secure: true,
          sameSite: 'none',
        });
      }
      if (AccessToken) delete result.AuthenticationResult.AccessToken;
      if (RefreshToken) delete result.AuthenticationResult.RefreshToken;
    }
    return result;
  }

  @UseGuards(JwtGuard)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() changePasswordDto: ChangePasswordDto,
    @Req() req: Request
  ) {
    const accessToken = req.cookies?.accessToken; // or whatever your cookie name is
    return this.authService.changePassword(changePasswordDto, req.user.tenantId, accessToken);
  }

  @UseGuards(JwtGuard)
  @Post('verify-password')
  @HttpCode(HttpStatus.OK)
  async verifyPassword(@Body() verifyPasswordDto: VerifyPasswordDto,  @Req() req: Request) {
    await this.authService.verifyPassword(
      verifyPasswordDto.email,
      verifyPasswordDto.password,
      req.user.tenantId,
    );
    return {  valid: true };
  }

  @UseGuards(JwtGuard, RolesGuard)
  @Roles('admin')
  @Post('reset-mfa')
  @HttpCode(HttpStatus.OK)
  async resetMfa(
    @Body() resetMfaDto: ResetMfaDto,
    @Req() req: Request
  ) {
    const adminUser = req.user;
    
    // Validate that the admin is not trying to reset their own MFA
    if (adminUser.id === resetMfaDto.targetUserId) {
      throw new ForbiddenException('Cannot reset your own MFA');
    }

    try {
      return await this.authService.resetUserMfa(
        adminUser.id,
        resetMfaDto.targetUserId,
        resetMfaDto.tenantId,
        adminUser.tenantId
      );
    } catch (error) {
      if (error instanceof ForbiddenException || error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to reset MFA');
    }
  }
}
