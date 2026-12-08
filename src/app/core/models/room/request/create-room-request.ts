import { RoomRentalStatus } from '../room.model';

export interface CreateRoomRequest {
  roomTypeId: string;
  price: number;
  electricityPrice: number;
  waterPrice: number;
  serviceFee: number;
  defaultDeposit: number;
  areaM2: number;
  maxOccupants: number;
  propertyId: string;
  roomNumber: string;
  floorNumber: number;
  rentalStatus: RoomRentalStatus;
  amenityIds: string[];
}
