import { Inject, Injectable } from '@nestjs/common';
import { CreateEstadoDto } from './dto/create-estado.dto';
import { UpdateEstadoDto } from './dto/update-estado.dto';
import { ESTADOS_REPOSITORY } from './domain/tokens';
import type { EstadosRepository } from './domain/estados.repository';

@Injectable()
export class EstadosService {
  constructor(
    @Inject(ESTADOS_REPOSITORY) private readonly repo: EstadosRepository,
  ) {}

  create(createEstadoDto: CreateEstadoDto) {
    return this.repo.create({ ...createEstadoDto });
  }

  findAll() {
    return this.repo.findAll();
  }

  findOne(id: number) {
    return this.repo.findById(id);
  }

  update(id: number, updateEstadoDto: UpdateEstadoDto) {
    return this.repo.update(id, { ...updateEstadoDto });
  }

  async remove(id: number) {
    const exists = await this.repo.findById(id);
    if (!exists) {
      return {
        message: `El estado con id ${id} no existe`,
        deleted: false,
        id,
      } as const;
    }
    await this.repo.remove(id);
    return {
      message: `Estado con id ${id} eliminado exitosamente`,
      deleted: true,
      id,
    } as const;
  }

  /**
   * Obtener estadísticas de posts por estado
   * Usa agregaciones sobre la tabla posts
   */
  async getEstadisticas() {
    return this.repo.getEstadisticasPorEstado();
  }

  /**
   * Obtener posts por estado usando la vista posts_completos
   * @param estadoNombre - Nombre del estado (borrador, en_revision, publicado, etc.)
   */
  async getPostsPorEstado(estadoNombre: string) {
    return this.repo.getPostsPorEstado(estadoNombre);
  }
}
