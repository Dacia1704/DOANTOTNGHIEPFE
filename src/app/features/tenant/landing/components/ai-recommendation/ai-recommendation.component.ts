import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { AiService } from '@services/ai/ai.service';
import { AuthService } from '@services/auth/auth.service';
import { TenantPreferencesService } from '@services/identity/tenant-preferences.service';
import { AmenityService } from '@services/room/amenity.service';
import { AiListingItem } from '@model/ai/ai.model';
import { AiListingCardsComponent } from '@shared/components/ai-listing-cards/ai-listing-cards.component';

@Component({
  selector: 'app-ai-recommendation',
  imports: [AiListingCardsComponent],
  templateUrl: './ai-recommendation.component.html',
  styleUrl: './ai-recommendation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiRecommendationComponent {
  readonly auth = inject(AuthService);
  private readonly ai = inject(AiService);
  private readonly tenantPreferences = inject(TenantPreferencesService);
  private readonly amenityService = inject(AmenityService);
  private readonly reload = signal(0);
  readonly items = signal<AiListingItem[]>([]);
  readonly preferredAmenityNames = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(false);
  readonly error = signal('');
  private requestId = '';
  private seenListingIds: string[] = [];
  private previousItems: AiListingItem[] = [];

  constructor() {
    effect(onCleanup => {
      if (!this.auth.hasPermission('ROLE_TENANT')) {
        this.preferredAmenityNames.set(new Set());
        return;
      }
      const sub = forkJoin({
        prefs: this.tenantPreferences.get(),
        amenities: this.amenityService.getAllAmenities(),
      }).subscribe({
        next: ({ prefs, amenities }) => {
          if (!prefs?.allowPersonalization) {
            this.preferredAmenityNames.set(new Set());
            return;
          }
          const ids = new Set([...(prefs.amenityIds ?? []), ...(prefs.requiredAmenityIds ?? [])]);
          const names = new Set(
            amenities
              .filter(a => ids.has(a.id))
              .map(a => a.name.trim().toLowerCase()),
          );
          this.preferredAmenityNames.set(names);
        },
        error: () => this.preferredAmenityNames.set(new Set()),
      });
      onCleanup(() => sub.unsubscribe());
    });

    effect(onCleanup => {
      this.reload();
      if (!this.auth.hasPermission('ROLE_TENANT')) {
        this.items.set([]);
        this.seenListingIds = [];
        this.previousItems = [];
        return;
      }
      this.items.set([]);
      this.error.set('');
      this.loading.set(true);
      const exclude = [...this.seenListingIds];
      const request = this.ai.getRecommendations(4, 'HOME', exclude).subscribe({
        next: result => {
          this.requestId = result.request_id;
          const mapped = result.items.map(item => ({ ...item, id: item.listing_id }));
          const nextIds = mapped.map(item => item.listing_id);
          const unseenAdded = nextIds.filter(id => !this.seenListingIds.includes(id));
          this.seenListingIds = unseenAdded.length > 0
            ? [...new Set([...this.seenListingIds, ...unseenAdded])].slice(-40)
            : nextIds;

          const displayItems: AiListingItem[] = [...mapped];
          if (displayItems.length < 4 && this.previousItems.length > 0) {
            const currentIds = new Set(displayItems.map(item => item.id));
            const pool = this.previousItems
              .filter(item => !currentIds.has(item.id))
              .sort(() => Math.random() - 0.5);
            displayItems.push(...pool.slice(0, 4 - displayItems.length));
          }

          const mergedPool = new Map<string, AiListingItem>();
          for (const item of [...this.previousItems, ...mapped]) {
            mergedPool.set(item.id, item);
          }
          this.previousItems = [...mergedPool.values()].slice(-40);

          this.items.set(displayItems);
          this.loading.set(false);
          displayItems.forEach((item, index) => this.ai.sendEvent({
            request_id: result.request_id, listing_id: item.id,
            event_type: 'IMPRESSION', position: index + 1, source: 'HOME',
          }).subscribe({ error: () => {} }));
        },
        error: error => {
          this.loading.set(false);
          this.error.set(error?.error?.detail || 'Chưa tải được gợi ý. Vui lòng thử lại.');
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  retry(): void { this.reload.update(value => value + 1); }

  recordClick(listingId: string): void {
    this.ai.sendEvent({ request_id: this.requestId, listing_id: listingId,
      event_type: 'CLICK', source: 'HOME' }).subscribe({ error: () => {} });
  }
}
