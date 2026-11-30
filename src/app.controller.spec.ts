import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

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
});
