import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { UserStatus } from '@model/auth/auth.model';
import { ROLE_LABELS, STATUS_LABELS, UserOverview, UserProfile } from '@model/user/user.model';
import { UserService } from '@services/identity/user.service';

@Component({
  selector: 'app-user-detail-page',
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './user-detail-page.component.html',
  styleUrl: './user-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserDetailPageComponent {
  private readonly service = inject(UserService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  readonly roleLabels = ROLE_LABELS;
  readonly statusLabels = STATUS_LABELS;
  readonly user = signal<UserProfile | null>(null);
  readonly overview = signal<UserOverview | null>(null);
  readonly loading = signal(false);

  readonly agreementStatusLabels: Record<string, string> = {
    DRAFT: 'Nháp',
    PENDING_CONFIRMATION: 'Chờ xác nhận',
    ACTIVE: 'Đang thuê',
    ENDED: 'Đã kết thúc',
    CANCELLED: 'Đã hủy',
  };

  readonly listingStatusLabels: Record<string, string> = {
    PENDING: 'Chờ duyệt',
    PUBLISHED: 'Đang hiển thị',
    REJECTED: 'Từ chối',
    HIDDEN: 'Đã ẩn',
    EXPIRED: 'Hết hạn',
  };

  readonly reportStatusLabels: Record<string, string> = {
    PENDING: 'Chờ tiếp nhận',
    PROCESSING: 'Đang xử lý',
    RESOLVED: 'Đã xử lý',
    REJECTED: 'Từ chối',
  };
  readonly busy = signal(false);
  readonly confirmDelete = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    phone: ['', Validators.pattern(/^(|(\+84|84|0)[0-9]{9})$/)],
    citizenId: ['', Validators.maxLength(20)],
    status: ['ACTIVE' as UserStatus, Validators.required],
  });

  private id = '';

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.id = params.get('id') ?? '';
      this.success.set('');
      this.actionError.set('');
      this.confirmDelete.set(false);
      this.load();
    });
  }

  load(): void {
    if (!this.id) return;
    this.loading.set(true);
    this.error.set('');
    this.service
      .getById(this.id)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (profile) => {
          this.user.set(profile);
          this.form.reset({
            fullName: profile.fullName,
            email: profile.email,
            phone: profile.phone,
            citizenId: profile.citizenId,
            status: profile.status,
          });
        },
        error: (err: { error?: { message?: string } }) =>
          this.error.set(err.error?.message || 'Chưa tải được hồ sơ người dùng.'),
      });

    this.service
      .getOverview(this.id)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (data) => this.overview.set(data),
        error: () => this.overview.set(null),
      });
  }

  save(): void {
    const current = this.user();
    if (!current || this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.actionError.set('');
    this.success.set('');
    const values = this.form.getRawValue();
    this.service
      .updateUser(current.id, {
        ...values,
        fullName: values.fullName.trim(),
        email: values.email.trim(),
      })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.user.set(updated);
          this.success.set('Đã cập nhật thông tin người dùng.');
        },
        error: (err: { status?: number; error?: { message?: string } }) =>
          this.actionError.set(
            err.error?.message ||
              (err.status === 403
                ? 'Bạn không có quyền thực hiện thao tác này.'
                : 'Không thể cập nhật thông tin người dùng.'),
          ),
      });
  }

  remove(): void {
    const current = this.user();
    if (!current || this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service
      .deleteUser(current.id)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => void this.router.navigate(['/admin/users']),
        error: (err: { status?: number; error?: { message?: string } }) =>
          this.actionError.set(
            err.error?.message ||
              (err.status === 403
                ? 'Bạn không có quyền xóa tài khoản này.'
                : 'Không thể xóa người dùng.'),
          ),
      });
  }
}
