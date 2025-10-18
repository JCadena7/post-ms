import { Controller, ParseIntPipe } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { EstadosService } from './estados.service';
import { CreateEstadoDto } from './dto/create-estado.dto';
import { UpdateEstadoDto } from './dto/update-estado.dto';

@Controller()
export class EstadosController {
  constructor(private readonly estadosService: EstadosService) {}

  @MessagePattern('createEstado')
  create(@Payload() createEstadoDto: CreateEstadoDto) {
    return this.estadosService.create(createEstadoDto);
  }

  @MessagePattern('findAllEstados')
  findAll() {
    return this.estadosService.findAll();
  }

  @MessagePattern('findOneEstado')
  findOne(@Payload('id', ParseIntPipe) id: number) {
    return this.estadosService.findOne(id);
  }

  @MessagePattern('updateEstado')
  update(@Payload() updateEstadoDto: UpdateEstadoDto) {
    return this.estadosService.update(updateEstadoDto.id, updateEstadoDto);
  }

  @MessagePattern('removeEstado')
  remove(@Payload('id', ParseIntPipe) id: number) {
    return this.estadosService.remove(id);
  }

  /**
   * Obtener estadísticas de posts por estado
   * Retorna: { estado_id, estado, total_posts, total_views, total_likes, total_comments }
   */
  @MessagePattern('getEstadisticasEstados')
  getEstadisticas() {
    return this.estadosService.getEstadisticas();
  }

  /**
   * Obtener posts por estado usando la vista posts_completos
   * @param estadoNombre - borrador, en_revision, publicado, rechazado, archivado
   */
  @MessagePattern('getPostsPorEstado')
  getPostsPorEstado(@Payload('estadoNombre') estadoNombre: string) {
    return this.estadosService.getPostsPorEstado(estadoNombre);
  }
}
