import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  input,
  output,
} from '@angular/core';
import { ManagementTableCellDirective } from './management-table-cell.directive';

export interface ManagementTableColumn<T> {
  key: string;
  label: string;
  value?: (row: T) => string | number | null | undefined;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

/** Pagination is controlled by the caller; rows may come from a server or local data. */
export interface ManagementTablePagination {
  page: number;
  total: number;
  totalPages: number;
}

@Component({
  selector: 'app-management-table',
  imports: [NgTemplateOutlet],
  templateUrl: './management-table.component.html',
  styleUrl: './management-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagementTableComponent<T> {
  readonly rows = input.required<readonly T[]>();
  readonly columns = input.required<readonly ManagementTableColumn<T>[]>();
  readonly rowKey = input.required<(row: T) => string | number>();
  readonly caption = input.required<string>();
  readonly stackOnNarrow = input(false);
  readonly clickableRows = input(false);
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly error = input('');
  readonly emptyMessage = input('Chưa có dữ liệu');
  readonly emptyDescription = input('');
  readonly pagination = input<ManagementTablePagination | null>(null);
  readonly pageSize = input(10);
  readonly pageSizeOptions = [10, 20, 30] as const;
  readonly pageSizeChange = output<number>();
  readonly pageChange = output<number>();
  readonly rowClick = output<T>();
  readonly rowDblClick = output<T>();
  readonly retry = output<void>();
  readonly cells = contentChildren(ManagementTableCellDirective);
  readonly pageNumbers = computed(() => {
    const data = this.pagination();
    if (!data || data.totalPages <= 0) return [];
    const total = data.totalPages;
    const maxVisible = 5;
    if (total <= maxVisible) return Array.from({ length: total }, (_, i) => i);
    let start = Math.max(0, data.page - Math.floor(maxVisible / 2));
    if (start + maxVisible > total) start = total - maxVisible;
    return Array.from({ length: maxVisible }, (_, i) => start + i);
  });

  cellTemplate(key: string) {
    return this.cells().find((cell) => cell.column() === key)?.template ?? null;
  }

  handleRowClick(event: MouseEvent, row: T): void {
    if (!this.clickableRows() || this.disabled() || event.defaultPrevented) return;

    const target = event.target;
    if (
      target instanceof Element &&
      target.closest(
        'a[href], button, input, select, textarea, label, summary, [contenteditable], [role="button"], [role="link"]',
      )
    ) {
      return;
    }
    this.rowClick.emit(row);
  }

  changePageSize(value: string): void {
    const size = Number(value);
    if (
      this.loading() ||
      this.disabled() ||
      !this.pageSizeOptions.some((option) => option === size) ||
      size === this.pageSize()
    )
      return;
    this.pageSizeChange.emit(size);
  }

  changePage(page: number): void {
    const pagination = this.pagination();
    if (
      !pagination ||
      this.loading() ||
      this.disabled() ||
      page < 0 ||
      page >= pagination.totalPages ||
      page === pagination.page
    )
      return;
    this.pageChange.emit(page);
  }
}
