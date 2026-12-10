import { IsEnum, IsOptional, IsString, MaxLength, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum ReportModerationAction {
  DISMISS = 'dismiss',
  REMOVE_CONTENT = 'remove_content',
  WARN_USER = 'warn_user',
  BAN_USER = 'ban_user',
  SUSPEND_GIG = 'suspend_gig',
  EDIT_REQUEST = 'edit_request',
  TAKEDOWN = 'takedown',
  FLAG_CONTENT = 'flag_content',
  ESCALATE = 'escalate',
}

export class ReportActionDto {
  @IsEnum(ReportModerationAction)
  action: ReportModerationAction;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class ReportFiltersDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  severity?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sort?: string = 'createdAt';

  @IsOptional()
  @IsString()
  order?: 'asc' | 'desc' = 'desc';
}
