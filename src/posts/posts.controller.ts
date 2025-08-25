import { Controller, ParseIntPipe } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';

@Controller()
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @MessagePattern('createPost')
  create(@Payload() createPostDto: CreatePostDto) {
    return this.postsService.create(createPostDto);
  }

  @MessagePattern('findAllPosts')
  findAll() {
    return this.postsService.findAll();
  }

  @MessagePattern('findOnePost')
  findOne(@Payload('id', ParseIntPipe) id: number) {
    return this.postsService.findOne(id);
  }

  @MessagePattern('updatePost')
  update(@Payload() updatePostDto: UpdatePostDto) {
    return this.postsService.update(updatePostDto.id, updatePostDto);
  }

  @MessagePattern('removePost')
  async remove(@Payload('id', ParseIntPipe) id: number) {
    const result = await this.postsService.remove(id);
    return { id, message: result.message };
  }
}
