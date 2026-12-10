import { IsEnum, IsOptional, IsString, MaxLength, IsInt, Min, Max, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';

export class DisputeResolutionDto {
  @IsEnum(['release_to_freelancer', 'refund_client', 'split_escrow', 'request_more_evidence', 'escalate_case'])
  resolution: string;

  @IsString()
  @MaxLength(2000)
  comment: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  splitPercent?: number;
}

export class DisputeFiltersDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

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

export class DisputeMessageDto {
  @IsString()
  @MaxLength(2000)
  text: string;
}
