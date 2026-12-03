import { Injectable, InjectionToken, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Coordinates, MapPlace, MapPlaceSuggestion, MapRoute, TravelVehicle } from '@model/maps/maps.model';
import { LocationUtils } from '@shared/utils/location-utils';
import { goongConfig } from '@environments/goong.config';

export const GOONG_CONFIG = new InjectionToken('GOONG_CONFIG', {
  factory: () => goongConfig,
});

interface GoongPrediction {
  place_id?: string;
  description?: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
}

interface GoongPlaceDetail {
  name?: string;
  formatted_address?: string;
  types?: string[];
  geometry?: {
    location?: {
      lat?: number;
      lng?: number;
    };
  };
}

interface GoongDirectionResponse {
  routes?: Array<{
    overview_polyline?: { points?: string };
    legs?: Array<{
      distance?: { text?: string };
      duration?: { text?: string };
    }>;
  }>;
}

@Injectable({ providedIn: 'root' })
export class GoongMapService {
  readonly config = inject(GOONG_CONFIG);
  private readonly document = inject(DOCUMENT);
  private pending?: Promise<typeof import('maplibre-gl')>;

  private requireMapKey(): string {
    const key = this.config.mapTilesKey.trim();
    if (!key) throw new Error('Bản đồ chưa sẵn sàng. Vui lòng cấu hình Goong Map Tiles API key.');
    return key;
  }

  private requireRestKey(): string {
    const key = (this.config.restApiKey || this.config.mapTilesKey).trim();
    if (!key) throw new Error('Tìm kiếm chưa sẵn sàng. Vui lòng cấu hình Goong REST API key.');
    return key;
  }

  load(): Promise<typeof import('maplibre-gl')> {
    try {
      this.requireMapKey();
      return (this.pending ??= import('maplibre-gl')
        .then((library) => {
          // v6 uses an external module worker, with a relative shared module.
          library.setWorkerUrl(
            new URL(
              `assets/maplibre/maplibre-gl-worker.mjs?v=${library.getVersion()}`,
              this.document.baseURI,
            ).href,
          );
          return library;
        })
        .catch((error: unknown) => {
          this.pending = undefined;
          throw error;
        }));
    } catch (error) {
      return Promise.reject(error);
    }
  }

  styleUrl(): string {
    return `https://tiles.goong.io/assets/${encodeURIComponent(this.config.style)}.json?api_key=${encodeURIComponent(this.requireMapKey())}`;
  }

  async search(query: string, signal?: AbortSignal): Promise<MapPlaceSuggestion[]> {
    const url = new URL('https://rsapi.goong.io/v2/place/autocomplete');
    url.searchParams.set('api_key', this.requireRestKey());
    url.searchParams.set('input', query.trim());
    url.searchParams.set('limit', '5');
    const response = await fetch(url, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Không tìm được địa điểm. Vui lòng thử lại sau.');
    const data = (await response.json()) as { predictions?: GoongPrediction[] };
    return (data.predictions ?? []).flatMap((prediction) => {
      const placeId = prediction.place_id?.trim();
      if (!placeId) return [];
      const name = prediction.structured_formatting?.main_text || prediction.description || '';
      const address =
        prediction.description || prediction.structured_formatting?.secondary_text || '';
      return [{ placeId, name, address }];
    });
  }

  async placeDetail(placeId: string, signal?: AbortSignal): Promise<MapPlace | null> {
    const url = new URL('https://rsapi.goong.io/v2/place/detail');
    url.searchParams.set('api_key', this.requireRestKey());
    url.searchParams.set('place_id', placeId);
    const response = await fetch(url, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Không lấy được tọa độ địa điểm. Vui lòng thử lại sau.');
    const data = (await response.json()) as { result?: GoongPlaceDetail };
    const detail = data.result;
    const point = LocationUtils.point(
      detail?.geometry?.location?.lat,
      detail?.geometry?.location?.lng,
    );
    if (!detail || !point) return null;
    const result: MapPlace = {
      ...point,
      name: detail.name || '',
      address: detail.formatted_address || detail.name || '',
    };
    if (
      detail.types?.some(
        (type) => type === 'street_address' || type === 'route' || type === 'premise',
      )
    ) {
      result.addressLine = detail.name || undefined;
    }
    return result;
  }

  async directions(
    origin: Coordinates,
    destination: Coordinates,
    vehicle: TravelVehicle = 'bike',
    signal?: AbortSignal,
  ): Promise<MapRoute | null> {
    const url = new URL('https://rsapi.goong.io/v2/direction');
    url.searchParams.set('api_key', this.requireRestKey());
    url.searchParams.set('origin', `${origin.latitude},${origin.longitude}`);
    url.searchParams.set('destination', `${destination.latitude},${destination.longitude}`);
    url.searchParams.set('vehicle', vehicle);
    const response = await fetch(url, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Không tính được đường đi. Vui lòng thử lại sau.');
    const data = (await response.json()) as GoongDirectionResponse;
    const route = data.routes?.[0];
    const encoded = route?.overview_polyline?.points;
    if (!encoded) return null;
    const coordinates = this.decodePolyline(encoded);
    if (coordinates.length < 2) return null;
    const leg = route.legs?.[0];
    return {
      coordinates,
      distanceText: leg?.distance?.text || '',
      durationText: leg?.duration?.text || '',
      vehicle,
    };
  }

  private decodePolyline(encoded: string): [number, number][] {
    const points: [number, number][] = [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    while (index < encoded.length) {
      let shift = 0;
      let result = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      lat += result & 1 ? ~(result >> 1) : result >> 1;

      shift = 0;
      result = 0;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      lng += result & 1 ? ~(result >> 1) : result >> 1;

      points.push([lng / 1e5, lat / 1e5]);
    }
    return points;
  }
}
