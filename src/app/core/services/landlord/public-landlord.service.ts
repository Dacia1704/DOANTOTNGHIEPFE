import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '@environments/environment';
import { ApiResponse, PageResponse } from '@model/api-response';
import {
  LandlordContactReveal,
  PublicLandlordProfile,
} from '@model/landlord/public-landlord.model';
import { PublicListingList } from '@model/public-listing/public-listing.model';
import { PublicListingResponse } from '@model/public-listing/response/public-listing-response';
import { PublicListingMapper } from '@model/public-listing/public-listing.mapper';
import { Review } from '@model/review/review.model';
import { ReviewResponse } from '@model/review/response/review-response';
import { ReviewMapper } from '@model/review/review.mapper';

interface PublicLandlordProfileResponse {
  id: string;
  fullName: string | null;
  avatarUrl: string | null;
  joinedAt: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  stats: {
    totalProperties: number;
    totalListings: number;
    totalAvailableRooms: number;
    totalViews: number;
    contactReveals: number;
    averageRating: number | null;
    totalReviews: number;
    replyRate: number | null;
    ratingDistribution?: Record<string, number>;
  };
}

@Injectable({ providedIn: 'root' })
export class PublicLandlordService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiUrl}/landlords`;

  getProfile(id: string): Observable<PublicLandlordProfile> {
    return this.http
      .get<ApiResponse<PublicLandlordProfileResponse>>(`${this.api}/${encodeURIComponent(id)}`)
      .pipe(
        map(({ data }) => {
          const dist: Record<number, number> = {};
          for (const star of [5, 4, 3, 2, 1]) {
            dist[star] = Number(data.stats?.ratingDistribution?.[String(star)] ?? 0);
          }
          return {
            id: data.id,
            fullName: data.fullName?.trim() || 'Chủ trọ',
            avatarUrl: data.avatarUrl || null,
            joinedAt: data.joinedAt ? new Date(data.joinedAt) : null,
            phoneVerified: !!data.phoneVerified,
            emailVerified: !!data.emailVerified,
            hasPhone: !!data.hasPhone,
            hasEmail: !!data.hasEmail,
            stats: {
              totalProperties: data.stats?.totalProperties ?? 0,
              totalListings: data.stats?.totalListings ?? 0,
              totalAvailableRooms: data.stats?.totalAvailableRooms ?? 0,
              totalViews: data.stats?.totalViews ?? 0,
              contactReveals: data.stats?.contactReveals ?? 0,
              averageRating: Number(data.stats?.averageRating ?? 0),
              totalReviews: data.stats?.totalReviews ?? 0,
              replyRate: data.stats?.replyRate ?? null,
              ratingDistribution: dist,
            },
          };
        }),
      );
  }

  getListings(id: string, page = 0, size = 12): Observable<PublicListingList> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http
      .get<ApiResponse<PageResponse<PublicListingResponse>>>(
        `${this.api}/${encodeURIComponent(id)}/listings`,
        { params },
      )
      .pipe(
        map(({ data }) => ({
          items: data.data.map((dto) => PublicListingMapper.fromResponse(dto)),
          page: data.currentPage,
          totalPages: data.totalPages,
          total: data.totalElements,
        })),
      );
  }

  getReviews(id: string, page = 0, size = 8, rating?: number | null): Observable<PageResponse<Review>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (rating != null && rating >= 1 && rating <= 5) {
      params = params.set('rating', rating);
    }
    return this.http
      .get<ApiResponse<PageResponse<ReviewResponse>>>(
        `${this.api}/${encodeURIComponent(id)}/reviews`,
        { params },
      )
      .pipe(
        map(({ data }) => ({
          ...data,
          data: data.data.map((dto) => ReviewMapper.fromResponse(dto)),
        })),
      );
  }

  revealContact(
    id: string,
    type: 'ALL' | 'PHONE' | 'EMAIL' = 'ALL',
  ): Observable<LandlordContactReveal> {
    const params = new HttpParams().set('type', type);
    return this.http
      .post<ApiResponse<LandlordContactReveal>>(
        `${this.api}/${encodeURIComponent(id)}/reveal-contact`,
        {},
        { params },
      )
      .pipe(map((response) => response.data));
  }
}
