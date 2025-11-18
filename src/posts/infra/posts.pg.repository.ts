import { Inject, Injectable } from '@nestjs/common';
import { PG_DB } from '../../database/tokens';
import type { DB } from '../../database/pg';
import { PostsRepository, CreatePostInput, UpdatePostInput, AddCategoriasPostInput, CreateRevisionPostInput, FindPostsInput, FindPostsResult, CreatePostSeoInput, UpdatePostSeoInput, CreatePostEditorialInput, UpdatePostEditorialInput } from '../domain/posts.repository';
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
      RETURNING id
    `;
    const [row] = await this.db.query<{ id: number }>(q);
    // Retornar el post completo con categorías y keywords
    return this.findById(row.id) as Promise<Post>;
  }

  async createWithCategorias(data: CreatePostInput, categoria_ids: number[]): Promise<Post> {
    const postId = await this.db.$transaction<number>(async (tx) => {
      // Crear el post y obtener el ID
      const insertPostQ = tx.sql`
        INSERT INTO posts (titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, tiempo_lectura)
        VALUES (${data.titulo}, ${data.slug ?? ''}, ${data.extracto ?? null}, ${data.contenido ?? null}, ${data.imagen_destacada ?? null}, ${data.usuario_id}, ${data.estado_id}, ${data.fecha_publicacion ?? null}, ${data.tiempo_lectura ?? null})
        RETURNING id
      `;
      const [result] = await tx.query<{ id: number }>(insertPostQ);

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
          const q = tx.sql`INSERT INTO posts_categorias (post_id, categoria_id) VALUES (${result.id}, ${cid}) ON CONFLICT DO NOTHING`;
          await tx.query(q);
        }
      }

      return result.id;
    });
    return this.findById(postId) as Promise<Post>;
  }

  async findAll(): Promise<Post[]> {
    const q = this.db.sql`
      SELECT 
        p.id, p.titulo, p.slug, p.extracto, p.contenido, p.imagen_destacada, 
        p.usuario_id, p.estado_id, p.fecha_publicacion, p.tiempo_lectura, 
        p.views, p.likes, p.comments_count, p.shares, p.featured, 
        p.allow_comments, p.is_pinned, p.created_at, p.updated_at,
        JSONB_BUILD_OBJECT(
          'id', u.id,
          'name', CONCAT(u.first_name, ' ', u.last_name),
          'username', u.username,
          'avatar', u.avatar
        ) as author,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', c.id,
              'nombre', c.nombre,
              'slug', c.slug,
              'color', c.color
            )
          ) FILTER (WHERE c.id IS NOT NULL),
          '[]'
        ) as categorias,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', k.id,
              'keyword', k.keyword,
              'slug', k.slug
            )
          ) FILTER (WHERE k.id IS NOT NULL),
          '[]'
        ) as keywords,
        JSONB_BUILD_OBJECT(
          'meta_title', ps.meta_title,
          'meta_description', ps.meta_description,
          'focus_keyword', ps.focus_keyword,
          'readabilityScore', ps.readability_score
        ) as seo,
        JSONB_BUILD_OBJECT(
          'reviewer_id', pe.reviewer_id,
          'review_date', pe.reviewed_at,
          'review_notes', pe.review_notes
        ) as editorial
      FROM posts p
      LEFT JOIN usuarios u ON p.usuario_id = u.id
      LEFT JOIN posts_categorias pc ON p.id = pc.post_id
      LEFT JOIN categorias c ON pc.categoria_id = c.id
      LEFT JOIN post_keywords pk ON p.id = pk.post_id
      LEFT JOIN keywords k ON pk.keyword_id = k.id
      LEFT JOIN post_seo ps ON p.id = ps.post_id
      LEFT JOIN post_editorial pe ON p.id = pe.post_id
      GROUP BY p.id, u.id, u.first_name, u.last_name, u.username, u.avatar, ps.meta_title, ps.meta_description, ps.focus_keyword, ps.readability_score, pe.reviewer_id, pe.reviewed_at, pe.review_notes
      ORDER BY p.created_at DESC
    `;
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

    // items - Consulta con categorías, keywords, SEO y editorial
    const selectWithRelations = `
      SELECT 
        p.id, p.titulo, p.slug, p.extracto, p.contenido, p.imagen_destacada, 
        p.usuario_id, p.estado_id, p.fecha_publicacion, p.tiempo_lectura, 
        p.views, p.likes, p.comments_count, p.shares, p.featured, 
        p.allow_comments, p.is_pinned, p.created_at, p.updated_at,
        JSONB_BUILD_OBJECT(
          'id', u.id,
          'name', CONCAT(u.first_name, ' ', u.last_name),
          'username', u.username,
          'avatar', u.avatar
        ) as author,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', c.id,
              'nombre', c.nombre,
              'slug', c.slug,
              'color', c.color
            )
          ) FILTER (WHERE c.id IS NOT NULL),
          '[]'
        ) as categorias,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', k.id,
              'keyword', k.keyword,
              'slug', k.slug
            )
          ) FILTER (WHERE k.id IS NOT NULL),
          '[]'
        ) as keywords,
        JSONB_BUILD_OBJECT(
          'meta_title', ps.meta_title,
          'meta_description', ps.meta_description,
          'focus_keyword', ps.focus_keyword,
          'readabilityScore', ps.readability_score
        ) as seo,
        JSONB_BUILD_OBJECT(
          'reviewer_id', pe.reviewer_id,
          'review_date', pe.reviewed_at,
          'review_notes', pe.review_notes
        ) as editorial
      FROM posts p
      LEFT JOIN usuarios u ON p.usuario_id = u.id
      LEFT JOIN posts_categorias pc ON p.id = pc.post_id
      LEFT JOIN categorias c ON pc.categoria_id = c.id
      LEFT JOIN post_keywords pk ON p.id = pk.post_id
      LEFT JOIN keywords k ON pk.keyword_id = k.id
      LEFT JOIN post_seo ps ON p.id = ps.post_id
      LEFT JOIN post_editorial pe ON p.id = pe.post_id
      ${whereSQL}
      GROUP BY p.id, u.id, u.first_name, u.last_name, u.username, u.avatar, ps.meta_title, ps.meta_description, ps.focus_keyword, ps.readability_score, pe.reviewer_id, pe.reviewed_at, pe.review_notes
      ORDER BY p.created_at DESC
    `;
    
    let selectQWithRelations: { text: string; values: any[] };
    if (paginate) {
      const offset = (page - 1) * limit;
      selectQWithRelations = { 
        text: `${selectWithRelations} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, 
        values: [...values, limit, offset] 
      };
    } else {
      selectQWithRelations = { text: selectWithRelations, values };
    }
    const items = await this.db.query<Post>(selectQWithRelations);

    return { items, total, page: paginate ? page : 1, limit: paginate ? limit : items.length };
  }

  async findById(id: number): Promise<Post | null> {
    const q = this.db.sql`
      SELECT 
        p.id, p.titulo, p.slug, p.extracto, p.contenido, p.imagen_destacada, 
        p.usuario_id, p.estado_id, p.fecha_publicacion, p.tiempo_lectura, 
        p.views, p.likes, p.comments_count, p.shares, p.featured, 
        p.allow_comments, p.is_pinned, p.created_at, p.updated_at,
        JSONB_BUILD_OBJECT(
          'id', u.id,
          'name', CONCAT(u.first_name, ' ', u.last_name),
          'username', u.username,
          'avatar', u.avatar
        ) as author,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', c.id,
              'nombre', c.nombre,
              'slug', c.slug,
              'color', c.color
            )
          ) FILTER (WHERE c.id IS NOT NULL),
          '[]'
        ) as categorias,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', k.id,
              'keyword', k.keyword,
              'slug', k.slug
            )
          ) FILTER (WHERE k.id IS NOT NULL),
          '[]'
        ) as keywords,
        JSONB_BUILD_OBJECT(
          'meta_title', ps.meta_title,
          'meta_description', ps.meta_description,
          'focus_keyword', ps.focus_keyword,
          'readabilityScore', ps.readability_score
        ) as seo,
        JSONB_BUILD_OBJECT(
          'reviewer_id', pe.reviewer_id,
          'review_date', pe.reviewed_at,
          'review_notes', pe.review_notes
        ) as editorial
      FROM posts p
      LEFT JOIN usuarios u ON p.usuario_id = u.id
      LEFT JOIN posts_categorias pc ON p.id = pc.post_id
      LEFT JOIN categorias c ON pc.categoria_id = c.id
      LEFT JOIN post_keywords pk ON p.id = pk.post_id
      LEFT JOIN keywords k ON pk.keyword_id = k.id
      LEFT JOIN post_seo ps ON p.id = ps.post_id
      LEFT JOIN post_editorial pe ON p.id = pe.post_id
      WHERE p.id = ${id}
      GROUP BY p.id, u.id, u.first_name, u.last_name, u.username, u.avatar, ps.meta_title, ps.meta_description, ps.focus_keyword, ps.readability_score, pe.reviewer_id, pe.reviewed_at, pe.review_notes
    `;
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

    const text = `UPDATE posts SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${fields.length + 1} RETURNING id`;
    await this.db.query({ text, values: [...values, id] });
    // Retornar el post completo con categorías y keywords
    return this.findById(id);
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

  /**
   * Obtener categorías de un post
   */
  async getPostCategorias(postId: number): Promise<Array<{ id: number; nombre: string; slug: string; color?: string }>> {
    const q = this.db.sql`
      SELECT c.id, c.nombre, c.slug, c.color
      FROM categorias c
      INNER JOIN posts_categorias pc ON c.id = pc.categoria_id
      WHERE pc.post_id = ${postId}
      ORDER BY c.nombre
    `;
    return this.db.query(q);
  }

  /**
   * Eliminar categorías de un post
   */
  async removeCategorias(postId: number, categoriaIds?: number[]): Promise<void> {
    if (categoriaIds && categoriaIds.length > 0) {
      // Eliminar categorías específicas
      const q = { 
        text: 'DELETE FROM posts_categorias WHERE post_id = $1 AND categoria_id = ANY($2::int[])', 
        values: [postId, categoriaIds] 
      };
      await this.db.query(q);
    } else {
      // Eliminar todas las categorías del post
      const q = this.db.sql`DELETE FROM posts_categorias WHERE post_id = ${postId}`;
      await this.db.query(q);
    }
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
   * Incluye información del autor, estado, categorías y keywords
   */
  async findPostsCompletos(limit: number = 20): Promise<Array<any>> {
    const q = this.db.sql`
      SELECT 
        pc.*,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', c.id,
              'nombre', c.nombre,
              'slug', c.slug,
              'color', c.color
            )
          ) FILTER (WHERE c.id IS NOT NULL),
          '[]'
        ) as categorias,
        COALESCE(
          JSON_AGG(
            DISTINCT JSONB_BUILD_OBJECT(
              'id', k.id,
              'keyword', k.keyword,
              'slug', k.slug
            )
          ) FILTER (WHERE k.id IS NOT NULL),
          '[]'
        ) as keywords
      FROM posts_completos pc
      LEFT JOIN posts_categorias pcat ON pc.id = pcat.post_id
      LEFT JOIN categorias c ON pcat.categoria_id = c.id
      LEFT JOIN post_keywords pk ON pc.id = pk.post_id
      LEFT JOIN keywords k ON pk.keyword_id = k.id
      GROUP BY pc.id, pc.titulo, pc.slug, pc.extracto, pc.contenido, pc.imagen_destacada,
               pc.views, pc.likes, pc.comments_count, pc.shares, pc.featured, pc.is_pinned,
               pc.fecha_publicacion, pc.tiempo_lectura, pc.autor_id, pc.autor_nombre, 
               pc.autor_username, pc.autor_avatar, pc.estado_id, pc.estado, pc.estado_descripcion,
               pc.created_at, pc.updated_at
      ORDER BY pc.created_at DESC
      LIMIT ${limit}
    `;
    return this.db.query(q);
  }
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
  async darLike(postId: number, userId: number): Promise<{ success: boolean; message: string }> {
    const q = this.db.sql`
      INSERT INTO post_likes (post_id, user_id)
      VALUES (${postId}, ${userId})
      ON CONFLICT (post_id, user_id) DO NOTHING
    `;
    await this.db.query(q);
    return { success: true, message: 'Like agregado exitosamente' };
  }

  /**
   * Quitar like de un post
   * Los triggers automáticamente actualizan contadores
   */
  async quitarLike(postId: number, userId: number): Promise<{ success: boolean; message: string }> {
    const q = this.db.sql`
      DELETE FROM post_likes
      WHERE post_id = ${postId} AND user_id = ${userId}
    `;
    await this.db.query(q);
    return { success: true, message: 'Like eliminado exitosamente' };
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

  // ==================== MÉTODOS PARA SEO ====================

  /**
   * Crear información SEO para un post
   */
  async createPostSeo(data: CreatePostSeoInput): Promise<any> {
    const q = this.db.sql`
      INSERT INTO post_seo (
        post_id, meta_title, meta_description, canonical_url, 
        og_title, og_description, og_image, focus_keyword, readability_score
      )
      VALUES (
        ${data.post_id}, 
        ${data.meta_title ?? null}, 
        ${data.meta_description ?? null}, 
        ${data.canonical_url ?? null}, 
        ${data.og_title ?? null}, 
        ${data.og_description ?? null}, 
        ${data.og_image ?? null}, 
        ${data.focus_keyword ?? null}, 
        ${data.readability_score ?? null}
      )
      RETURNING *
    `;
    const [row] = await this.db.query(q);
    return row;
  }

  /**
   * Actualizar información SEO de un post
   */
  async updatePostSeo(postId: number, data: UpdatePostSeoInput): Promise<any> {
    const fields: string[] = [];
    const values: any[] = [];

    const setCol = (col: string, val: any) => {
      fields.push(`${col} = $${fields.length + 1}`);
      values.push(val);
    };

    if (data.meta_title !== undefined) setCol('meta_title', data.meta_title);
    if (data.meta_description !== undefined) setCol('meta_description', data.meta_description);
    if (data.canonical_url !== undefined) setCol('canonical_url', data.canonical_url);
    if (data.og_title !== undefined) setCol('og_title', data.og_title);
    if (data.og_description !== undefined) setCol('og_description', data.og_description);
    if (data.og_image !== undefined) setCol('og_image', data.og_image);
    if (data.focus_keyword !== undefined) setCol('focus_keyword', data.focus_keyword);
    if (data.readability_score !== undefined) setCol('readability_score', data.readability_score);

    if (!fields.length) return this.getPostSeo(postId);

    const text = `
      UPDATE post_seo 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
      WHERE post_id = $${fields.length + 1} 
      RETURNING *
    `;
    const [row] = await this.db.query({ text, values: [...values, postId] });
    return row;
  }

  /**
   * Obtener información SEO de un post
   */
  async getPostSeo(postId: number): Promise<any | null> {
    const q = this.db.sql`
      SELECT * FROM post_seo WHERE post_id = ${postId}
    `;
    const [row] = await this.db.query(q);
    return row ?? null;
  }

  /**
   * Eliminar información SEO de un post
   */
  async deletePostSeo(postId: number): Promise<void> {
    const q = this.db.sql`
      DELETE FROM post_seo WHERE post_id = ${postId}
    `;
    await this.db.query(q);
  }

  // ==================== MÉTODOS PARA EDITORIAL ====================

  /**
   * Crear información editorial para un post
   */
  async createPostEditorial(data: CreatePostEditorialInput): Promise<any> {
    const q = this.db.sql`
      INSERT INTO post_editorial (
        post_id, reviewer_id, reviewed_at, review_notes,
        approved_by, submitted_at, editorial_status
      )
      VALUES (
        ${data.post_id},
        ${data.reviewer_id ?? null},
        ${data.reviewed_at ?? null},
        ${data.review_notes ?? null},
        ${data.approved_by ?? null},
        ${data.submitted_at ?? null},
        ${data.editorial_status ?? null}
      )
      RETURNING *
    `;
    const [row] = await this.db.query(q);
    return row;
  }

  /**
   * Actualizar información editorial de un post
   */
  async updatePostEditorial(postId: number, data: UpdatePostEditorialInput): Promise<any> {
    const fields: string[] = [];
    const values: any[] = [];

    const setCol = (col: string, val: any) => {
      fields.push(`${col} = $${fields.length + 1}`);
      values.push(val);
    };

    if (data.reviewer_id !== undefined) setCol('reviewer_id', data.reviewer_id);
    if (data.reviewed_at !== undefined) setCol('reviewed_at', data.reviewed_at);
    if (data.review_notes !== undefined) setCol('review_notes', data.review_notes);
    if (data.approved_by !== undefined) setCol('approved_by', data.approved_by);
    if (data.submitted_at !== undefined) setCol('submitted_at', data.submitted_at);
    if (data.editorial_status !== undefined) setCol('editorial_status', data.editorial_status);

    if (!fields.length) return this.getPostEditorial(postId);

    const text = `
      UPDATE post_editorial 
      SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
      WHERE post_id = $${fields.length + 1} 
      RETURNING *
    `;
    const [row] = await this.db.query({ text, values: [...values, postId] });
    return row;
  }

  /**
   * Obtener información editorial de un post
   */
  async getPostEditorial(postId: number): Promise<any | null> {
    const q = this.db.sql`
      SELECT 
        pe.*,
        r.username as reviewer_username,
        r.first_name as reviewer_first_name,
        r.last_name as reviewer_last_name,
        e.username as editor_username,
        e.first_name as editor_first_name,
        e.last_name as editor_last_name
      FROM post_editorial pe
      LEFT JOIN usuarios r ON pe.reviewer_id = r.id
      LEFT JOIN usuarios e ON pe.editor_id = e.id
      WHERE pe.post_id = ${postId}
    `;
    const [row] = await this.db.query(q);
    return row ?? null;
  }

  /**
   * Eliminar información editorial de un post
   */
  async deletePostEditorial(postId: number): Promise<void> {
    const q = this.db.sql`
      DELETE FROM post_editorial WHERE post_id = ${postId}
    `;
    await this.db.query(q);
  }
}
