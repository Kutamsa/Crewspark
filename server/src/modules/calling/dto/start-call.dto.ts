import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { CallType } from '../schemas/call.schema.js';

export class StartCallDto {
  @IsString()
  @IsNotEmpty()
  conversationId: string;

  @IsEnum(CallType)
  type: CallType;
}
