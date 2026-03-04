import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { __ } from '../../../common/helpers/translate.helper';

@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const key = req.headers['x-internal-key'] as string;
    const expected = this.configService.get<string>('jwt.internalApiKey');
    if (!key || key !== expected) {
      throw new UnauthorizedException(__('auth.invalidInternalKey'));
    }
    return true;
  }
}
