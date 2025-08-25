import { Inject, Injectable } from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { POSTS_REPOSITORY } from './domain/tokens';
import type { PostsRepository } from './domain/posts.repository';

@Injectable()
export class PostsService {
  constructor(
    @Inject(POSTS_REPOSITORY) private readonly repo: PostsRepository,
  ) {}

  create(createPostDto: CreatePostDto) {
    return this.repo.create({ ...createPostDto });
  }

  findAll() {
    return this.repo.findAll();
  }

  findOne(id: number) {
    return this.repo.findById(id);
  }

  update(id: number, updatePostDto: UpdatePostDto) {
    return this.repo.update(id, { ...updatePostDto });
  }

  remove(id: number) {
    return this.repo.remove(id);
  }
}
