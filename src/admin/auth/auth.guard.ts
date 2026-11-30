import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jwtConstants } from './constants';
import { Request } from 'express';

@Injectable()
export class AuthGuard implements CanActivate {
    constructor(private jwtService: JwtService) { }
    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const token = this.extractTokenFromCookie(request);
        if (!token) {
            throw new UnauthorizedException();
        }
        let payload: any;
        try {
            payload = await this.jwtService.verifyAsync(
                token,
                { secret: jwtConstants.secret }
            );
        } catch {
            throw new UnauthorizedException();
        }
        if ((payload?.role || '').toLowerCase() !== 'admin') {
            throw new ForbiddenException('Admin privileges required');
        }
        request['user'] = payload;
        return true;
    }
    private extractTokenFromCookie(request: Request): string | undefined {
        const authHeader = request.headers?.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            return authHeader.substring(7);
        }
        return request.cookies?.access_token;
    }
}
