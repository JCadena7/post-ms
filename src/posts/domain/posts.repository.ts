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
  createRevision(input: CreateRevisionPostInput): Promise<void>;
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
