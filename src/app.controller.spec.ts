import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { XssSanitizerMiddleware } from './common/xss-sanitizer.middleware';
import { sendSafeUploadedImage } from './common/upload-security';
import { AuthGuard as AdminAuthGuard } from './admin/auth/auth.guard';

describe('AppController', () => {
  let app: TestingModule;

  beforeAll(async () => {
    app = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();
  });

  describe('getHello', () => {
    it('should return "Hello World!"', () => {
      const appController = app.get(AppController);
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('getHealth', () => {
    it('should return health status payload with service name, ISO timestamp, and uptime', () => {
      const appController = app.get(AppController);
      const health = appController.getHealth();
      expect(health).toBeDefined();
      expect(health.status).toBe('ok');
      expect(health.service).toBe('oil-supply-delivery-management-system-backend');
      expect(typeof health.timestamp).toBe('string');
      expect(Number.isNaN(Date.parse(health.timestamp))).toBe(false);
      expect(typeof health.uptime).toBe('number');
      expect(health.uptime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Security Controls Regression', () => {
    it('should strip XSS script tags and inline event handlers via XssSanitizerMiddleware', () => {
      const middleware = new XssSanitizerMiddleware();
      const req: any = {
        body: {
          comment: '<script>alert("xss")</script> Safe Delivery Note <img src=x onerror="steal()">',
          nested: { url: 'javascript:alert(1)' },
        },
        query: { search: '<b>Fuel</b>' },
        params: {},
      };
      const next = jest.fn();
      middleware.use(req, {} as any, next);

      expect(next).toHaveBeenCalled();
      expect(req.body.comment).not.toContain('<script>');
      expect(req.body.comment).not.toContain('onerror=');
      expect(req.body.comment).toContain('Safe Delivery Note');
      expect(req.body.nested.url).not.toContain('javascript:');
      expect(req.query.search).toBe('Fuel');
    });

    it('should prevent path traversal and return 404 for non-existent files in sendSafeUploadedImage', () => {
      const statusMock = jest.fn().mockReturnThis();
      const jsonMock = jest.fn().mockReturnThis();
      const res: any = { status: statusMock, json: jsonMock, sendFile: jest.fn() };

      sendSafeUploadedImage('../../etc/passwd', res);
      expect(statusMock).toHaveBeenCalledWith(404);
      expect(res.sendFile).not.toHaveBeenCalled();
    });

    it('should enforce admin role in AdminAuthGuard and reject non-admin JWTs with ForbiddenException', async () => {
      const mockJwtService: any = {
        verifyAsync: jest.fn().mockResolvedValue({ sub: 10, email: 'cust@example.com', role: 'Customer' }),
      };
      const guard = new AdminAuthGuard(mockJwtService);
      const mockContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({
            headers: { authorization: 'Bearer valid_customer_token' },
          }),
        }),
      };

      await expect(guard.canActivate(mockContext)).rejects.toThrow(ForbiddenException);

      mockJwtService.verifyAsync.mockResolvedValueOnce({ sub: 1, email: 'admin@example.com', role: 'Admin' });
      await expect(guard.canActivate(mockContext)).resolves.toBe(true);

      const unauthContext: any = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: {} }),
        }),
      };
      await expect(guard.canActivate(unauthContext)).rejects.toThrow(UnauthorizedException);
    });
  });
});
