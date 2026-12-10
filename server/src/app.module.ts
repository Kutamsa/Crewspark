import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { InfrastructureModule } from './infrastructure/infrastructure.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SocketModule } from './modules/socket/socket.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { InviteModule } from './modules/invite/invite.module.js';
import { SeedModule } from './modules/seed/seed.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { ShortLinkModule } from './modules/short-link/short-link.module.js';
import { ConversationsModule } from './modules/conversations/conversations.module.js';
import { MessagesModule } from './modules/messages/messages.module.js';
import { CallingModule } from './modules/calling/calling.module.js';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { ResilientThrottlerStorage } from './infrastructure/redis/resilient-throttler.storage.js';
import { LoggingInterceptor } from './shared/interceptors/logging.interceptor.js';
import { TransformInterceptor } from './shared/interceptors/transform.interceptor.js';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter.js';
import { CleanupListener } from './shared/listeners/cleanup.listener.js';
import { CommunicationModule } from './modules/communication/communication.module.js';
import { QueuesModule } from './infrastructure/queues/queues.module.js';
import { BullModule } from '@nestjs/bullmq';
import { validate } from './config/env.validation.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { NotificationModule } from './modules/notification/notification.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { SchedulerModule } from './modules/scheduler/scheduler.module.js';
import { MeetingsModule } from './modules/meetings/meetings.module.js';
import { ActivityModule } from './modules/activity/activity.module.js';
import { E2eeModule } from './modules/e2ee/e2ee.module.js';
import { UploadModule } from './modules/upload/upload.module.js';
import { SupportTicketsModule } from './modules/support-tickets/support-tickets.module.js';
import { MonitorModule } from './modules/monitor/monitor.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { ProfileInsightsModule } from './modules/profile-insights/profile-insights.module.js';
import { RoleModule } from './modules/roles/role.module.js';
import { DoodleModule } from './modules/doodle/doodle.module.js';
import { VoiceModule } from './modules/voice/voice.module.js';
import { SocialModule } from './modules/social/social.module.js';
import { MainProfileModule } from './modules/main-profile/main-profile.module.js';

// ─── Freelance Core Domain Modules ──────────────────────────────
import { GigsModule } from './modules/gigs/gigs.module.js';
import { SavedGigsModule } from './modules/saved-gigs/saved-gigs.module.js';
import { OffersModule } from './modules/offers/offers.module.js';
import { FreelanceProjectsModule } from './modules/freelance-projects/freelance-projects.module.js';
import { ProposalsModule } from './modules/proposals/proposals.module.js';
import { FreelanceContractsModule } from './modules/freelance-contracts/freelance-contracts.module.js';
import { FreelanceOrdersModule } from './modules/freelance-orders/freelance-orders.module.js';
import { WorkroomModule } from './modules/freelance-workroom/workroom.module.js';
import { SellerProfilesModule } from './modules/seller-profiles/seller-profiles.module.js';
import { ClientProfilesModule } from './modules/client-profiles/client-profiles.module.js';
import { FreelancePublicProfileModule } from './modules/profiles/profiles.module.js';
import { FreelanceReviewsModule } from './modules/freelance-reviews/freelance-reviews.module.js';
import { FreelanceDisputesModule } from './modules/freelance-disputes/freelance-disputes.module.js';
import { FreelancePaymentsModule } from './modules/freelance-payments/freelance-payments.module.js';
import { FreelanceLedgerModule } from './modules/freelance-ledger/freelance-ledger.module.js';

function isRealRedisUrl(url: string | undefined): boolean {
  if (!url) return false;
  const clean = url.replace(/"/g, '').trim();
  if (!clean || clean === 'PLACEHOLDER') return false;
  return clean.startsWith('redis://') || clean.startsWith('rediss://');
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      validate,
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    ...(process.env.NODE_ENV !== 'production'
      ? [
        ServeStaticModule.forRoot({
          rootPath: join(process.cwd(), 'uploads'),
          serveRoot: '/uploads',
        }),
      ]
      : []),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const isProd = configService.get<string>('NODE_ENV') === 'production';
        const uri = isProd
          ? configService.get<string>('MONGODB_URI_PROD')
          : configService.get<string>('MONGODB_URI');

        const label = isProd ? '🔴 PRODUCTION' : '🟢 DEVELOPMENT';
        console.log(`🗄️  [Freelance DB] Connecting to ${label} MongoDB`);
        return {
          uri,
          maxPoolSize: 50,
          minPoolSize: 5,
          socketTimeoutMS: 45000,
          connectTimeoutMS: 15000,
          heartbeatFrequencyMS: 5000,
          serverSelectionTimeoutMS: 10000,
          bufferCommands: false,
          autoIndex: !isProd,
          retryWrites: isProd ? true : false,
        };
      },
      inject: [ConfigService],
    }),
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [ResilientThrottlerStorage],
      useFactory: (storage: ResilientThrottlerStorage) => ({
        throttlers: [
          {
            name: 'short',
            ttl: 1000,
            limit: 100,
          },
          {
            name: 'medium',
            ttl: 10000,
            limit: 500,
          },
          {
            name: 'long',
            ttl: 60000,
            limit: 2000,
          },
        ],
        storage,
      }),
    }),
    // Infrastructure & System Services
    InfrastructureModule,
    HealthModule,
    SocketModule,
    AuthModule,
    RoleModule,
    InviteModule,
    SeedModule,
    UsersModule,
    ShortLinkModule,
    AiModule,
    UploadModule,
    E2eeModule,
    ActivityModule,
    NotificationModule,
    NotificationsModule,
    SchedulerModule,
    SupportTicketsModule,
    MonitorModule,
    SearchModule,
    ProfileInsightsModule,
    DoodleModule,
    VoiceModule,
    SocialModule,
    MainProfileModule,

    // Real-Time Messaging & Calling
    ConversationsModule,
    MessagesModule,
    ChatModule,
    CallingModule,
    CommunicationModule,
    MeetingsModule,

    // Freelance Platform Lifecycle
    GigsModule,
    SavedGigsModule,
    OffersModule,
    FreelanceProjectsModule,
    ProposalsModule,
    FreelanceContractsModule,
    FreelanceOrdersModule,
    WorkroomModule,
    SellerProfilesModule,
    ClientProfilesModule,
    FreelancePublicProfileModule,
    FreelanceReviewsModule,
    FreelanceDisputesModule,
    FreelancePaymentsModule,
    FreelanceLedgerModule,

    // Redis Queues (BullMQ)
    ...(isRealRedisUrl(process.env.REDIS_URL) && process.env.REDIS_AVAILABLE === 'true'
      ? (() => {
        const u = new URL(process.env.REDIS_URL!.replace(/"/g, '').trim());
        return [
          BullModule.forRoot({
            connection: {
              host: u.hostname,
              port: Number(u.port) || 6379,
              password: decodeURIComponent(u.password),
              username: u.username || 'default',
              tls: u.protocol === 'rediss:' ? {} : undefined,
              maxRetriesPerRequest: null,
              enableOfflineQueue: false,
              connectTimeout: 3000,
              retryStrategy: () => null,
            },
          }),
        ];
      })()
      : []),
    QueuesModule,
  ],

  controllers: [AppController],
  providers: [
    AppService,
    CleanupListener,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
  ],
})
export class AppModule {}
