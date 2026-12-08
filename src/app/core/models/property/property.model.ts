import { Room, RoomAmenity, RoomImage } from '../room/room.model';
import { PropertyRentalMode } from './request/create-property-request';

export interface Property {
  id: string;
  landlordId?: string;
  name: string;
  storedName?: string;
  propertyTypeId: string;
  propertyTypeName: string;
  rentalMode: PropertyRentalMode;
  rentalModeLabel: string;
  totalFloors: number | null;
  fullAddress: string;
  provinceId?: string;
  provinceName?: string;
  wardId?: string;
  wardName?: string;
  addressLine?: string;
  latitude?: number | null;
  longitude?: number | null;
  amenities: RoomAmenity[];
  images: RoomImage[];
  rooms: Room[];
  availableCount: number;
  rentedCount: number;
  maintenanceCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  createdAt: Date | null;
}
export interface PropertyList {
  items: Property[];
  page: number;
  totalPages: number;
  total: number;
}
