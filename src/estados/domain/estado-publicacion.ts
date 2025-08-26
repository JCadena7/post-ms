export interface EstadoPublicacion {
  id: number;
  nombre: string;
  descripcion?: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}
