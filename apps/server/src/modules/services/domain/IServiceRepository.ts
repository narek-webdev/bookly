import type { CreateServiceDTO, UpdateServiceDTO } from "@bookly/shared";

export interface ServiceRecord extends CreateServiceDTO {
  id: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IServiceRepository {
  findActiveById(id: string): Promise<ServiceRecord | null>;
  list(activeOnly: boolean): Promise<ServiceRecord[]>;
  lockById(id: string): Promise<ServiceRecord | null>;
  create(input: CreateServiceDTO): Promise<ServiceRecord>;
  update(id: string, input: UpdateServiceDTO): Promise<ServiceRecord>;
}
