import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { AppController } from '../src/app.controller';

describe('AppController', () => {
  it('returns a health payload', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: jest.fn().mockReturnValue('test'),
          },
        },
      ],
    }).compile();

    const controller = moduleRef.get(AppController);
    expect(controller.health()).toEqual({ status: 'ok', environment: 'test' });
  });
});
