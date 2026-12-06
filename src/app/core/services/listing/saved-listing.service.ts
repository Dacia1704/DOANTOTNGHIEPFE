import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, map } from 'rxjs';
import { environment } from '@environments/environment';
import { ApiResponse, PageResponse } from '@model/api-response';
import { PublicListingMapper } from '@model/public-listing/public-listing.mapper';
import { PublicListing, PublicListingList } from '@model/public-listing/public-listing.model';
import { PublicListingResponse } from '@model/public-listing/response/public-listing-response';
import { AuthService } from '@services/auth/auth.service';

@Injectable({ providedIn: 'root' })
export class SavedListingService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = `${environment.apiUrl}/listings`;

  private readonly _savedIds = signal<ReadonlySet<string>>(new Set());
  private loadedForSession = false;

  readonly savedIds = this._savedIds.asReadonly();

  constructor() {
    effect(() => {
      if (!this.auth.isLoggedIn()) {
        this.loadedForSession = false;
        this._savedIds.set(new Set());
      }
    });
  }

  ensureLoaded(): void {
    if (!this.auth.isLoggedIn() || this.loadedForSession) {
      return;
    }
    this.loadedForSession = true;
    this.http.get<ApiResponse<string[]>>(`${this.api}/saved/ids`).subscribe({
      next: ({ data }) => this._savedIds.set(new Set(data ?? [])),
      error: () => {
        this.loadedForSession = false;
      },
    });
  }

  isSaved(listingId: string): boolean {
    this.ensureLoaded();
    return this._savedIds().has(listingId);
  }

  toggle(listingId: string, redirectUrl?: string): void {
    if (!this.auth.isLoggedIn()) {
      void this.router.navigate(['/login'], {
        queryParams: { redirect: redirectUrl || this.router.url || '/' },
      });
      return;
    }
    this.ensureLoaded();
    const currentlySaved = this._savedIds().has(listingId);
    const next = new Set(this._savedIds());
    if (currentlySaved) {
      next.delete(listingId);
    } else {
      next.add(listingId);
    }
    this._savedIds.set(next);

    const request$ = currentlySaved
      ? this.http.delete<ApiResponse<void>>(`${this.api}/${encodeURIComponent(listingId)}/save`)
      : this.http.post<ApiResponse<void>>(`${this.api}/${encodeURIComponent(listingId)}/save`, {});

    request$.subscribe({
      error: () => {
        const rollback = new Set(this._savedIds());
        if (currentlySaved) {
          rollback.add(listingId);
        } else {
          rollback.delete(listingId);
        }
        this._savedIds.set(rollback);
      },
    });
  }

  list(page = 0, size = 12): Observable<PublicListingList> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http
      .get<ApiResponse<PageResponse<PublicListingResponse>>>(`${this.api}/saved`, { params })
      .pipe(
        map(({ data }) => {
          const items: PublicListing[] = data.data.map((dto) =>
            PublicListingMapper.fromResponse(dto),
          );
          const ids = new Set(this._savedIds());
          for (const item of items) {
            ids.add(item.id);
          }
          this._savedIds.set(ids);
          this.loadedForSession = true;
          return {
            items,
            page: data.currentPage,
            totalPages: data.totalPages,
            total: data.totalElements,
          };
        }),
      );
  }
}
