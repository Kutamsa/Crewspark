import { IsEnum, IsOptional, IsString, IsArray } from 'class-validator';

export enum LiveKitRoomType {
  DM = 'dm',
  GROUP = 'group',
  MEET = 'meet',
}

export class CreateLiveKitRoomDto {
  @IsString()
  @IsOptional()
  conversationId?: string;

  @IsEnum(LiveKitRoomType)
  type: LiveKitRoomType;

  @IsArray()
  @IsOptional()
  participantIds?: string[];

  @IsOptional()
  isStarted?: boolean;
}

export class GetLiveKitTokenDto {
  @IsString()
  roomName: string;
}
