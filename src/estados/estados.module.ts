import { Module } from '@nestjs/common';
import { EstadosService } from './estados.service';
import { EstadosController } from './estados.controller';
import { ESTADOS_REPOSITORY } from './domain/tokens';
import { EstadosPgRepository } from './infra/estados.pg.repository';

@Module({
  controllers: [EstadosController],
  providers: [
    EstadosService,
    { provide: ESTADOS_REPOSITORY, useClass: EstadosPgRepository },
  ],
})
export class EstadosModule {}
