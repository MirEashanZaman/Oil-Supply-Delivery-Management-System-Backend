import { Body, Controller, Post, UsePipes, UseInterceptors, UploadedFile, ValidationPipe, Res, BadRequestException, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { SupplierDTO, loginDTO } from '../supplier.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import * as express from 'express';
import * as bcrypt from 'bcrypt';
import { createSecureUploadOptions } from '../../common/upload-security';
import { RedisThrottlerGuard, RateLimit } from '../../redis/redis-throttler.guard';

@Controller('supplier/auth')
export class AuthController {
    constructor(private authService: AuthService) { }

    @Post('register')
    @UseGuards(RedisThrottlerGuard)
    @RateLimit({ limit: 5, ttlSeconds: 60, keyPrefix: 'brute_force_supplier_register' })
    @UseInterceptors(FileInterceptor('photo', createSecureUploadOptions('photo', 10 * 1024 * 1024)))
    @UsePipes(new ValidationPipe)
    async addUser(@Body() myobj: SupplierDTO, @UploadedFile() file: Express.Multer.File): Promise<any> {
        if (!file?.filename) {
            throw new BadRequestException('Photo is required during registration');
        }
        if (!myobj.password) {
            myobj.password = "";
        }
        const salt = await bcrypt.genSalt();
        const hashedpassword = await bcrypt.hash(myobj.password, salt);
        const supplier = myobj as SupplierDTO & { username?: string; filename?: string };
        supplier.username = supplier.userName;
        supplier.filename = file?.filename;
        supplier.password = hashedpassword;
        supplier.title = 'Supplier';
        return this.authService.signUp(supplier);
    }

    @Post('signIn')
    @UseGuards(RedisThrottlerGuard)
    @RateLimit({ limit: 10, ttlSeconds: 60, keyPrefix: 'brute_force_supplier_login' })
    async signIn(
        @Body() logindata: loginDTO,
        @Res({ passthrough: true }) res: express.Response,
    ) {
        const result = await this.authService.signIn(logindata);

        const isProd = process.env.NODE_ENV === 'production';
        res.cookie("access_token", result.access_token, {
            httpOnly: true,
            sameSite: isProd ? "none" : "lax",
            secure: isProd,
            path: "/",
            maxAge: 30 * 60 * 1000,
        });
        return { message: 'Login successful', access_token: result.access_token };
    }
}
