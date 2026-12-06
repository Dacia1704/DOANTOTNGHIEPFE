import { DatePipe, DecimalPipe, JsonPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AiAdminMetrics } from '@model/ai/ai-admin.model';
import { AiService } from '@services/ai/ai.service';

@Component({
  selector: 'app-ai-management',
  imports: [DatePipe, DecimalPipe, JsonPipe],
  templateUrl: './ai-management.component.html',
  styleUrl: './ai-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiManagementComponent implements OnInit {
  private readonly ai = inject(AiService);
  private readonly toast = inject(MatSnackBar);

  readonly presets = [
    { days: 1, label: '24 giờ' },
    { days: 7, label: '7 ngày' },
    { days: 30, label: '30 ngày' },
  ];

  readonly days = signal(7);
  readonly loading = signal(true);
  readonly syncing = signal(false);
  readonly error = signal('');
  readonly data = signal<AiAdminMetrics | null>(null);

  readonly breakerEntries = computed(() => {
    const breakers = this.data()?.system.breakers;
    if (!breakers) return [];
    return Object.entries(breakers).map(([name, state]) => ({
      name,
      open: state.open,
      failures: state.failures,
    }));
  });

  readonly feedbackRate = computed(() => {
    const chat = this.data()?.chatbot;
    if (!chat) return null;
    const total = chat.feedback_up + chat.feedback_down;
    if (total === 0) return null;
    return Math.round((chat.feedback_up / total) * 100);
  });

  ngOnInit(): void {
    this.load();
  }

  selectDays(days: number): void {
    if (this.days() === days) return;
    this.days.set(days);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.ai.getAdminMetrics(this.days()).subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          err?.error?.detail || 'Không thể kết nối AI Service. Kiểm tra dịch vụ FastAPI (:8000).',
        );
        this.loading.set(false);
      },
    });
  }

  triggerSync(force = false): void {
    if (this.syncing()) return;
    this.syncing.set(true);
    this.ai.syncEmbeddings(force).subscribe({
      next: (res) => {
        this.syncing.set(false);
        this.toast.open(
          `Đồng bộ xong: ${res.embedded} mới, ${res.unchanged} giữ nguyên, ${res.removed} đã xóa (${res.loaded_vectors} vectors).`,
          'Đóng',
          { duration: 4500 },
        );
        this.load();
      },
      error: (err) => {
        this.syncing.set(false);
        this.toast.open(err?.error?.detail || 'Đồng bộ embedding thất bại.', 'Đóng', {
          duration: 4500,
        });
      },
    });
  }

  reasonLabel(reason: string): string {
    switch (reason) {
      case 'WRONG_FILTER':
        return 'Lọc sai nhu cầu';
      case 'IRRELEVANT':
        return 'Kết quả chưa phù hợp';
      case 'SLOW':
        return 'Phản hồi chậm';
      default:
        return 'Lý do khác';
    }
  }
}
