import { IsEnum, IsOptional, IsString, MaxLength, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum VerificationType {
  IDENTITY = 'identity',
  TUTOR = 'tutor',
  RECRUITER = 'recruiter',
  TEACHER = 'teacher',
  FREELANCER = 'freelancer',
}

export enum VerificationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  IN_REVIEW = 'in_review',
}

export class ApproveVerificationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsEnum(VerificationType)
  type?: VerificationType;
}

export class RejectVerificationDto {
  @IsString()
  @MaxLength(2000)
  reason: string;

  @IsOptional()
  @IsEnum(VerificationType)
  type?: VerificationType;
}

export class VerificationFiltersDto {
  @IsOptional()
  @IsEnum(VerificationType)
  type?: VerificationType;

  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;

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
