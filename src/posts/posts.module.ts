import { Module } from '@nestjs/common';
import { PostsService } from './posts.service';
import { PostsController } from './posts.controller';
import { POSTS_REPOSITORY } from './domain/tokens';
import { PostsPgRepository } from './infra/posts.pg.repository';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';

@Module({
  imports: [CloudinaryModule],
  controllers: [PostsController],
  providers: [
    PostsService,
    { provide: POSTS_REPOSITORY, useClass: PostsPgRepository },
  ],
})
export class PostsModule {}
