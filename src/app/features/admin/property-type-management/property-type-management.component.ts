import { computed } from '@angular/core';
import {
  ManagementTableComponent,
  ManagementTableColumn,
} from '@shared/components/management-table/management-table.component';
import { ManagementTableCellDirective } from '@shared/components/management-table/management-table-cell.directive';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  EMPTY,
  Subject,
  catchError,
  distinctUntilChanged,
  finalize,
  map,
  merge,
  switchMap,
} from 'rxjs';
import { PropertyTypeService } from '@services/property/property-type.service';
import { PropertyType, PropertyTypeList } from '@model/property-type/property-type.model';

@Component({
  selector: 'app-property-type-management',
  imports: [ReactiveFormsModule, ManagementTableComponent, ManagementTableCellDirective],
  templateUrl: './property-type-management.component.html',
  styleUrl: './property-type-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyTypeManagementComponent implements OnInit {
  readonly pageSize = signal(10);
  readonly rowKey = (row: PropertyType) => row.id;
  readonly columns: readonly ManagementTableColumn<PropertyType>[] = [
    { key: 'name', label: 'Tên loại cơ sở', value: (type) => type.name },
    { key: 'description', label: 'Mô tả', value: (type) => type.description || 'Chưa có mô tả' },
    { key: 'actions', label: 'Thao tác' },
  ];
  readonly pagination = computed(() => this.result());
  changePageSize(size: number): void {
    if (this.loading() || this.busy()) return;
    this.pageSize.set(size);
    this.load(0);
  }

  private readonly service = inject(PropertyTypeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pageRequests = new Subject<number>();
  private requestedPage = 0;
  readonly searchControl = inject(FormBuilder).nonNullable.control('');
  readonly result = signal<PropertyTypeList | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');
  readonly editing = signal<PropertyType | null>(null);
  readonly deleting = signal<PropertyType | null>(null);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    description: [''],
  });
  ngOnInit(): void {
    const searchPages = this.searchControl.valueChanges.pipe(
      map((name) => name.trim()),
      distinctUntilChanged(),
      map(() => 0),
    );

    merge(this.pageRequests, searchPages)
      .pipe(
        switchMap((page) => {
          this.requestedPage = page;
          this.loading.set(true);
          this.error.set('');
          return this.service.getPage(page, this.pageSize(), this.searchControl.value.trim()).pipe(
            catchError((err) => {
              this.error.set(err.error?.message || 'Không tải được loại cơ sở.');
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result.page > 0 && result.page >= result.totalPages) {
          this.load(Math.max(0, result.totalPages - 1));
          return;
        }
        this.result.set(result);
      });

    this.load(0);
  }

  load(page = this.requestedPage): void {
    this.pageRequests.next(page);
  }
  edit(type: PropertyType): void {
    if (this.busy()) return;
    this.editing.set(type);
    this.deleting.set(null);
    this.actionError.set('');
    this.form.reset({ name: type.name, description: type.description });
  }
  reset(): void {
    this.editing.set(null);
    this.deleting.set(null);
    this.actionError.set('');
    this.form.reset({ name: '', description: '' });
  }
  save(): void {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const values = this.form.getRawValue();
    const request = { name: values.name.trim(), description: values.description.trim() };
    const editing = this.editing();
    this.busy.set(true);
    this.actionError.set('');
    (editing ? this.service.update(editing.id, request) : this.service.create(request))
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.success.set('Đã lưu loại cơ sở.');
          this.reset();
          this.load(editing ? this.requestedPage : 0);
        },
        error: (err) => this.actionError.set(err.error?.message || 'Không lưu được loại cơ sở.'),
      });
  }
  remove(): void {
    const type = this.deleting();
    if (!type || this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    this.service
      .delete(type.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.success.set('Đã xóa loại cơ sở.');
          this.deleting.set(null);
          this.load();
        },
        error: (err) =>
          this.actionError.set(
            err.error?.message || 'Không xóa được loại cơ sở. Loại đang sử dụng cần được giữ lại.',
          ),
      });
  }
}
