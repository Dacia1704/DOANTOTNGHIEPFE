import { PropertyResponse } from './response/property-response';
import { Property } from './property.model';
import { RoomImageResponse } from '../room/response/room-response';
import { RoomMapper } from '../room/room.mapper';
import { RoomRentalStatus } from '../room/room.model';

export class PropertyMapper {
  static imageFromResponse(image: RoomImageResponse) {
    return {
      ...image,
      sortOrder: image.sortOrder ?? 0,
      createdAt: image.createdAt ? new Date(image.createdAt) : null,
    };
  }

  static fromResponse(dto: PropertyResponse): Property {
    const rooms = RoomMapper.fromResponseList(dto.rooms ?? []).map((room) => ({
      ...room,
      displayName: dto.rentalMode === 'WHOLE' ? 'Toàn bộ cơ sở' : room.displayName,
    }));
    const prices = rooms.map((room) => room.price).filter(Number.isFinite);
    return {
      id: dto.id,
      landlordId: dto.landlordId,
      name: /^Cơ sở [0-9a-f-]{36}$/i.test(dto.name) ? `Cơ sở tại ${dto.addressLine}` : dto.name,
      storedName: dto.name,
      propertyTypeId: dto.propertyTypeId,
      propertyTypeName:
        dto.propertyTypeId === '00000000-0000-0000-0000-000000000011'
          ? 'Chưa phân loại'
          : dto.propertyTypeName,
      rentalMode: dto.rentalMode,
      rentalModeLabel: dto.rentalMode === 'WHOLE' ? 'Cho thuê nguyên căn' : 'Cho thuê từng phòng',
      totalFloors: dto.totalFloors ?? null,
      fullAddress: [dto.addressLine, dto.wardName, dto.provinceName].filter(Boolean).join(', '),
      provinceId: dto.provinceId,
      provinceName: dto.provinceName,
      wardId: dto.wardId,
      wardName: dto.wardName,
      addressLine: dto.addressLine,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      amenities: (dto.amenities ?? []).map((a) => ({ ...a, icon: a.icon || 'check_circle' })),
      images: (dto.images ?? []).map(PropertyMapper.imageFromResponse),
      rooms,
      availableCount: rooms.filter((r) => r.bookingAvailability === 'AVAILABLE').length,
      rentedCount: rooms.filter((r) => r.rentalStatus === RoomRentalStatus.RENTED).length,
      maintenanceCount: rooms.filter((r) => r.rentalStatus === RoomRentalStatus.MAINTENANCE).length,
      minPrice: prices.length ? Math.min(...prices) : null,
      maxPrice: prices.length ? Math.max(...prices) : null,
      createdAt: dto.createdAt ? new Date(dto.createdAt) : null,
    };
  }
}
