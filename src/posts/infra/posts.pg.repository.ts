import { Inject, Injectable } from '@nestjs/common';
import { PG_DB } from '../../database/tokens';
import type { DB } from '../../database/pg';
import { PostsRepository, CreatePostInput, UpdatePostInput, AddCategoriasPostInput, CreateRevisionPostInput, FindPostsInput, FindPostsResult } from '../domain/posts.repository';
import { Post } from '../domain/post';

@Injectable()
export class PostsPgRepository implements PostsRepository {
  constructor(@Inject(PG_DB) private readonly db: DB) {}

  /**
   * Crear post - Los triggers automáticamente:
   * - Generan el slug si no se proporciona (trigger_generate_post_slug)
   * - Calculan el tiempo de lectura (trigger_calculate_read_time)
   * - Actualizan user_stats (trigger_update_user_stats_on_post_create)
   * - Registran la actividad (trigger_log_post_created_activity)
   */
  async create(data: CreatePostInput): Promise<Post> {
    const q = this.db.sql`
      INSERT INTO posts (titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura)
      VALUES (${data.titulo}, ${data.slug ?? ''}, ${data.extracto ?? null}, ${data.contenido ?? null}, ${data.imagen_destacada ?? null}, ${data.usuario_id}, ${data.estado_id}, ${data.fecha_publicacion ?? null}, ${data.tiempo_lectura ?? null})
      RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura, views, likes, comments_count, shares, featured, allow_comments, is_pinned, created_at, updated_at
    `;
    const [row] = await this.db.query<Post>(q);
    return row;
  }

  async createWithCategorias(data: CreatePostInput, categoria_ids: number[]): Promise<Post> {
    return this.db.$transaction<Post>(async (tx) => {
      // Crear el post y obtener el registro completo
      const insertPostQ = tx.sql`
        INSERT INTO posts (titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura)
        VALUES (${data.titulo}, ${data.slug ?? ''}, ${data.extracto ?? null}, ${data.contenido ?? null}, ${data.imagen_destacada ?? null}, ${data.usuario_id}, ${data.estado_id}, ${data.fecha_publicacion ?? null}, ${data.tiempo_lectura ?? null})
        RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura, views, likes, comments_count, shares, featured, allow_comments, is_pinned, created_at, updated_at
      `;
      const [post] = await tx.query<Post>(insertPostQ);

      if (categoria_ids?.length) {
        const uniques = Array.from(new Set(categoria_ids));
        // Validar existencia en categorias
        const selectQ = { text: 'SELECT id FROM categorias WHERE id = ANY($1::int[])', values: [uniques] };
        const rows = await tx.query<{ id: number }>(selectQ);
        const found = new Set(rows.map((r) => r.id));
        const missing = uniques.filter((id) => !found.has(id));
        if (missing.length) {
          throw new Error(`Las categorías no existen: [${missing.join(', ')}]`);
        }

        for (const cid of uniques) {
          const q = tx.sql`INSERT INTO posts_categorias (post_id, categoria_id) VALUES (${post.id}, ${cid}) ON CONFLICT DO NOTHING`;
          await tx.query(q);
        }
      }

      return post;
    });
  }

  async findAll(): Promise<Post[]> {
    const q = this.db.sql`SELECT id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura, views, likes, comments_count, shares, featured, allow_comments, is_pinned, created_at, updated_at FROM posts ORDER BY created_at DESC`;
    return this.db.query<Post>(q);
  }

