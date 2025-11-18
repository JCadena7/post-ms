import { IsInt, IsOptional, IsString, IsDateString } from 'class-validator';

export class CreatePostEditorialDto {
  @IsInt()
  post_id: number;

  @IsOptional()
  @IsInt()
  reviewer_id?: number;

  @IsOptional()
  @IsDateString()
  reviewed_at?: string;

  @IsOptional()
  @IsString()
  review_notes?: string;

  @IsOptional()
  @IsInt()
  approved_by?: number;

  @IsOptional()
  @IsDateString()
  submitted_at?: string;

  @IsOptional()
  @IsString()
  editorial_status?: string;
}
