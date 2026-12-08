export interface UpdatePropertyRequest {
  name: string;
  propertyTypeId: string;
  totalFloors: number | null;
  amenityIds: string[];
}
