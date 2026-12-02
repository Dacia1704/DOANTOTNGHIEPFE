import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  TemplateRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ListingService } from '@services/listing/listing.service';
import { Listing } from '@model/billing/billing.model';
import { BillingUtils } from '@shared/utils/billing-utils';
import { BillingStatusComponent } from '@shared/components/billing-status/billing-status.component';
import {
  ManagementTableComponent,
  ManagementTableColumn,
} from '@shared/components/management-table/management-table.component';
import { ManagementTableCellDirective } from '@shared/components/management-table/management-table-cell.directive';
import { BillingConfirmComponent } from '@shared/components/billing-confirm/billing-confirm.component';
import { ListingEditorComponent } from '../../components/listing-editor/listing-editor.component';
import { BoostAllocationDialogComponent } from '../../../boost/components/boost-allocation-dialog/boost-allocation-dialog.component';
import { PropertyLocationComponent } from '@shared/components/property-location/property-location.component';

@Component({
  selector: 'app-listing-page',
  imports: [
    FormsModule,
    RouterLink,
    BillingStatusComponent,
    ManagementTableComponent,
    ManagementTableCellDirective,
    PropertyLocationComponent,
    MatDialogModule,
  ],
  templateUrl: './listing-page.component.html',
  styleUrl: './listing-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListingPageComponent {
  private readonly api = inject(ListingService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  readonly admin = !!inject(ActivatedRoute).snapshot.data['admin'];

  openAdminDetail(listing: Listing): void {
    void this.router.navigate(['/admin/listings', listing.id]);
  }
  readonly ui = BillingUtils;
  readonly statusFilter = signal('');
  readonly statuses = ['PENDING', 'PUBLISHED', 'REJECTED', 'HIDDEN', 'EXPIRED'];
  readonly items = signal<Listing[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly success = signal('');
  readonly page = signal(0);
  readonly totalPages = signal(0);
  readonly total = signal(0);
  readonly pageSize = signal(10);
  readonly pagination = computed(() => ({
    page: this.page(),
    total: this.total(),
    totalPages: this.totalPages(),
  }));
  readonly listingKey = (listing: Listing) => listing.id;
  readonly columns: readonly ManagementTableColumn<Listing>[] = this.admin
    ? [
        { key: 'listing', label: 'Tin đăng', width: '240px' },
        { key: 'property', label: 'Cơ sở' },
        { key: 'landlord', label: 'Chủ trọ' },
        { key: 'status', label: 'Trạng thái' },
        { key: 'dates', label: 'Thời hạn' },
        { key: 'priority', label: 'Mức ưu tiên' },
        { key: 'actions', label: 'Thao tác', align: 'right' },
      ]
    : [
        { key: 'listing', label: 'Tin đăng', width: '32%' },
        { key: 'status', label: 'Trạng thái' },
        { key: 'dates', label: 'Thời hạn' },
        { key: 'priority', label: 'Mức ưu tiên' },
        { key: 'actions', label: 'Thao tác' },
      ];
  details(listing: Listing, template: TemplateRef<unknown>): void {
    this.dialog.open(template, {
      data: listing,
      width: '820px',
      maxWidth: 'calc(100vw - 24px)',
      maxHeight: 'calc(100dvh - 32px)',
      ariaLabel: 'Chi tiết tin đăng',
      autoFocus: 'dialog',
    });
  }
  constructor() {
    this.load(0);
  }
  load(page = this.page()): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    (this.admin
      ? this.api.admin(page, this.statusFilter() || undefined, this.pageSize())
      : this.api.mine(page, this.pageSize())
    )
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (result) => {
          this.items.set(result.items);
          this.page.set(result.page);
          this.totalPages.set(result.totalPages);
          this.total.set(result.total);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(BillingUtils.error(error));
          this.loading.set(false);
        },
      });
  }
  changePageSize(size: number): void {
    if (this.loading() || this.busy()) return;
    this.pageSize.set(size);
    this.load(0);
  }
  resetFilters(): void {
    this.statusFilter.set('');
    if (this.admin) this.load(0);
  }
  holding(listing: Listing): boolean {
    return (
      BillingUtils.published(listing) ||
      (listing.status === 'PENDING' && BillingUtils.future(listing.pendingExpiresAt))
    );
  }
  locationAddress(listing: Listing): string {
    return [
      listing.property?.addressLine,
      listing.property?.wardName,
      listing.property?.provinceName,
    ]
      .filter(Boolean)
      .join(', ');
  }
  edit(listing?: Listing, reject = false): void {
    this.dialog
      .open(ListingEditorComponent, { width: '640px', maxWidth: '96vw', data: { listing, reject } })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((changed) => {
        if (changed) {
          this.success.set(reject ? 'Đã từ chối tin.' : 'Đã lưu tin đăng.');
          this.load(0);
        }
      });
  }
  action(listing: Listing, action: 'hide' | 'submit' | 'approve'): void {
    if (this.busy()) return;
    const name =
      action === 'hide' ? 'Ẩn tin' : action === 'approve' ? 'Duyệt tin' : 'Gửi duyệt lại';
    this.busy.set(true);
    this.dialog
      .open(BillingConfirmComponent, {
        width: '460px',
        maxWidth: '95vw',
        data: {
          title: name,
          action: name,
          message:
            `${listing.title}\n` +
            (action === 'hide'
              ? 'Tin ngừng hiển thị. Lượt đăng và lượt ưu tiên đã dùng không được hoàn. Hạn gói Boost vẫn tiếp tục tính.'
              : action === 'approve'
                ? 'Tin được kiểm tra lại quyền và hiển thị trong một tháng kể từ lúc duyệt.'
                : 'Tin quay về chờ duyệt tối đa 7 ngày. Lượt đã dùng trong cùng kỳ được giữ; nếu đã được hoàn hoặc sang kỳ mới, hệ thống trừ lượt đăng của kỳ hiện tại.'),
        },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((confirmed) => {
        if (!confirmed) {
          this.busy.set(false);
          return;
        }
        this.api
          .action(listing.id, action)
          .pipe(takeUntilDestroyed(this.destroy))
          .subscribe({
            next: () => {
              this.busy.set(false);
              this.success.set('Đã cập nhật trạng thái tin.');
              this.load();
            },
            error: (error) => {
              this.error.set(BillingUtils.error(error));
              this.busy.set(false);
            },
          });
      });
  }
  priority(listing: Listing, level: number): void {
    if (this.busy() || !BillingUtils.published(listing)) return;
    this.busy.set(true);
    this.error.set('');
    this.api
      .priority(listing.id, level)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.success.set('Đã cập nhật lựa chọn ưu tiên theo gói dịch vụ.');
          this.load();
        },
        error: (error) => {
          this.error.set(BillingUtils.error(error));
          this.busy.set(false);
        },
      });
  }
  allocation(listing: Listing): void {
    this.dialog
      .open(BoostAllocationDialogComponent, {
        width: '680px',
        maxWidth: '96vw',
        data: { listingId: listing.id },
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe((changed) => {
        if (changed) this.load();
      });
  }
}
