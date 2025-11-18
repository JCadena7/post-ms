import { Controller, ParseIntPipe } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { PostsService, UploadedFilePayload } from './posts.service';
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

  @MessagePattern('uploadPostFeaturedImage')
  uploadFeaturedImage(@Payload() payload: { postId: number; file: UploadedFilePayload }) {
    return this.postsService.uploadFeaturedImage(payload);
  }

  @MessagePattern('removePost')
  async remove(@Payload('id', ParseIntPipe) id: number) {
    const result = await this.postsService.remove(id);
    return { id, message: result.message };
  }

  // ==================== ENDPOINTS QUE USAN VISTAS ====================

  /**
   * Obtener posts completos con información del autor y estado
   * Usa la vista posts_completos
   */
  @MessagePattern('findPostsCompletos')
  findPostsCompletos(@Payload('limit') limit?: number) {
    return this.postsService.findPostsCompletos(limit ?? 20);
  }

  /**
   * Obtener posts populares (ordenados por popularity_score)
   * Usa la vista posts_populares
   */
  @MessagePattern('findPostsPopulares')
  findPostsPopulares(@Payload('limit') limit?: number) {
    return this.postsService.findPostsPopulares(limit ?? 10);
  }

  /**
   * Obtener posts en tendencia (últimos 7 días)
   * Usa la vista posts_trending
   */
  @MessagePattern('findPostsTrending')
  findPostsTrending(@Payload('limit') limit?: number) {
    return this.postsService.findPostsTrending(limit ?? 10);
  }

  /**
   * Obtener posts con engagement rate calculado
   * Usa la vista posts_recientes_engagement
   */
  @MessagePattern('findPostsConEngagement')
  findPostsConEngagement(@Payload('limit') limit?: number) {
    return this.postsService.findPostsConEngagement(limit ?? 20);
  }

  /**
   * Obtener posts sin comentarios
   * Usa la vista posts_sin_comentarios
   */
  @MessagePattern('findPostsSinComentarios')
  findPostsSinComentarios() {
    return this.postsService.findPostsSinComentarios();
  }

  /**
   * Obtener posts más compartidos
   * Usa la vista posts_mas_compartidos
   */
  @MessagePattern('findPostsMasCompartidos')
  findPostsMasCompartidos(@Payload('limit') limit?: number) {
    return this.postsService.findPostsMasCompartidos(limit ?? 10);
  }

  /**
   * Obtener borradores antiguos sin actualizar
   * Usa la vista posts_borradores_antiguos
   */
  @MessagePattern('findBorradoresAntiguos')
  findBorradoresAntiguos() {
    return this.postsService.findBorradoresAntiguos();
  }

  /**
   * Obtener estadísticas por mes
   * Usa la vista posts_por_mes
   */
  @MessagePattern('getEstadisticasPorMes')
  getEstadisticasPorMes(@Payload('meses') meses?: number) {
    return this.postsService.getEstadisticasPorMes(meses ?? 12);
  }

  /**
   * Obtener posts con mejor rendimiento por autor
   * Usa la vista posts_mejor_rendimiento_autor
   */
  @MessagePattern('findMejorRendimientoPorAutor')
  findMejorRendimientoPorAutor(@Payload() payload: { autorId: number; limit?: number }) {
    return this.postsService.findMejorRendimientoPorAutor(payload.autorId, payload.limit ?? 5);
  }

  /**
   * Obtener dashboard overview
   * Usa la vista dashboard_overview
   */
  @MessagePattern('getDashboardOverview')
  getDashboardOverview() {
    return this.postsService.getDashboardOverview();
  }

  // ==================== ENDPOINTS QUE USAN TRIGGERS ====================

  /**
   * Incrementar vista de un post
   * El trigger automáticamente actualiza el contador en la tabla posts
   */
  @MessagePattern('incrementarVista')
  async incrementarVista(@Payload() payload: { postId: number; userId?: number; ipAddress?: string }) {
    try {
      await this.postsService.incrementarVista(payload.postId, payload.userId, payload.ipAddress);
      return { success: true };
    } catch (error) {
      console.error('❌ Posts MS - incrementarVista error:', error);
      return { success: false, message: (error as Error)?.message ?? 'Error incrementando vista' };
    }
  }

  /**
   * Dar like a un post
   * Los triggers automáticamente:
   * - Actualizan el contador de likes en posts
   * - Actualizan user_stats del autor
   * - Envían notificación al autor
   * - Registran la actividad
   */
  @MessagePattern('darLike')
  darLike(@Payload() payload: { postId: number; userId: number }) {
    return this.postsService.darLike(payload.postId, payload.userId);
  }

  /**
   * Quitar like de un post
   * Los triggers automáticamente actualizan los contadores
   */
  @MessagePattern('quitarLike')
  quitarLike(@Payload() payload: { postId: number; userId: number }) {
    return this.postsService.quitarLike(payload.postId, payload.userId);
  }

  // ==================== ENDPOINTS PARA CATEGORÍAS ====================

  /**
   * Agregar categorías a un post existente
   * Usa la tabla posts_categorias (relación muchos a muchos)
   */
  @MessagePattern('addCategoriasToPost')
  addCategoriasToPost(@Payload() payload: { postId: number; categoriaIds: number[] }) {
    return this.postsService.addCategoriasToPost(payload.postId, payload.categoriaIds);
  }

  /**
   * Obtener categorías de un post
   */
  @MessagePattern('getPostCategorias')
  getPostCategorias(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.getPostCategorias(postId);
  }

  /**
   * Eliminar categorías de un post
   */
  @MessagePattern('removeCategoriasFromPost')
  removeCategorias(@Payload() payload: { postId: number; categoriaIds?: number[] }) {
    return this.postsService.removeCategorias(payload.postId, payload.categoriaIds);
  }

  // ==================== ENDPOINTS PARA KEYWORDS ====================

  /**
   * Agregar keywords existentes a un post
   */
  @MessagePattern('addKeywordsToPost')
  addKeywords(@Payload() payload: { postId: number; keywordIds: number[] }) {
    return this.postsService.addKeywords(payload.postId, payload.keywordIds);
  }

  /**
   * Crear nuevas keywords y asociarlas a un post
   */
  @MessagePattern('createAndAddKeywords')
  createAndAddKeywords(@Payload() payload: { postId: number; keywords: string[] }) {
    return this.postsService.createAndAddKeywords(payload.postId, payload.keywords);
  }

  /**
   * Obtener keywords de un post
   */
  @MessagePattern('getPostKeywords')
  getPostKeywords(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.getPostKeywords(postId);
  }

  /**
   * Eliminar keywords de un post
   */
  @MessagePattern('removeKeywordsFromPost')
  removeKeywords(@Payload() payload: { postId: number; keywordIds?: number[] }) {
    return this.postsService.removeKeywords(payload.postId, payload.keywordIds);
  }

  /**
   * Buscar o crear keyword por nombre
   */
  @MessagePattern('findOrCreateKeyword')
  findOrCreateKeyword(@Payload('keyword') keyword: string) {
    return this.postsService.findOrCreateKeyword(keyword);
  }

  /**
   * Obtener keywords más usadas
   * Usa la vista keywords_mas_usadas
   */
  @MessagePattern('getKeywordsMasUsadas')
  getKeywordsMasUsadas(@Payload('limit') limit?: number) {
    return this.postsService.getKeywordsMasUsadas(limit ?? 50);
  }

  // ==================== ENDPOINTS PARA SEO ====================

  /**
   * Crear información SEO para un post
   */
  @MessagePattern('createPostSeo')
  createPostSeo(@Payload() data: any) {
    return this.postsService.createPostSeo(data);
  }

  /**
   * Actualizar información SEO de un post
   */
  @MessagePattern('updatePostSeo')
  updatePostSeo(@Payload() payload: { postId: number; data: any }) {
    return this.postsService.updatePostSeo(payload.postId, payload.data);
  }

  /**
   * Obtener información SEO de un post
   */
  @MessagePattern('getPostSeo')
  getPostSeo(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.getPostSeo(postId);
  }

  /**
   * Eliminar información SEO de un post
   */
  @MessagePattern('deletePostSeo')
  deletePostSeo(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.deletePostSeo(postId);
  }

  // ==================== ENDPOINTS PARA EDITORIAL ====================

  /**
   * Crear información editorial para un post
   */
  @MessagePattern('createPostEditorial')
  createPostEditorial(@Payload() data: any) {
    return this.postsService.createPostEditorial(data);
  }

  /**
   * Actualizar información editorial de un post
   */
  @MessagePattern('updatePostEditorial')
  updatePostEditorial(@Payload() payload: { postId: number; data: any }) {
    return this.postsService.updatePostEditorial(payload.postId, payload.data);
  }

  /**
   * Obtener información editorial de un post
   */
  @MessagePattern('getPostEditorial')
  getPostEditorial(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.getPostEditorial(postId);
  }

  /**
   * Eliminar información editorial de un post
   */
  @MessagePattern('deletePostEditorial')
  deletePostEditorial(@Payload('postId', ParseIntPipe) postId: number) {
    return this.postsService.deletePostEditorial(postId);
  }
}
