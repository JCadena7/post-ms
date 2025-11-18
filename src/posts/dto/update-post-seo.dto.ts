import { PartialType } from '@nestjs/mapped-types';
import { CreatePostSeoDto } from './create-post-seo.dto';

export class UpdatePostSeoDto extends PartialType(CreatePostSeoDto) {}
