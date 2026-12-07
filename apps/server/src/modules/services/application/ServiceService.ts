import type { CreateServiceDTO, ServiceDTO, UpdateServiceDTO } from "@bookly/shared";
import { NotFoundError } from "../../../core/errors/AppError.js";
import type { IUnitOfWork } from "../../../core/interfaces/IUnitOfWork.js";
import type { IServiceRepository, ServiceRecord } from "../domain/IServiceRepository.js";

function toDTO(service: ServiceRecord): ServiceDTO {
  return {
    id: service.id,
    name: service.name,
    description: service.description,
    durationMinutes: service.durationMinutes,
    price: service.price,
    isActive: service.isActive,
    createdAt: service.createdAt.toISOString(),
    updatedAt: service.updatedAt.toISOString(),
  };
}

export class ServiceService {
  constructor(
    private readonly services: Pick<IServiceRepository, "findActiveById" | "list">,
    private readonly unitOfWork: IUnitOfWork,
  ) {}

  async listPublic() {
    return (await this.services.list(true)).map(toDTO);
  }

  async getPublicById(id: string) {
    const service = await this.services.findActiveById(id);
    if (!service) throw new NotFoundError();
    return toDTO(service);
  }

  async listAdmin() {
    return (await this.services.list(false)).map(toDTO);
  }

  async create(input: CreateServiceDTO) {
    return toDTO(await this.unitOfWork.execute(({ services }) => services.create(input)));
  }

  async update(id: string, input: UpdateServiceDTO) {
    return this.unitOfWork.execute(async ({ services }) => {
      if (!(await services.lockById(id))) throw new NotFoundError();
      return toDTO(await services.update(id, input));
    });
  }

  async deactivate(id: string) {
    await this.unitOfWork.execute(async ({ services }) => {
      const service = await services.lockById(id);
      if (!service) throw new NotFoundError();
      if (service.isActive) await services.update(id, { isActive: false });
    });
  }
}
