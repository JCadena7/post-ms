import { IsInt, IsOptional, IsString, MaxLength, IsNumber } from 'class-validator';

export class CreatePostSeoDto {
  @IsInt()
  post_id: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  meta_title?: string;

  @IsOptional()
  @IsString()
  meta_description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  canonical_url?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  og_title?: string;

  @IsOptional()
  @IsString()
  og_description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  og_image?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  focus_keyword?: string;

  @IsOptional()
  @IsNumber()
  readability_score?: number;
}
