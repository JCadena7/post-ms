import { IsInt, IsOptional, IsString, IsDateString } from 'class-validator';

export class CreatePostEditorialDto {
  @IsInt()
  post_id: number;

  @IsOptional()
  @IsInt()
  reviewer_id?: number;

  @IsOptional()
  @IsDateString()
  review_date?: string;

  @IsOptional()
  @IsString()
  review_notes?: string;

  @IsOptional()
  @IsInt()
  editor_id?: number;

  @IsOptional()
  @IsDateString()
  edit_date?: string;

  @IsOptional()
  @IsString()
  edit_notes?: string;

  @IsOptional()
  @IsDateString()
  scheduled_date?: string;

  @IsOptional()
  @IsInt()
  priority?: number;
}
