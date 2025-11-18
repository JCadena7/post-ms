import { PartialType } from '@nestjs/mapped-types';
import { CreatePostEditorialDto } from './create-post-editorial.dto';

export class UpdatePostEditorialDto extends PartialType(CreatePostEditorialDto) {}
