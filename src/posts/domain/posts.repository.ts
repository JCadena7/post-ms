import { Post } from './post';

export interface CreatePostInput extends Omit<Post, 'id' | 'created_at' | 'updated_at'> {}
export interface UpdatePostInput extends Partial<Omit<Post, 'id' | 'created_at' | 'updated_at'>> {}

export interface CreateEstadoPublicacionInput {
  nombre: string;
  descripcion?: string | null;
}

export interface AddCategoriasPostInput {
  post_id: number;
  categoria_ids: number[];
}

export interface CreateRevisionPostInput {
  post_id: number;
  contenido_anterior?: string | null;
  estado_anterior?: number | null;
  usuario_id: number;
  comentario?: string | null;
}

export interface PostsRepository {
  create(data: CreatePostInput): Promise<Post>;
  createWithCategorias(data: CreatePostInput, categoria_ids: number[]): Promise<Post>;
  findAll(): Promise<Post[]>;
  findMany(input: FindPostsInput): Promise<FindPostsResult>;
  findById(id: number): Promise<Post | null>;
  update(id: number, changes: UpdatePostInput): Promise<Post | null>;
  remove(id: number): Promise<void>;

  setEstado(post_id: number, estado_id: number): Promise<void>;
  addCategorias(input: AddCategoriasPostInput): Promise<void>;
  getPostCategorias(postId: number): Promise<Array<{ id: number; nombre: string; slug: string; color?: string }>>;
  removeCategorias(postId: number, categoriaIds?: number[]): Promise<void>;
  createRevision(input: CreateRevisionPostInput): Promise<void>;

  // Métodos que usan vistas de la base de datos
  findPostsCompletos(limit: number): Promise<Array<any>>;
  findPostsPopulares(limit: number): Promise<Array<any>>;
  findPostsTrending(limit: number): Promise<Array<any>>;
  findPostsConEngagement(limit: number): Promise<Array<any>>;
  findPostsSinComentarios(): Promise<Array<any>>;
  findPostsMasCompartidos(limit: number): Promise<Array<any>>;
  findBorradoresAntiguos(): Promise<Array<any>>;
  getEstadisticasPorMes(meses: number): Promise<Array<any>>;
  findMejorRendimientoPorAutor(autorId: number, limit: number): Promise<Array<any>>;
  
  // Métodos que aprovechan triggers
  incrementarVista(postId: number, userId?: number, ipAddress?: string): Promise<void>;
  darLike(postId: number, userId: number): Promise<{ success: boolean; message: string }>;
  quitarLike(postId: number, userId: number): Promise<{ success: boolean; message: string }>;
  getDashboardOverview(): Promise<any>;

  // Métodos para keywords (tabla normalizada)
  addKeywords(postId: number, keywordIds: number[]): Promise<void>;
  createAndAddKeywords(postId: number, keywords: string[]): Promise<void>;
  getPostKeywords(postId: number): Promise<Array<{ id: number; keyword: string; slug: string }>>;
  removeKeywords(postId: number, keywordIds?: number[]): Promise<void>;
  findOrCreateKeyword(keyword: string): Promise<{ id: number; keyword: string; slug: string }>;
  getKeywordsMasUsadas(limit: number): Promise<Array<any>>;

  // Métodos para SEO (tabla post_seo)
  createPostSeo(data: CreatePostSeoInput): Promise<any>;
  updatePostSeo(postId: number, data: UpdatePostSeoInput): Promise<any>;
  getPostSeo(postId: number): Promise<any | null>;
  deletePostSeo(postId: number): Promise<void>;

  // Métodos para Editorial (tabla post_editorial)
  createPostEditorial(data: CreatePostEditorialInput): Promise<any>;
  updatePostEditorial(postId: number, data: UpdatePostEditorialInput): Promise<any>;
  getPostEditorial(postId: number): Promise<any | null>;
  deletePostEditorial(postId: number): Promise<void>;
}

export interface FindPostsInput {
  paginate?: boolean;
  page?: number;
  limit?: number;
  usuario_id?: number;
  estado_id?: number;
  categoria_ids?: number[];
}

export interface FindPostsResult {
  items: Post[];
  total: number;
  page: number;
  limit: number;
}

export interface CreatePostSeoInput {
  post_id: number;
  meta_title?: string;
  meta_description?: string;
  canonical_url?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  focus_keyword?: string;
  readability_score?: number;
}

export interface UpdatePostSeoInput {
  meta_title?: string;
  meta_description?: string;
  canonical_url?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  focus_keyword?: string;
  readability_score?: number;
}

export interface CreatePostEditorialInput {
  post_id: number;
  reviewer_id?: number;
  reviewed_at?: Date | string;
  review_notes?: string;
  approved_by?: number;
  submitted_at?: Date | string;
  editorial_status?: string;
}

export interface UpdatePostEditorialInput {
  reviewer_id?: number;
  reviewed_at?: Date | string;
  review_notes?: string;
  approved_by?: number;
  submitted_at?: Date | string;
  editorial_status?: string;
}
