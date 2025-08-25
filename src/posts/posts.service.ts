import { Inject, Injectable } from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { FindPostsDto } from './dto/find-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { POSTS_REPOSITORY } from './domain/tokens';
import type { PostsRepository } from './domain/posts.repository';

@Injectable()
export class PostsService {
  constructor(
    @Inject(POSTS_REPOSITORY) private readonly repo: PostsRepository,
  ) {}

  create(createPostDto: CreatePostDto) {
    const { categoria_ids, ...data } = createPostDto as any;
    if (Array.isArray(categoria_ids) && categoria_ids.length) {
      return this.repo.createWithCategorias(data, categoria_ids);
    }
    return this.repo.create(data);
  }

  findAll() {
    return this.repo.findAll();
  }

  findMany(dto?: FindPostsDto) {
    const input = {
      paginate: dto?.paginate,
      page: dto?.page,
      limit: dto?.limit,
      usuario_id: dto?.usuario_id,
      estado_id: dto?.estado_id,
      categoria_ids: dto?.categoria_ids,
    };
    return this.repo.findMany(input as any);
  }

  findOne(id: number) {
    return this.repo.findById(id);
  }

  update(id: number, updatePostDto: UpdatePostDto) {
    return this.repo.update(id, { ...updatePostDto });
  }

  async remove(id: number) {
    const exists = await this.repo.findById(id);
    console.log("exists", exists);
    
    if (!exists) {
      // console.log(`El post con id ${id} no existe`);
      return { 
        message: `El post con id ${id} no existe`, 
        deleted: false,
        id: id 
      };
    }
    
    await this.repo.remove(id);
    
    // ✅ Retornar confirmación de eliminación exitosa
    return { 
      message: `Post con id ${id} eliminado exitosamente`, 
      deleted: true,
      id: id 
    };
  }
}
