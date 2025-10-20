import { IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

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
  og_image?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  focus_keyword?: string;

  @IsOptional()
  @IsString()
  schema_markup?: string;
}
