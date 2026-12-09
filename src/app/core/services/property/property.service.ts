import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { environment } from '@environments/environment';
import { ApiResponse, PageResponse } from '@model/api-response';
import { PropertyResponse } from '@model/property/response/property-response';
import { CreatePropertyRequest } from '@model/property/request/create-property-request';
import { UpdatePropertyLocationRequest } from '@model/property/request/update-property-location-request';
import { UpdatePropertyRequest } from '@model/property/request/update-property-request';
import { Property, PropertyList } from '@model/property/property.model';
import { PropertyMapper } from '@model/property/property.mapper';
import { RoomImageResponse } from '@model/room/response/room-response';
import { RoomImage } from '@model/room/room.model';

@Injectable({ providedIn: 'root' })
export class PropertyService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/properties`;

  getMine(page = 0, size = 6, keyword = ''): Observable<PropertyList> {
    return this.http
      .get<ApiResponse<PageResponse<PropertyResponse>>>(`${this.api}/mine`, {
        params: keyword ? { page, size, keyword } : { page, size },
      })
      .pipe(
        map(({ data }) => ({
          items: data.data.map((dto) => PropertyMapper.fromResponse(dto)),
          page: data.currentPage,
          totalPages: data.totalPages,
          total: data.totalElements,
        })),
      );
  }
  getAllMine(): Observable<Property[]> {
    return this.getMine(0, 100).pipe(
      expand((page) =>
        page.page + 1 < page.totalPages ? this.getMine(page.page + 1, 100) : EMPTY,
      ),
      reduce((items, page) => [...items, ...page.items], [] as Property[]),
    );
  }
  getById(id: string): Observable<Property> {
    return this.http
      .get<ApiResponse<PropertyResponse>>(`${this.api}/${encodeURIComponent(id)}`)
      .pipe(map((res) => PropertyMapper.fromResponse(res.data)));
  }
  create(request: CreatePropertyRequest): Observable<Property> {
    return this.http
      .post<ApiResponse<PropertyResponse>>(this.api, request)
      .pipe(map((res) => PropertyMapper.fromResponse(res.data)));
  }
  update(id: string, request: UpdatePropertyRequest): Observable<Property> {
    return this.http
      .put<ApiResponse<PropertyResponse>>(`${this.api}/${encodeURIComponent(id)}`, request)
      .pipe(map((res) => PropertyMapper.fromResponse(res.data)));
  }
  updateLocation(id: string, request: UpdatePropertyLocationRequest): Observable<Property> {
    return this.http
      .put<ApiResponse<PropertyResponse>>(`${this.api}/${encodeURIComponent(id)}/location`, request)
      .pipe(map((res) => PropertyMapper.fromResponse(res.data)));
  }
  uploadImages(id: string, files: File[]): Observable<RoomImage[]> {
    const body = new FormData();
    for (const file of files) {
      body.append('files', file);
    }
    return this.http
      .post<ApiResponse<RoomImageResponse[]>>(`${this.api}/${encodeURIComponent(id)}/images`, body)
      .pipe(map(({ data }) => data.map(PropertyMapper.imageFromResponse)));
  }

  deleteImage(id: string, imageId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(
        `${this.api}/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}`,
      )
      .pipe(map(() => undefined));
  }

  delete(id: string): Observable<void> {
    return this.http
      .delete<ApiResponse<void>>(`${this.api}/${encodeURIComponent(id)}`)
      .pipe(map(() => undefined));
  }
}
