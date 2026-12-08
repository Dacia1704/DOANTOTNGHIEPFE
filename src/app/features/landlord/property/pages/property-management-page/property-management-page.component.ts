import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, Observable, Subject, catchError, finalize, map, switchMap, timer } from 'rxjs';
import { PropertyService } from '@services/property/property.service';
import { Property, PropertyList } from '@model/property/property.model';
import { Room } from '@model/room/room.model';
import { ImageUtils } from '@shared/utils/image-utils';
import { PropertyFormDialogComponent } from '../../components/property-form-dialog/property-form-dialog.component';
import { PropertyEditDialogComponent } from '../../components/property-edit-dialog/property-edit-dialog.component';
import { PropertyDeleteDialogComponent } from '../../components/property-delete-dialog/property-delete-dialog.component';
import { PropertyRoomsComponent } from '../../../../../shared/components/property-rooms/property-rooms.component';
import { RoomFormDialogComponent } from '../../../room/components/room-form-dialog/room-form-dialog.component';
import { RoomDetailDialogComponent } from '../../../../../shared/components/room-detail-dialog/room-detail-dialog.component';
import { RoomImageDialogComponent } from '../../../room/components/room-image-dialog/room-image-dialog.component';
import { RoomDeleteDialogComponent } from '../../../room/components/room-delete-dialog/room-delete-dialog.component';
import { PropertyLocationDialogComponent } from '../../components/property-location-dialog/property-location-dialog.component';
import { PropertyLocationComponent } from '@shared/components/property-location/property-location.component';
import {
  ManagementTableComponent,
  ManagementTableColumn,
} from '@shared/components/management-table/management-table.component';
import { ManagementTableCellDirective } from '@shared/components/management-table/management-table-cell.directive';

