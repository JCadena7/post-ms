import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CreatePostDto } from './dto/create-post.dto';
import { FindPostsDto } from './dto/find-posts.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { POSTS_REPOSITORY } from './domain/tokens';
import type { PostsRepository } from './domain/posts.repository';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

export interface UploadedFilePayload {
  buffer: Buffer | Uint8Array | { data: number[] } | number[];
  mimetype?: string;
  originalname?: string;
}

@Injectable()
export class PostsService {
  constructor(
    @Inject(POSTS_REPOSITORY) private readonly repo: PostsRepository,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private toBuffer(input: UploadedFilePayload['buffer']): Buffer | null {
    if (!input) return null;
    if (Buffer.isBuffer(input)) return input;
    if (input instanceof Uint8Array) return Buffer.from(input);
    if (Array.isArray(input)) return Buffer.from(input);
    if (typeof (input as any)?.data !== 'undefined') {
      return Buffer.from((input as any).data);
    }
    return null;
  }

  async uploadFeaturedImage(payload: { postId: number; file: UploadedFilePayload }) {
    const { postId, file } = payload;
    const post = await this.repo.findById(postId);
    if (!post) {
      throw new NotFoundException('Post no encontrado');
    }

    const buffer = this.toBuffer(file?.buffer);
    if (!buffer) {
      throw new BadRequestException('Archivo inválido');
    }

    const secureUrl = await this.cloudinary.uploadImage(
      buffer,
      `posts/${postId}`,
      file?.originalname ?? `post-${postId}`,
    );

    await this.repo.update(postId, { imagen_destacada: secureUrl } as any);
    return this.repo.findById(postId);
  }

  async create(createPostDto: CreatePostDto) {
    const { 
      categoria_ids, 
      keyword_ids, 
      new_keywords, 
      meta_title,
      meta_description,
      focus_keyword,
      readabilityScore,
      reviewer_id,
      review_date,
      review_notes,
      ...data 
    } = createPostDto as any;
    
    // Crear el post (con o sin categorías)
    let post;
    if (Array.isArray(categoria_ids) && categoria_ids.length) {
      post = await this.repo.createWithCategorias(data, categoria_ids);
    } else {
      post = await this.repo.create(data);
    }

    // Agregar keywords existentes si se proporcionaron
    if (Array.isArray(keyword_ids) && keyword_ids.length) {
      await this.repo.addKeywords(post.id, keyword_ids);
    }

    // Crear y agregar nuevas keywords si se proporcionaron
    if (Array.isArray(new_keywords) && new_keywords.length) {
      await this.repo.createAndAddKeywords(post.id, new_keywords);
    }

    // Crear información SEO si se proporcionó
    if (meta_title || meta_description || focus_keyword || readabilityScore !== undefined) {
      await this.repo.createPostSeo({
        post_id: post.id,
        meta_title,
        meta_description,
        focus_keyword,
        readability_score: readabilityScore,
      });
    }

    // Crear información editorial si se proporcionó
    if (reviewer_id || review_date || review_notes) {
      await this.repo.createPostEditorial({
        post_id: post.id,
        reviewer_id,
        reviewed_at: review_date,
        review_notes,
      });
    }

    // Retornar el post completo con toda la información actualizada
    return this.repo.findById(post.id);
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
      return { 
        message: `El post con id ${id} no existe`, 
        deleted: false,
        id: id 
      };
    }
    
    await this.repo.remove(id);
    
    return { 
      message: `Post con id ${id} eliminado exitosamente`, 
      deleted: true,
      id: id 
    };
  }

  // ==================== MÉTODOS QUE USAN VISTAS ====================

  /**
   * Obtener posts completos con información del autor y estado
   * Usa la vista posts_completos
   */
  async findPostsCompletos(limit: number = 20) {
    return this.repo.findPostsCompletos(limit);
  }

  /**
   * Obtener posts populares ordenados por score de popularidad
   * Usa la vista posts_populares
   */
  async findPostsPopulares(limit: number = 10) {
    return this.repo.findPostsPopulares(limit);
  }

  /**
   * Obtener posts en tendencia (últimos 7 días)
   * Usa la vista posts_trending
   */
  async findPostsTrending(limit: number = 10) {
    return this.repo.findPostsTrending(limit);
  }

  /**
   * Obtener posts con engagement rate calculado
   * Usa la vista posts_recientes_engagement
   */
  async findPostsConEngagement(limit: number = 20) {
    return this.repo.findPostsConEngagement(limit);
  }

  /**
   * Obtener posts sin comentarios
   * Usa la vista posts_sin_comentarios
   */
  async findPostsSinComentarios() {
    return this.repo.findPostsSinComentarios();
  }

  /**
   * Obtener posts más compartidos
   * Usa la vista posts_mas_compartidos
   */
  async findPostsMasCompartidos(limit: number = 10) {
    return this.repo.findPostsMasCompartidos(limit);
  }

  /**
   * Obtener borradores antiguos sin actualizar
   * Usa la vista posts_borradores_antiguos
   */
  async findBorradoresAntiguos() {
    return this.repo.findBorradoresAntiguos();
  }

