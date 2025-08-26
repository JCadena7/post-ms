import { Module } from '@nestjs/common';
import { PostsModule } from './posts/posts.module';
import { DatabaseModule } from './database/database.module';
import { EstadosModule } from './estados/estados.module';

@Module({
  imports: [DatabaseModule, PostsModule, EstadosModule],
  controllers: [],
  providers: [],
})
export class AppModule {}
