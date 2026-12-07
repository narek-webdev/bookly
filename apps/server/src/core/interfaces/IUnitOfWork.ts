import type { IBookingRepository } from "../../modules/bookings/domain/IBookingRepository.js";
import type { IServiceRepository } from "../../modules/services/domain/IServiceRepository.js";
import type { ISlotRepository } from "../../modules/slots/domain/ISlotRepository.js";

export interface ITransactionContext {
  services: IServiceRepository;
  slots: ISlotRepository;
  bookings: IBookingRepository;
}

export interface IUnitOfWork {
  execute<T>(operation: (context: ITransactionContext) => Promise<T>): Promise<T>;
}