  /**
   * Obtener estadísticas por mes
   * Usa la vista posts_por_mes
   */
  async getEstadisticasPorMes(meses: number = 12) {
    return this.repo.getEstadisticasPorMes(meses);
  }

  /**
   * Obtener posts con mejor rendimiento por autor
   * Usa la vista posts_mejor_rendimiento_autor
   */
  async findMejorRendimientoPorAutor(autorId: number, limit: number = 5) {
    return this.repo.findMejorRendimientoPorAutor(autorId, limit);
  }

  /**
   * Incrementar vista de un post
   * El trigger automáticamente actualiza el contador
   */
  async incrementarVista(postId: number, userId?: number, ipAddress?: string) {
    return this.repo.incrementarVista(postId, userId, ipAddress);
  }

  /**
   * Dar like a un post
   * Los triggers automáticamente actualizan contadores y estadísticas
   */
  async darLike(postId: number, userId: number) {
    console.log('🔵 Service - darLike:', { postId, userId });
    try {
      const result = await this.repo.darLike(postId, userId);
      console.log('✅ Service - darLike success');
      return result;
    } catch (error) {
      console.error('❌ Service - darLike error:', error);
      throw error;
    }
  }

  /**
   * Quitar like de un post
   * Los triggers automáticamente actualizan contadores
   */
  async quitarLike(postId: number, userId: number) {
    console.log('🔴 Service - quitarLike:', { postId, userId });
    try {
      const result = await this.repo.quitarLike(postId, userId);
      console.log('✅ Service - quitarLike success');
      return result;
    } catch (error) {
      console.error('❌ Service - quitarLike error:', error);
      throw error;
    }
  }

  /**
   * Obtener dashboard overview
   * Usa la vista dashboard_overview
   */
  async getDashboardOverview() {
    return this.repo.getDashboardOverview();
  }

  // ==================== MÉTODOS PARA CATEGORÍAS ====================

  /**
   * Agregar categorías a un post existente
   */
  async addCategoriasToPost(postId: number, categoriaIds: number[]) {
    return this.repo.addCategorias({ post_id: postId, categoria_ids: categoriaIds });
  }

  /**
   * Obtener categorías de un post
   */
  async getPostCategorias(postId: number) {
    return this.repo.getPostCategorias(postId);
  }

  /**
   * Eliminar categorías de un post
   */
  async removeCategorias(postId: number, categoriaIds?: number[]) {
    return this.repo.removeCategorias(postId, categoriaIds);
  }

  // ==================== MÉTODOS PARA KEYWORDS ====================

  /**
   * Agregar keywords existentes a un post
   */
  async addKeywords(postId: number, keywordIds: number[]) {
    return this.repo.addKeywords(postId, keywordIds);
  }

  /**
   * Crear nuevas keywords y asociarlas a un post
   */
  async createAndAddKeywords(postId: number, keywords: string[]) {
    return this.repo.createAndAddKeywords(postId, keywords);
  }

  /**
   * Obtener keywords de un post
   */
  async getPostKeywords(postId: number) {
    return this.repo.getPostKeywords(postId);
  }

  /**
   * Eliminar keywords de un post
   */
  async removeKeywords(postId: number, keywordIds?: number[]) {
    return this.repo.removeKeywords(postId, keywordIds);
  }

  /**
   * Buscar o crear keyword por nombre
   */
  async findOrCreateKeyword(keyword: string) {
    return this.repo.findOrCreateKeyword(keyword);
  }

  /**
   * Obtener keywords más usadas
   */
  async getKeywordsMasUsadas(limit: number = 50) {
    return this.repo.getKeywordsMasUsadas(limit);
  }

  // ==================== MÉTODOS PARA SEO ====================

  /**
   * Crear información SEO para un post
   */
  async createPostSeo(data: any) {
    return this.repo.createPostSeo(data);
  }

  /**
   * Actualizar información SEO de un post
   */
  async updatePostSeo(postId: number, data: any) {
    return this.repo.updatePostSeo(postId, data);
  }

  /**
   * Obtener información SEO de un post
   */
  async getPostSeo(postId: number) {
    return this.repo.getPostSeo(postId);
  }

  /**
   * Eliminar información SEO de un post
   */
  async deletePostSeo(postId: number) {
    return this.repo.deletePostSeo(postId);
  }

  // ==================== MÉTODOS PARA EDITORIAL ====================

  /**
   * Crear información editorial para un post
   */
  async createPostEditorial(data: any) {
    return this.repo.createPostEditorial(data);
  }

  /**
   * Actualizar información editorial de un post
   */
  async updatePostEditorial(postId: number, data: any) {
    return this.repo.updatePostEditorial(postId, data);
  }

  /**
   * Obtener información editorial de un post
   */
  async getPostEditorial(postId: number) {
    return this.repo.getPostEditorial(postId);
  }

  /**
   * Eliminar información editorial de un post
   */
  async deletePostEditorial(postId: number) {
    return this.repo.deletePostEditorial(postId);
  }
}
