import { BullModule } from '@nestjs/bullmq';
import { MiddlewareConsumer, Module, RequestMethod, type NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AppController } from './app.controller';
import { AchievementsModule } from './achievements/achievements.module';
import { AuthModule } from './auth/auth.module';
import { CommunityModule } from './community/community.module';
import { ChatModule } from './chat/chat.module';
import { RequestContextMiddleware } from './common/logger/request-context.middleware';
import { envValidationSchema } from './config/env.validation';
import { ExplorersModule } from './explorers/explorers.module';
import { FavoritesModule } from './favorites/favorites.module';
import { FamiliesModule } from './families/families.module';
import { FriendsModule } from './friends/friends.module';
import { MediaModule } from './media/media.module';
import { PrismaModule } from './prisma/prisma.module';
import { PlacesModule } from './places/places.module';
import { ProfilesModule } from './profiles/profiles.module';
import { RedisModule } from './redis/redis.module';
import { RecordsModule } from './records/records.module';
import { SeriesModule } from './series/series.module';
import { TasksModule } from './tasks/tasks.module';
import { TripsModule } from './trips/trips.module';
import { UsersModule } from './users/users.module';
import { TicketsModule } from './tickets/tickets.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envValidationSchema,
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redisUrl = new URL(configService.getOrThrow<string>('REDIS_URL'));

        return {
          connection: {
            host: redisUrl.hostname,
            port: Number(redisUrl.port || 6379),
            password: redisUrl.password || undefined,
            tls: redisUrl.protocol === 'rediss:' ? {} : undefined,
          },
        };
      },
    }),
    PrismaModule,
    RedisModule,
    UsersModule,
    AuthModule,
    FamiliesModule,
    ExplorersModule,
    PlacesModule,
    TasksModule,
    SeriesModule,
    TripsModule,
    RecordsModule,
    TicketsModule,
    AchievementsModule,
    FriendsModule,
    CommunityModule,
    FavoritesModule,
    ProfilesModule,
    ChatModule,
    MediaModule,
  ],
  controllers: [AppController],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware)
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
