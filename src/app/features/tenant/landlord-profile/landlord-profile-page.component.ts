import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PublicLandlordProfile } from '@model/landlord/public-landlord.model';
import { PublicListingList } from '@model/public-listing/public-listing.model';
import { Review } from '@model/review/review.model';
import { PublicLandlordService } from '@services/landlord/public-landlord.service';
import { ChatWidgetService } from '@services/chat/chat-widget.service';
import { AuthService } from '@services/auth/auth.service';
import { BillingPagerComponent } from '@shared/components/billing-pager/billing-pager.component';
import { ImageUtils } from '@shared/utils/image-utils';
import { RoomGridComponent } from '../landing/components/room-grid/room-grid.component';
import { catchError, finalize, of } from 'rxjs';

@Component({
  selector: 'app-landlord-profile-page',
  imports: [CommonModule, RouterLink, DatePipe, DecimalPipe, RoomGridComponent, BillingPagerComponent],
  templateUrl: './landlord-profile-page.component.html',
  styleUrl: './landlord-profile-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandlordProfilePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly landlordService = inject(PublicLandlordService);
  private readonly chatWidget = inject(ChatWidgetService);
  private readonly auth = inject(AuthService);
  private readonly destroy = inject(DestroyRef);

  readonly images = ImageUtils;
  readonly landlordId = signal('');
  readonly profile = signal<PublicLandlordProfile | null>(null);
  readonly profileLoading = signal(true);
  readonly profileError = signal('');

  readonly contactRevealed = signal(false);
  readonly contactLoading = signal(false);
  readonly phone = signal<string | null>(null);
  readonly email = signal<string | null>(null);
  readonly contactError = signal('');

  readonly ownProfile = computed(() => this.auth.session()?.id === this.landlordId());
  readonly firstListingId = computed(() => this.listings()?.items?.[0]?.id ?? '');

  readonly listings = signal<PublicListingList | null>(null);
  readonly listingsLoading = signal(false);
  readonly listingPage = signal(0);

  readonly reviews = signal<Review[]>([]);
  readonly reviewsTotal = signal(0);
  readonly reviewsTotalPages = signal(0);
  readonly reviewsLoading = signal(false);
  readonly reviewPage = signal(0);
  readonly selectedStar = signal<number | null>(null);

  readonly stars = [5, 4, 3, 2, 1];
  readonly Math = Math;

  readonly initials = computed(() =>
    this.initialsOf(this.profile()?.fullName || 'CT', 'CT'),
  );

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      const id = params.get('id')?.trim() ?? '';
      if (!id) {
        this.profileError.set('Không tìm thấy thông tin chủ trọ.');
        this.profileLoading.set(false);
        return;
      }
      this.landlordId.set(id);
      this.selectedStar.set(null);
      this.resetContactState();
      this.loadProfile(id);
      this.loadListings(id, 0);
      this.loadReviews(id, 0);
    });
  }

  private resetContactState(): void {
    this.contactRevealed.set(false);
    this.contactLoading.set(false);
    this.phone.set(null);
    this.email.set(null);
    this.contactError.set('');
  }

  loadProfile(id = this.landlordId()): void {
    this.profileLoading.set(true);
    this.profileError.set('');
    this.landlordService
      .getProfile(id)
      .pipe(
        catchError(() => {
          this.profileError.set('Không tải được hồ sơ chủ trọ. Vui lòng thử lại.');
          return of(null);
        }),
        finalize(() => this.profileLoading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((data) => {
        if (data) this.profile.set(data);
      });
  }

  loadListings(id = this.landlordId(), page = this.listingPage()): void {
    this.listingPage.set(page);
    this.listingsLoading.set(true);
    this.landlordService
      .getListings(id, page, 9)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.listingsLoading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((data) => {
        if (data) this.listings.set(data);
      });
  }

  loadReviews(id = this.landlordId(), page = this.reviewPage()): void {
    this.reviewPage.set(page);
    this.reviewsLoading.set(true);
    this.landlordService
      .getReviews(id, page, 6, this.selectedStar())
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.reviewsLoading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((data) => {
        if (!data) return;
        this.reviews.set(data.data);
        this.reviewsTotal.set(data.totalElements);
        this.reviewsTotalPages.set(data.totalPages);
      });
  }

  toggleStarFilter(star: number): void {
    const next = this.selectedStar() === star ? null : star;
    this.selectedStar.set(next);
    this.loadReviews(this.landlordId(), 0);
  }

  clearStarFilter(): void {
    if (this.selectedStar() == null) return;
    this.selectedStar.set(null);
    this.loadReviews(this.landlordId(), 0);
  }

  revealContact(): void {
    const id = this.landlordId();
    if (!id || this.contactLoading() || this.contactRevealed()) return;
    this.contactLoading.set(true);
    this.contactError.set('');
    this.landlordService
      .revealContact(id, 'ALL')
      .pipe(
        finalize(() => this.contactLoading.set(false)),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (res) => {
          this.phone.set(res.phone);
          this.email.set(res.email);
          this.contactRevealed.set(true);
          this.updateRevealStat(res.contactReveals);
        },
        error: () => this.contactError.set('Không lấy được thông tin liên hệ. Vui lòng thử lại.'),
      });
  }

  chatWithLandlord(): void {
    const listingId = this.firstListingId();
    if (!listingId || this.ownProfile()) return;
    this.chatWidget.openListing(listingId);
  }

  private updateRevealStat(contactReveals: number): void {
    this.profile.update((current) =>
      current
        ? { ...current, stats: { ...current.stats, contactReveals } }
        : current,
    );
  }

  readonly ratingPercent = computed(() => {
    const stats = this.profile()?.stats;
    if (!stats || stats.totalReviews <= 0) return 0;
    return Math.min(100, Math.round((stats.averageRating / 5) * 100));
  });

  readonly avgRoomsPerProperty = computed(() => {
    const stats = this.profile()?.stats;
    if (!stats || stats.totalProperties <= 0) return 0;
    return Math.round((stats.totalAvailableRooms / stats.totalProperties) * 10) / 10;
  });

  distributionPercent(star: number): number {
    const stats = this.profile()?.stats;
    if (!stats || stats.totalReviews <= 0) return 0;
    const count = stats.ratingDistribution[star] ?? 0;
    return Math.round((count / stats.totalReviews) * 100);
  }

  reviewerInitials(name: string): string {
    return this.initialsOf(name, 'NT');
  }

  private initialsOf(name: string, fallback: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return fallback;
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
}
