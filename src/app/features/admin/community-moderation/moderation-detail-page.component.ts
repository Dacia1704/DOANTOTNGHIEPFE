import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ModerationCase, ModerationStatus } from '@model/community/community.model';
import { ModerationService } from '@services/community/moderation.service';

@Component({
  selector: 'app-moderation-detail-page',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './moderation-detail-page.component.html',
  styleUrl: './moderation-detail-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationDetailPageComponent {
  private readonly service = inject(ModerationService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);

  readonly item = signal<ModerationCase | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');

  decisionStatus: ModerationStatus = 'VISIBLE';
  decisionReason = '';
  private id = '';

  readonly targetLabels: Record<string, string> = {
    POST: 'Bài viết cộng đồng',
    POST_COMMENT: 'Bình luận bài viết',
    REVIEW: 'Đánh giá',
  };

  readonly statusLabels: Record<ModerationStatus, string> = {
    VISIBLE: 'Đang hiển thị',
    PENDING: 'Chờ duyệt',
    RESTRICTED: 'Bị hạn chế',
    HIDDEN: 'Đã ẩn',
    REMOVED: 'Đã gỡ',
  };

  readonly sourceLabels: Record<string, string> = {
    AUTO_FILTER: 'Bộ lọc tự động',
    USER_REPORT: 'Người dùng báo cáo',
    AUTHOR_RESUBMIT: 'Tác giả đề nghị xét lại',
  };

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.id = params.get('id') ?? '';
      this.success.set('');
      this.actionError.set('');
      this.load();
    });
  }

  load(): void {
    if (!this.id) return;
    this.loading.set(true);
    this.error.set('');
    this.service
      .caseById(this.id)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (c) => {
          this.item.set(c);
          this.decisionStatus = c.status === 'PENDING' ? 'VISIBLE' : c.status;
          this.decisionReason = c.reason || '';
        },
        error: (err: { error?: { message?: string } }) =>
          this.error.set(err.error?.message || 'Chưa tải được hồ sơ kiểm duyệt.'),
      });
  }

  submitDecision(): void {
    const c = this.item();
    if (!c || this.busy()) return;
    const reason = this.decisionReason.trim();
    if (!reason) {
      this.actionError.set('Vui lòng nhập lý do quyết định kiểm duyệt.');
      return;
    }
    this.busy.set(true);
    this.actionError.set('');
    this.success.set('');
    this.service
      .decide(c.id, this.decisionStatus, reason, c.contentVersion)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.success.set('Đã cập nhật quyết định kiểm duyệt.');
          this.load();
        },
        error: (err: { error?: { message?: string } }) =>
          this.actionError.set(err.error?.message || 'Không thể lưu quyết định kiểm duyệt.'),
      });
  }
}
