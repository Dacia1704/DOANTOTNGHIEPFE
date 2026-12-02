import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Listing } from '@model/billing/billing.model';
import { ListingService } from '@services/listing/listing.service';
import { BillingStatusComponent } from '@shared/components/billing-status/billing-status.component';
import { PropertyLocationComponent } from '@shared/components/property-location/property-location.component';
import { BillingUtils } from '@shared/utils/billing-utils';

@Component({
  selector: 'app-admin-listing-detail-page',
  imports: [CurrencyPipe, FormsModule, RouterLink, BillingStatusComponent, PropertyLocationComponent],
  templateUrl: './admin-listing-detail-page.component.html',
  styleUrl: './admin-listing-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminListingDetailPageComponent {
  private readonly service = inject(ListingService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);

  readonly ui = BillingUtils;
  readonly listing = signal<Listing | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');

  rejectionReason = '';
  private id = '';

  readonly rentalModeLabels: Record<string, string> = {
    WHOLE_PROPERTY: 'Cho thuê nguyên căn',
    PER_ROOM: 'Cho thuê theo phòng',
  };

  readonly roomStatusLabels: Record<string, string> = {
    AVAILABLE: 'Còn trống',
    OCCUPIED: 'Đang thuê',
    MAINTENANCE: 'Bảo trì',
  };

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.id = params.get('id') ?? '';
      this.success.set('');
      this.actionError.set('');
      this.rejectionReason = '';
      this.load();
    });
  }

  load(): void {
    if (!this.id) return;
    this.loading.set(true);
    this.error.set('');
    this.service
      .adminById(this.id)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (res) => this.listing.set(res),
        error: (err: { error?: { message?: string } }) =>
          this.error.set(err.error?.message || 'Chưa tải được chi tiết tin đăng.'),
      });
  }

  effectiveStatus(item: Listing): string {
    if (
      (item.status === 'PUBLISHED' && !this.ui.published(item)) ||
      (item.status === 'PENDING' && !this.ui.future(item.pendingExpiresAt))
    ) {
      return 'EXPIRED';
    }
    return item.status;
  }

  fullAddress(prop: Listing['property']): string {
    if (!prop) return '';
    return [prop.addressLine, prop.wardName, prop.provinceName]
      .filter((part): part is string => !!part?.trim())
      .join(', ');
  }

  approve(): void {
    const item = this.listing();
    if (!item || this.busy()) return;
    this.runAction('approve', undefined, 'Đã duyệt tin đăng.');
  }

  reject(): void {
    const item = this.listing();
    if (!item || this.busy()) return;
    const reason = this.rejectionReason.trim();
    if (!reason) {
      this.actionError.set('Vui lòng nhập lý do từ chối tin đăng.');
      return;
    }
    this.runAction('reject', reason, 'Đã từ chối tin đăng.');
  }

  hide(): void {
    const item = this.listing();
    if (!item || this.busy()) return;
    this.runAction('hide', undefined, 'Đã ẩn tin đăng.');
  }

  private runAction(action: 'approve' | 'reject' | 'hide', reason: string | undefined, message: string): void {
    const item = this.listing();
    if (!item) return;
    this.busy.set(true);
    this.actionError.set('');
    this.success.set('');
    this.service
      .action(item.id, action, reason)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.success.set(message);
          this.rejectionReason = '';
          this.load();
        },
        error: (err: { error?: { message?: string } }) =>
          this.actionError.set(err.error?.message || 'Không thể thực hiện thao tác trên tin đăng.'),
      });
  }
}
