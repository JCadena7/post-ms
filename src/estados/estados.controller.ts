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
}