  async findMany(input: FindPostsInput): Promise<FindPostsResult> {
    const paginate = input.paginate ?? true;
    const page = input.page && input.page > 0 ? input.page : 1;
    const limit = input.limit && input.limit > 0 ? Math.min(input.limit, 100) : 10;

    const where: string[] = [];
    const values: any[] = [];

    const addWhere = (clause: string, ...vals: any[]) => {
      where.push(clause.replaceAll('$IDX', `$${values.length + 1}`));
      values.push(...vals);
    };

    if (input.usuario_id) addWhere('p.usuario_id = $IDX', input.usuario_id);
    if (input.estado_id) addWhere('p.estado_id = $IDX', input.estado_id);
    if (input.categoria_ids && input.categoria_ids.length) {
      // posts que tengan al menos una de las categorías
      addWhere('EXISTS (SELECT 1 FROM posts_categorias pc WHERE pc.post_id = p.id AND pc.categoria_id = ANY($IDX::int[]))', input.categoria_ids);
    }

    const whereSQL = where.length ? `WHERE ${where.join(' AND ')}` : '';

    // total
    const countQ = {
      text: `SELECT COUNT(*)::int as count FROM posts p ${whereSQL}`,
      values,
    };
    const [countRow] = await this.db.query<{ count: number }>(countQ);
    const total = countRow?.count ?? 0;

    // items
    const selectBase = `SELECT p.id, p.titulo, p.slug, p.extracto, p.contenido, p.imagen_destacada, p.usuario_id, p.estado_id, p.fecha_publicacion, p.tiempo_lectura, p.views, p.likes, p.comments_count, p.shares, p.featured, p.allow_comments, p.is_pinned, p.created_at, p.updated_at FROM posts p ${whereSQL} ORDER BY p.created_at DESC`;
    let selectQ: { text: string; values: any[] };
    if (paginate) {
      const offset = (page - 1) * limit;
      selectQ = { text: `${selectBase} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, values: [...values, limit, offset] };
    } else {
      selectQ = { text: selectBase, values };
    }
    const items = await this.db.query<Post>(selectQ);

    return { items, total, page: paginate ? page : 1, limit: paginate ? limit : items.length };
  }

  async findById(id: number): Promise<Post | null> {
    const q = this.db.sql`SELECT id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura, views, likes, comments_count, shares, featured, allow_comments, is_pinned, created_at, updated_at FROM posts WHERE id = ${id}`;
    const rows = await this.db.query<Post>(q);
    return rows[0] ?? null;
  }

  async update(id: number, changes: UpdatePostInput): Promise<Post | null> {
    // Construimos dinámicamente SET para columnas provistas
    const fields: string[] = [];
    const values: any[] = [];

    const setCol = (col: string, val: any) => {
      fields.push(`${col} = $${fields.length + 1}`);
      values.push(val);
    };

    if (changes.titulo !== undefined) setCol('titulo', changes.titulo);
    if (changes.slug !== undefined) setCol('slug', changes.slug);
    if (changes.extracto !== undefined) setCol('extracto', changes.extracto);
    if (changes.contenido !== undefined) setCol('contenido', changes.contenido);
    if (changes.imagen_destacada !== undefined) setCol('imagen_destacada', changes.imagen_destacada);
    if (changes.usuario_id !== undefined) setCol('usuario_id', changes.usuario_id);
    if (changes.estado_id !== undefined) setCol('estado_id', changes.estado_id);
    if (changes.fecha_publicacion !== undefined) setCol('fecha_publicacion', changes.fecha_publicacion);
    if (changes.tiempo_lectura !== undefined) setCol('tiempo_lectura', changes.tiempo_lectura);
    if (changes.views !== undefined) setCol('views', changes.views);
    if (changes.likes !== undefined) setCol('likes', changes.likes);
    if (changes.comments_count !== undefined) setCol('comments_count', changes.comments_count);
    if (changes.shares !== undefined) setCol('shares', changes.shares);
    if (changes.featured !== undefined) setCol('featured', changes.featured);
    if (changes.allow_comments !== undefined) setCol('allow_comments', changes.allow_comments);
    if (changes.is_pinned !== undefined) setCol('is_pinned', changes.is_pinned);

    if (!fields.length) return this.findById(id);

    const text = `UPDATE posts SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${fields.length + 1} RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura, views, likes, comments_count, shares, featured, allow_comments, is_pinned, created_at, updated_at`;
    const rows = await this.db.query<Post>({ text, values: [...values, id] });
    return rows[0] ?? null;
  }

  async remove(id: number): Promise<void> {
    const q = this.db.sql`DELETE FROM posts WHERE id = ${id}`;
    await this.db.query(q);
  }

  async setEstado(post_id: number, estado_id: number): Promise<void> {
    const q = this.db.sql`UPDATE posts SET estado_id = ${estado_id}, updated_at = CURRENT_TIMESTAMP WHERE id = ${post_id}`;
    await this.db.query(q);
  }

  async addCategorias(input: AddCategoriasPostInput): Promise<void> {
    await this.db.$transaction<void>(async (tx) => {
      const uniques = Array.from(new Set(input.categoria_ids));
      if (!uniques.length) return;

      // Validar existencia en categorias
      const selectQ = { text: 'SELECT id FROM categorias WHERE id = ANY($1::int[])', values: [uniques] };
      const rows = await tx.query<{ id: number }>(selectQ);
      const found = new Set(rows.map((r) => r.id));
      const missing = uniques.filter((id) => !found.has(id));
      if (missing.length) {
        throw new Error(`Las categorías no existen: [${missing.join(', ')}]`);
      }

      for (const cid of uniques) {
        const q = tx.sql`INSERT INTO posts_categorias (post_id, categoria_id) VALUES (${input.post_id}, ${cid}) ON CONFLICT DO NOTHING`;
        await tx.query(q);
      }
    });
  }

  async createRevision(input: CreateRevisionPostInput): Promise<void> {
    const q = this.db.sql`
      INSERT INTO revisiones_posts (post_id, contenido_anterior, estado_anterior, usuario_id, comentario)
      VALUES (${input.post_id}, ${input.contenido_anterior ?? null}, ${input.estado_anterior ?? null}, ${input.usuario_id}, ${input.comentario ?? null})
    `;
    await this.db.query(q);
  }

  // ==================== MÉTODOS QUE USAN VISTAS ====================

  /**
   * Obtener posts completos usando la vista posts_completos
   * Incluye información del autor y estado
   */
  async findPostsCompletos(limit: number = 20): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, extracto, contenido, imagen_destacada,
        views, likes, comments_count, shares, featured, is_pinned,
        fecha_publicacion, tiempo_lectura,
        autor_id, autor_nombre, autor_username, autor_avatar,
        estado_id, estado, estado_descripcion,
        created_at, updated_at
      FROM posts_completos
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts populares usando la vista posts_populares
   */
  async findPostsPopulares(limit: number = 10): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, extracto, imagen_destacada,
        views, likes, comments_count, shares,
        autor, autor_avatar, popularity_score
      FROM posts_populares
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts en tendencia usando la vista posts_trending
   */
  async findPostsTrending(limit: number = 10): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, extracto, imagen_destacada,
        fecha_publicacion, views, likes, comments_count,
        autor, trending_score
      FROM posts_trending
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts con engagement usando la vista posts_recientes_engagement
   */
  async findPostsConEngagement(limit: number = 20): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, extracto, imagen_destacada,
        fecha_publicacion, views, likes, comments_count, shares,
        autor, autor_avatar, engagement_rate
      FROM posts_recientes_engagement
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts sin comentarios usando la vista posts_sin_comentarios
   */
  async findPostsSinComentarios(): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, fecha_publicacion,
        views, likes, autor, dias_desde_publicacion
      FROM posts_sin_comentarios
      ORDER BY fecha_publicacion DESC
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts más compartidos usando la vista posts_mas_compartidos
   */
  async findPostsMasCompartidos(limit: number = 10): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, extracto, imagen_destacada,
        shares, views, likes, autor, share_rate
      FROM posts_mas_compartidos
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener borradores antiguos usando la vista posts_borradores_antiguos
   */
  async findBorradoresAntiguos(): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        id, titulo, slug, created_at, updated_at,
        autor, autor_email, dias_sin_actualizar
      FROM posts_borradores_antiguos
      ORDER BY updated_at ASC
    `;
    return this.db.query(q);
  }

  /**
   * Obtener estadísticas por mes usando la vista posts_por_mes
   */
  async getEstadisticasPorMes(meses: number = 12): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        mes, posts_count, total_views, total_likes, avg_views
      FROM posts_por_mes
      LIMIT ${meses}
    `;
    return this.db.query(q);
  }

  /**
   * Obtener posts con mejor rendimiento por autor
   */
  async findMejorRendimientoPorAutor(autorId: number, limit: number = 5): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        autor_id, autor, post_id, titulo, slug,
        views, likes, comments_count, shares,
        performance_score, rank
      FROM posts_mejor_rendimiento_autor
      WHERE autor_id = ${autorId}
        AND rank <= ${limit}
      ORDER BY rank
    `;
    return this.db.query(q);
  }

  /**
   * Incrementar vistas de un post
   * El trigger trigger_increment_post_view se encarga de actualizar el contador
   */
  async incrementarVista(postId: number, userId?: number, ipAddress?: string): Promise<void> {
    const q = this.db.sql`
      INSERT INTO post_views (post_id, user_id, ip_address)
      VALUES (${postId}, ${userId ?? null}, ${ipAddress ?? null})
    `;
    await this.db.query(q);
  }

  /**
   * Dar like a un post
   * Los triggers automáticamente actualizan contadores y estadísticas
   */
  async darLike(postId: number, userId: number): Promise<void> {
    const q = this.db.sql`
      INSERT INTO post_likes (post_id, user_id)
      VALUES (${postId}, ${userId})
      ON CONFLICT (post_id, user_id) DO NOTHING
    `;
    await this.db.query(q);
  }

  /**
   * Quitar like de un post
   * Los triggers automáticamente actualizan contadores
   */
  async quitarLike(postId: number, userId: number): Promise<void> {
    const q = this.db.sql`
      DELETE FROM post_likes
      WHERE post_id = ${postId} AND user_id = ${userId}
    `;
    await this.db.query(q);
  }

  /**
   * Obtener dashboard overview
   */
  async getDashboardOverview(): Promise<any> {
    const q = this.db.sql`
      SELECT 
        total_posts, total_users, total_comments,
        total_views, total_likes, pending_posts, pending_comments
      FROM dashboard_overview
    `;
    const [row] = await this.db.query(q);
    return row;
  }

  // ==================== MÉTODOS PARA KEYWORDS ====================

  /**
   * Agregar keywords a un post (por IDs existentes)
   * El trigger update_keyword_usage_count actualiza automáticamente el contador
   */
  async addKeywords(postId: number, keywordIds: number[]): Promise<void> {
    if (!keywordIds?.length) return;
    
    const uniques = Array.from(new Set(keywordIds));
    for (const keywordId of uniques) {
      const q = this.db.sql`
        INSERT INTO post_keywords (post_id, keyword_id)
        VALUES (${postId}, ${keywordId})
        ON CONFLICT (post_id, keyword_id) DO NOTHING
      `;
      await this.db.query(q);
    }
  }

  /**
   * Crear nuevas keywords y asociarlas a un post
   * El trigger update_keyword_usage_count actualiza automáticamente el contador
   */
  async createAndAddKeywords(postId: number, keywords: string[]): Promise<void> {
    if (!keywords?.length) return;

    const uniques = Array.from(new Set(keywords.map(k => k.trim().toLowerCase()))).filter(k => k.length > 0);
    
    for (const keyword of uniques) {
      // Generar slug simple
      const slug = keyword.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      
      // Insertar o obtener keyword existente
      const insertKeywordQ = this.db.sql`
        INSERT INTO keywords (keyword, slug)
        VALUES (${keyword}, ${slug})
        ON CONFLICT (keyword) DO UPDATE SET keyword = EXCLUDED.keyword
        RETURNING id
      `;
      const [keywordRow] = await this.db.query<{ id: number }>(insertKeywordQ);
      
      // Asociar keyword al post
      const insertPostKeywordQ = this.db.sql`
        INSERT INTO post_keywords (post_id, keyword_id)
        VALUES (${postId}, ${keywordRow.id})
        ON CONFLICT (post_id, keyword_id) DO NOTHING
      `;
      await this.db.query(insertPostKeywordQ);
    }
  }

  /**
   * Obtener keywords de un post
   */
  async getPostKeywords(postId: number): Promise<Array<{ id: number; keyword: string; slug: string }>> {
    const q = this.db.sql`
      SELECT k.id, k.keyword, k.slug
      FROM keywords k
      INNER JOIN post_keywords pk ON k.id = pk.keyword_id
      WHERE pk.post_id = ${postId}
      ORDER BY k.keyword
    `;
    return this.db.query(q);
  }

  /**
   * Eliminar keywords de un post
   * El trigger update_keyword_usage_count actualiza automáticamente el contador
   */
  async removeKeywords(postId: number, keywordIds?: number[]): Promise<void> {
    if (keywordIds && keywordIds.length > 0) {
      // Eliminar keywords específicas
      const q = { 
        text: 'DELETE FROM post_keywords WHERE post_id = $1 AND keyword_id = ANY($2::int[])', 
        values: [postId, keywordIds] 
      };
      await this.db.query(q);
    } else {
      // Eliminar todas las keywords del post
      const q = this.db.sql`DELETE FROM post_keywords WHERE post_id = ${postId}`;
      await this.db.query(q);
    }
  }

  /**
   * Buscar o crear keyword por nombre
   */
  async findOrCreateKeyword(keyword: string): Promise<{ id: number; keyword: string; slug: string }> {
    const normalized = keyword.trim().toLowerCase();
    const slug = normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    
    const q = this.db.sql`
      INSERT INTO keywords (keyword, slug)
      VALUES (${normalized}, ${slug})
      ON CONFLICT (keyword) DO UPDATE SET keyword = EXCLUDED.keyword
      RETURNING id, keyword, slug
    `;
    const [row] = await this.db.query(q);
    return row;
  }

  /**
   * Obtener keywords más usadas
   * Usa la vista keywords_mas_usadas
   */
  async getKeywordsMasUsadas(limit: number = 50): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT id, keyword, slug, usage_count, posts_count, autores_count
      FROM keywords_mas_usadas
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }
}
