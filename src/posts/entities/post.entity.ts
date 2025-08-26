export class PostEntity {
  id!: number;
  titulo!: string;
  slug!: string;
  extracto?: string | null;
  contenido?: string | null;
  imagen_destacada?: string | null;
  usuario_id!: number;
  estado_id!: number;
  fecha_publicacion?: string | Date | null;
  palabras_clave?: string[] | null;
  tiempo_lectura?: number | null;
  created_at!: string | Date;
  updated_at!: string | Date;
}
