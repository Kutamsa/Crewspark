import { Module, Global } from '@nestjs/common';
import { CloudinaryProvider } from './cloudinary.provider.js';
import { CloudinaryService } from './cloudinary.service.js';
import { MuxService } from './mux.service.js';
import { SpeechService } from './speech.service.js';

@Module({
  providers: [CloudinaryProvider, CloudinaryService, MuxService, SpeechService],
  exports: [CloudinaryProvider, CloudinaryService, MuxService, SpeechService],
})
export class StorageModule {}
