import { Inject, Injectable } from '@nestjs/common';
import { PG_DB } from '../../database/tokens';
import type { DB } from '../../database/pg';
import { EstadosRepository, CreateEstadoInput, UpdateEstadoInput } from '../domain/estados.repository';
import { EstadoPublicacion } from '../domain/estado-publicacion';

@Injectable()
export class EstadosPgRepository implements EstadosRepository {
  constructor(@Inject(PG_DB) private readonly db: DB) {}

  async create(data: CreateEstadoInput): Promise<EstadoPublicacion> {
    const q = this.db.sql`
      INSERT INTO estados_publicacion (nombre, descripcion)
      VALUES (${data.nombre}, ${data.descripcion ?? null})
      RETURNING id, nombre, descripcion, created_at, updated_at
    `;
    const [row] = await this.db.query<EstadoPublicacion>(q);
    return row;
  }

  async findAll(): Promise<EstadoPublicacion[]> {
    const q = this.db.sql`
      SELECT id, nombre, descripcion, created_at, updated_at
      FROM estados_publicacion
      ORDER BY created_at ASC
    `;
    return this.db.query<EstadoPublicacion>(q);
  }

  async findById(id: number): Promise<EstadoPublicacion | null> {
    const q = this.db.sql`
      SELECT id, nombre, descripcion, created_at, updated_at
      FROM estados_publicacion WHERE id = ${id}
    `;
    const rows = await this.db.query<EstadoPublicacion>(q);
    return rows[0] ?? null;
  }

  async update(id: number, changes: UpdateEstadoInput): Promise<EstadoPublicacion | null> {
    const fields: string[] = [];
    const values: any[] = [];

    const setCol = (col: string, val: any) => {
      fields.push(`${col} = $${fields.length + 1}`);
      values.push(val);
    };

    if (changes.nombre !== undefined) setCol('nombre', changes.nombre);
    if (changes.descripcion !== undefined) setCol('descripcion', changes.descripcion);

    if (!fields.length) return this.findById(id);

    const text = `UPDATE estados_publicacion SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = $${fields.length + 1} RETURNING id, nombre, descripcion, created_at, updated_at`;
    const rows = await this.db.query<EstadoPublicacion>({ text, values: [...values, id] });
    return rows[0] ?? null;
  }

  async remove(id: number): Promise<void> {
    const q = this.db.sql`DELETE FROM estados_publicacion WHERE id = ${id}`;
    await this.db.query(q);
  }
}