@Component({
  selector: 'app-property-management-page',
  imports: [
    PropertyRoomsComponent,
    PropertyLocationComponent,
    ManagementTableComponent,
    ManagementTableCellDirective,
  ],
  templateUrl: './property-management-page.component.html',
  styleUrl: './property-management-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyManagementPageComponent implements OnInit {
  private readonly properties = inject(PropertyService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requests = new Subject<{
    page: number;
    id: string;
    keyword: string;
    delay: number;
  }>();
  private requestedPage = 0;
  readonly result = signal<PropertyList | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly selectedId = signal('');
  readonly selected = signal<Property | null>(null);
  readonly pageSize = signal(10);
  readonly keyword = signal('');
  readonly imageUtils = ImageUtils;
  readonly propertyKey = (property: Property) => property.id;
  readonly propertyColumns: readonly ManagementTableColumn<Property>[] = [
    { key: 'name', label: 'Cơ sở cho thuê' },
    { key: 'address', label: 'Địa chỉ', value: (property) => property.fullAddress },
    { key: 'type', label: 'Loại cơ sở', value: (property) => property.propertyTypeName },
    { key: 'mode', label: 'Hình thức thuê', value: (property) => property.rentalModeLabel },
    {
      key: 'rooms',
      label: 'Phòng / căn',
      align: 'center',
      value: (property) => (property.rentalMode === 'WHOLE' ? 'Nguyên căn' : property.rooms.length),
    },
    { key: 'availability', label: 'Còn trống', align: 'center' },
    { key: 'actions', label: 'Thao tác', align: 'right' },
  ];

  ngOnInit(): void {
    this.requests
      .pipe(
        switchMap(({ page, id, keyword, delay }) => {
          this.loading.set(true);
          this.error.set('');
          const request: Observable<
            { kind: 'detail'; property: Property } | { kind: 'list'; list: PropertyList }
          > = id
            ? this.properties
                .getById(id)
                .pipe(map((property) => ({ kind: 'detail' as const, property })))
            : this.properties
                .getMine(page, this.pageSize(), keyword)
                .pipe(map((list) => ({ kind: 'list' as const, list })));
          return (delay ? timer(delay).pipe(switchMap(() => request)) : request).pipe(
            catchError((err) => {
              this.error.set(
                err.error?.message || 'Không tải được cơ sở cho thuê. Vui lòng thử lại.',
              );
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => {
        if (response.kind === 'detail') {
          this.selected.set(response.property);
          return;
        }
        const { page, totalPages } = response.list;
        if (page > 0 && page >= totalPages) {
          this.load(Math.max(0, totalPages - 1));
          return;
        }
        this.result.set(response.list);
      });
    this.load(0);
  }
  load(page = this.requestedPage, delay = 0): void {
    const id = this.selectedId();
    if (!id) this.requestedPage = page;
    this.requests.next({ page, id, keyword: this.keyword().trim(), delay });
  }
  searchProperties(keyword: string): void {
    const previous = this.keyword().trim();
    this.keyword.set(keyword);
    if (keyword.trim() !== previous) this.load(0, 250);
  }
  changePageSize(size: number): void {
    this.pageSize.set(size);
    this.load(0);
  }
  select(property: Property): void {
    this.selectedId.set(property.id);
    this.selected.set(null);
    this.success.set('');
    this.load();
  }
  backToList(): void {
    this.selectedId.set('');
    this.selected.set(null);
    this.success.set('');
    this.load();
  }

  openCreate(): void {
    this.dialog
      .open(PropertyFormDialogComponent, {
        width: '1080px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: '94dvh',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((property?: Property) => {
        if (!property) return;
        this.selectedId.set(property.id);
        this.success.set(
          property.rentalMode === 'WHOLE'
            ? 'Đã tạo nhà cho thuê thành công.'
            : 'Đã tạo cơ sở và toàn bộ phòng thành công.',
        );
        this.load(0);
      });
  }
  openAddRoom(): void {
    const property = this.selected();
    if (!property || property.rentalMode === 'WHOLE') return;
    this.dialog
      .open(RoomFormDialogComponent, {
        data: { action: 'create', property },
        width: '780px',
        maxWidth: 'calc(100vw - 24px)',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed) => {
        if (changed) {
          this.success.set('Đã thêm phòng vào cơ sở.');
          this.load();
        }
      });
  }
  editProperty(property: Property): void {
    this.dialog
      .open<PropertyEditDialogComponent, Property, Property>(PropertyEditDialogComponent, {
        data: property,
        width: '680px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: '92dvh',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved) => {
        if (!saved) return;
        this.success.set('Đã cập nhật thông tin cơ sở.');
        this.load();
      });
  }
  deleteProperty(property: Property): void {
    this.dialog
      .open<PropertyDeleteDialogComponent, Property, boolean>(PropertyDeleteDialogComponent, {
        data: property,
        width: '460px',
        maxWidth: 'calc(100vw - 24px)',
        autoFocus: 'first-tabbable',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((deleted) => {
        if (!deleted) return;
        this.success.set('Đã xóa cơ sở cho thuê.');
        if (this.selectedId() === property.id) {
          this.selectedId.set('');
          this.selected.set(null);
        }
        this.load();
      });
  }
  editLocation(): void {
    const property = this.selected();
    if (!property) return;
    this.dialog
      .open(PropertyLocationDialogComponent, {
        data: property,
        width: '840px',
        maxWidth: '96vw',
        maxHeight: '92dvh',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((saved?: Property) => {
        if (saved) {
          this.success.set('Đã cập nhật địa chỉ và vị trí cho cơ sở, các phòng và tin đăng.');
          this.load();
        }
      });
  }
  edit(room: Room): void {
    const property = this.selected();
    this.dialog
      .open(RoomFormDialogComponent, {
        data: { action: 'edit', room, property },
        width: '880px',
        maxWidth: 'calc(100vw - 24px)',
        maxHeight: '92dvh',
        autoFocus: 'dialog',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed) => {
        if (changed) {
          this.success.set(
            property?.rentalMode === 'WHOLE'
              ? 'Đã cập nhật thông tin căn nhà.'
              : 'Đã cập nhật phòng.',
          );
          this.load();
        }
      });
  }
  detail(room: Room): void {
    this.dialog.open(RoomDetailDialogComponent, {
      data: { room },
      width: '720px',
      maxWidth: 'calc(100vw - 24px)',
    });
  }
  images(room: Room): void {
    this.dialog
      .open(RoomImageDialogComponent, {
        data: { room },
        width: '720px',
        maxWidth: 'calc(100vw - 24px)',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed) => {
        if (changed) this.load();
      });
  }
  remove(room: Room): void {
    const property = this.selected();
    if (!property || property.rooms.length <= 1 || property.rentalMode === 'WHOLE') return;
    this.dialog
      .open(RoomDeleteDialogComponent, {
        data: { room },
        width: '480px',
        maxWidth: 'calc(100vw - 24px)',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((changed) => {
        if (changed) {
          this.success.set('Đã xóa phòng.');
          this.load();
        }
      });
  }
}
