import { CreateRoomRequest } from './create-room-request';

export interface UpdateRoomRequest extends Omit<CreateRoomRequest, 'floorNumber'> {
  floorNumber: number | null;
}
