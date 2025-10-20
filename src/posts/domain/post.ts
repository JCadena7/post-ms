export interface Post {
  id: number;
  titulo: string;
  slug: string;
  extracto?: string | null;
  contenido?: string | null;
  imagen_destacada?: string | null;
  usuario_id: number;
  estado_id: number;
  fecha_publicacion?: string | Date | null;
  tiempo_lectura?: number | null;
  views?: number;
  likes?: number;
  comments_count?: number;
  shares?: number;
  featured?: boolean;
  allow_comments?: boolean;
  is_pinned?: boolean;
  created_at: string | Date;
  updated_at: string | Date;
  author?: {
    id: number;
    name: string;
    username: string;
    avatar?: string | null;
  };
}
