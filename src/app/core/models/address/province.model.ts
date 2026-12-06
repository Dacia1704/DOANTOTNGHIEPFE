export interface ProvinceResponse {
  id: string;
  code: string;
  name: string;
  centroidLat?: number | null;
  centroidLng?: number | null;
}

export interface Province {
  id: string;
  code: string;
  name: string;
  centroidLat?: number | null;
  centroidLng?: number | null;
}
