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
  darLike(postId: number, userId: number): Promise<void>;
  quitarLike(postId: number, userId: number): Promise<void>;
  getDashboardOverview(): Promise<any>;

  // Métodos para keywords (tabla normalizada)
  addKeywords(postId: number, keywordIds: number[]): Promise<void>;
  createAndAddKeywords(postId: number, keywords: string[]): Promise<void>;
  getPostKeywords(postId: number): Promise<Array<{ id: number; keyword: string; slug: string }>>;
  removeKeywords(postId: number, keywordIds?: number[]): Promise<void>;
  findOrCreateKeyword(keyword: string): Promise<{ id: number; keyword: string; slug: string }>;
  getKeywordsMasUsadas(limit: number): Promise<Array<any>>;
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
