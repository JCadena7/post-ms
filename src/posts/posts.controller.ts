import { Controller, ParseIntPipe } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { PostsService } from './posts.service';
import { CreatePostDto } from './dto/create-post.dto';
import { FindPostsDto } from './dto/find-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';

@Controller()
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @MessagePattern('createPost')
  create(@Payload() createPostDto: CreatePostDto) {
    return this.postsService.create(createPostDto);
  }

  @MessagePattern('findAllPosts')
  findAll(@Payload() dto?: FindPostsDto) {
    if (dto && (dto.paginate !== undefined || dto.page !== undefined || dto.limit !== undefined || dto.usuario_id !== undefined || dto.estado_id !== undefined || (dto.categoria_ids && dto.categoria_ids.length))) {
      return this.postsService.findMany(dto);
    }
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
