import { EstadoPublicacion } from './estado-publicacion';

export interface CreateEstadoInput extends Omit<EstadoPublicacion, 'id' | 'created_at' | 'updated_at'> {}
export interface UpdateEstadoInput extends Partial<Omit<EstadoPublicacion, 'id' | 'created_at' | 'updated_at'>> {}

export interface EstadosRepository {
  create(data: CreateEstadoInput): Promise<EstadoPublicacion>;
  findAll(): Promise<EstadoPublicacion[]>;
  findById(id: number): Promise<EstadoPublicacion | null>;
  update(id: number, changes: UpdateEstadoInput): Promise<EstadoPublicacion | null>;
  remove(id: number): Promise<void>;
}
