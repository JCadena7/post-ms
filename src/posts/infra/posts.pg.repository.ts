import { Inject, Injectable } from '@nestjs/common';
import { PG_DB } from '../../database/tokens';
import type { DB } from '../../database/pg';
import { PostsRepository, CreatePostInput, UpdatePostInput, AddCategoriasPostInput, CreateRevisionPostInput, FindPostsInput, FindPostsResult } from '../domain/posts.repository';
import { Post } from '../domain/post';

@Injectable()
export class PostsPgRepository implements PostsRepository {
  constructor(@Inject(PG_DB) private readonly db: DB) {}

  async create(data: CreatePostInput): Promise<Post> {
    const q = this.db.sql`
      INSERT INTO posts (titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura)
      VALUES (${data.titulo}, ${data.slug}, ${data.extracto ?? null}, ${data.contenido ?? null}, ${data.imagen_destacada ?? null}, ${data.usuario_id}, ${data.estado_id}, ${data.fecha_publicacion ?? null}, ${data.palabras_clave ?? null}, ${data.tiempo_lectura ?? null})
      RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura, created_at, updated_at
    `;
    const [row] = await this.db.query<Post>(q);
    return row;
  }

  async createWithCategorias(data: CreatePostInput, categoria_ids: number[]): Promise<Post> {
    return this.db.$transaction<Post>(async (tx) => {
      // Crear el post y obtener el registro completo
      const insertPostQ = tx.sql`
        INSERT INTO posts (titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura)
        VALUES (${data.titulo}, ${data.slug}, ${data.extracto ?? null}, ${data.contenido ?? null}, ${data.imagen_destacada ?? null}, ${data.usuario_id}, ${data.estado_id}, ${data.fecha_publicacion ?? null}, ${data.palabras_clave ?? null}, ${data.tiempo_lectura ?? null})
        RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura, created_at, updated_at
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
    const q = this.db.sql`SELECT id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura, created_at, updated_at FROM posts ORDER BY created_at DESC`;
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
    const selectBase = `SELECT p.id, p.titulo, p.slug, p.extracto, p.contenido, p.imagen_destacada, p.usuario_id, p.estado_id, p.fecha_publicacion, p.palabras_clave, p.tiempo_lectura, p.created_at, p.updated_at FROM posts p ${whereSQL} ORDER BY p.created_at DESC`;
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
    const q = this.db.sql`SELECT id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura, created_at, updated_at FROM posts WHERE id = ${id}`;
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
    if (changes.palabras_clave !== undefined) setCol('palabras_clave', changes.palabras_clave);
    if (changes.tiempo_lectura !== undefined) setCol('tiempo_lectura', changes.tiempo_lectura);

    if (!fields.length) return this.findById(id);

    const text = `UPDATE posts SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${fields.length + 1} RETURNING id, titulo, slug, extracto, contenido, imagen_destacada, usuario_id, estado_id, fecha_publicacion, palabras_clave, tiempo_lectura, created_at, updated_at`;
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
}
