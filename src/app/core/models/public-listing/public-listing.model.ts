import { Property } from '../property/property.model';
import { RoomAmenity } from '../room/room.model';
export interface PublicListing {
  aiDifferences?: string[];
  id: string;
  listingId: string;
  listingTitle: string;
  listingDescription: string;
  publishedAt: Date;
  expiresAt: Date;
  priorityLevel: number;
  propertyName: string;
  rentalMode: 'WHOLE' | 'BY_ROOM';
  landlordId: string;
  landlordName: string;
  property: Property;
  price: number;
  thumbnail: string;
  fullAddress: string;
  categoryLabel: string;
  extraLabel: string;
  amenities: RoomAmenity[];
}
export interface PublicListingList {
  rankingSession?: string;
  items: PublicListing[];
  page: number;
  totalPages: number;
  total: number;
}
export interface ListingPriceStatistics {
  areaId: string;
  areaName: string;
  averagePrice: number;
  roomCount: number;
}
