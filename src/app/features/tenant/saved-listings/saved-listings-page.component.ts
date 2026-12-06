import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicListing } from '@model/public-listing/public-listing.model';
import { SavedListingService } from '@services/listing/saved-listing.service';
import { RoomCardComponent } from '../landing/components/room-card/room-card.component';

@Component({
  selector: 'app-saved-listings-page',
  imports: [RouterLink, RoomCardComponent],
  templateUrl: './saved-listings-page.component.html',
  styleUrl: './saved-listings-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavedListingsPageComponent implements OnInit {
  private readonly savedService = inject(SavedListingService);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly rawItems = signal<PublicListing[]>([]);
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly total = signal(0);

  readonly items = computed(() => {
    const ids = this.savedService.savedIds();
    return this.rawItems().filter((item) => ids.has(item.id));
  });

  ngOnInit(): void {
    this.load(0);
  }

  load(targetPage = this.page()): void {
    this.loading.set(true);
    this.error.set('');
    this.savedService.list(targetPage, 12).subscribe({
      next: (res) => {
        this.rawItems.set(res.items);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.total.set(res.total);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Không thể tải danh sách tin đã lưu. Vui lòng thử lại.');
        this.loading.set(false);
      },
    });
  }

  goToPage(targetPage: number): void {
    if (targetPage < 0 || targetPage >= this.totalPages() || targetPage === this.page()) {
      return;
    }
    this.load(targetPage);
  }
}
