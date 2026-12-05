import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, map, of } from 'rxjs';
import { ChatService } from '@services/chat/chat.service';
import { PublicListingService } from '@services/listing/public-listing.service';
import { TextUtils } from '@shared/utils/text-utils';

export interface PreviewCardData {
  title: string;
  subtitle: string;
  image: string | null;
  host: string;
}

const previewCache = new Map<string, PreviewCardData | null>();

@Component({
  selector: 'app-chat-listing-preview',
  imports: [],
  templateUrl: './chat-listing-preview.component.html',
  styleUrl: './chat-listing-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatListingPreviewComponent {
  readonly listingId = input<string | undefined>(undefined);
  readonly url = input.required<string>();
  readonly mine = input(false);

  private readonly listingApi = inject(PublicListingService);
  private readonly chatApi = inject(ChatService);
  private readonly destroy = inject(DestroyRef);

  readonly preview = signal<PreviewCardData | null>(null);
  readonly loading = signal(false);
  readonly imageFailed = signal(false);

  constructor() {
    effect(() => {
      const id = this.listingId();
      const targetUrl = this.url();
      const cacheKey = id ? `listing:${id}` : `url:${targetUrl}`;
      if (!targetUrl) return;

      this.imageFailed.set(false);
      if (previewCache.has(cacheKey)) {
        this.preview.set(previewCache.get(cacheKey) ?? null);
        this.loading.set(false);
        return;
      }

      this.loading.set(true);
      const request$ = id
        ? this.listingApi.getById(id).pipe(
            map((item): PreviewCardData => {
              const priceText =
                item.price > 0
                  ? `${item.rentalMode === 'BY_ROOM' ? 'Từ ' : ''}${TextUtils.toVnd(item.price, '₫')}/tháng`
                  : 'Liên hệ để biết giá';
              const subtitle = item.fullAddress
                ? `${priceText} · ${item.fullAddress}`
                : priceText;
              return {
                title: item.listingTitle,
                subtitle,
                image: item.thumbnail || null,
                host: this.hostLabel(targetUrl),
              };
            }),
          )
        : this.chatApi.getLinkPreview(targetUrl).pipe(
            map((meta): PreviewCardData | null =>
              meta
                ? {
                    title: meta.title,
                    subtitle: meta.description || '',
                    image: meta.image || null,
                    host: meta.host || this.hostLabel(targetUrl),
                  }
                : null,
            ),
          );

      request$
        .pipe(
          catchError(() => of(null)),
          finalize(() => this.loading.set(false)),
          takeUntilDestroyed(this.destroy),
        )
        .subscribe((data) => {
          previewCache.set(cacheKey, data);
          if ((this.listingId() ? `listing:${this.listingId()}` : `url:${this.url()}`) === cacheKey) {
            this.preview.set(data);
          }
        });
    });
  }

  private hostLabel(rawUrl: string): string {
    try {
      return new URL(rawUrl, window.location.origin).host;
    } catch {
      return window.location.host;
    }
  }
}
