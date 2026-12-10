import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CloudinaryService } from '../../infrastructure/storage/cloudinary.service.js';
import { MuxService } from '../../infrastructure/storage/mux.service.js';

@Injectable()
export class CleanupListener {
  private readonly logger = new Logger(CleanupListener.name);

  constructor(
    private readonly cloudinaryService: CloudinaryService,
    private readonly muxService: MuxService,
  ) {}

  @OnEvent('user.deleted')
  async handleUserDeleted(payload: {
    userId: string;
    avatarUrl?: string;
    bannerUrl?: string;
  }) {
    this.logger.log(
      `Cleanup: User deleted, purging assets for ${payload.userId}`,
    );

    if (payload.avatarUrl) {
      const meta = this.cloudinaryService.parseUrl(payload.avatarUrl);
      if (meta) {
        await this.cloudinaryService
          .deleteFile(meta.public_id, meta.resource_type)
          .catch((err) =>
            this.logger.error(`Failed to delete avatar: ${err.message}`),
          );
      }
    }

    if (payload.bannerUrl) {
      const meta = this.cloudinaryService.parseUrl(payload.bannerUrl);
      if (meta) {
        await this.cloudinaryService
          .deleteFile(meta.public_id, meta.resource_type)
          .catch((err) =>
            this.logger.error(`Failed to delete banner: ${err.message}`),
          );
      }
    }
  }

  @OnEvent('gig.deleted')
  async handleGigDeleted(payload: { gigId: string; assets: string[] }) {
    this.logger.log(
      `Cleanup: Gig deleted, purging ${payload.assets.length} assets for ${payload.gigId}`,
    );

    // Parallelize deletions to avoid sequential network latency
    await Promise.all(
      payload.assets.map(async (assetUrl) => {
        const meta = this.cloudinaryService.parseUrl(assetUrl);
        if (meta) {
          return this.cloudinaryService
            .deleteFile(meta.public_id, meta.resource_type)
            .catch((err) =>
              this.logger.error(`Failed to delete gig asset: ${err.message}`),
            );
        }
      }),
    );
  }

  @OnEvent('course.deleted')
  async handleCourseDeleted(payload: {
    courseId: string;
    thumbnail?: string;
    muxAssetIds?: string[];
  }) {
    this.logger.log(
      `Cleanup: Course deleted, purging assets for ${payload.courseId}`,
    );

    const tasks: Promise<any>[] = [];

    if (payload.thumbnail) {
      const meta = this.cloudinaryService.parseUrl(payload.thumbnail);
      if (meta) {
        tasks.push(
          this.cloudinaryService
            .deleteFile(meta.public_id, meta.resource_type)
            .catch((err) =>
              this.logger.error(
                `Failed to delete course thumbnail: ${err.message}`,
              ),
            ),
        );
      }
    }

    if (payload.muxAssetIds) {
      for (const assetId of payload.muxAssetIds) {
        tasks.push(
          this.muxService
            .deleteAsset(assetId)
            .catch((err) =>
              this.logger.error(`Failed to delete Mux asset: ${err.message}`),
            ),
        );
      }
    }

    await Promise.all(tasks);
  }
}
