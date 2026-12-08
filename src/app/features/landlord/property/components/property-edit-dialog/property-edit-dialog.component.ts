import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { finalize, forkJoin } from 'rxjs';
import { Property } from '@model/property/property.model';
import { PropertyType } from '@model/property-type/property-type.model';
import { RoomAmenity } from '@model/room/room.model';
import { PropertyService } from '@services/property/property.service';
import { PropertyTypeService } from '@services/property/property-type.service';
import { AmenityService } from '@services/room/amenity.service';
import { AmenityPickerComponent } from '@shared/components/amenity-picker/amenity-picker.component';

@Component({
  selector: 'app-property-edit-dialog',
  imports: [MatDialogModule, ReactiveFormsModule, AmenityPickerComponent],
  templateUrl: './property-edit-dialog.component.html',
  styleUrl: './property-edit-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyEditDialogComponent implements OnInit {
  private readonly property = inject<Property>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PropertyEditDialogComponent, Property>);
  private readonly properties = inject(PropertyService);
  private readonly types = inject(PropertyTypeService);
  private readonly amenityService = inject(AmenityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder).nonNullable;

  readonly loading = signal(true);
  readonly catalogError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly propertyTypes = signal<PropertyType[]>([]);
  readonly amenities = signal<RoomAmenity[]>([]);
  readonly wholeHouse = this.property.rentalMode === 'WHOLE';
  readonly amenityOptions = computed(() => [
    ...this.amenities(),
    ...this.property.amenities.filter(
      (assigned) => !this.amenities().some((option) => option.id === assigned.id),
    ),
  ]);

  readonly form = this.fb.group({
    name: [
      this.property.storedName ?? this.property.name,
      [Validators.required, Validators.maxLength(100), Validators.pattern(/[^\s\p{White_Space}]/u)],
    ],
    propertyTypeId: [this.property.propertyTypeId, Validators.required],
    totalFloors: [
      this.property.totalFloors?.toString() ?? '',
      [Validators.pattern(/^\d+$/), Validators.max(2_147_483_647)],
    ],
    amenityIds: this.fb.control(this.property.amenities.map((amenity) => amenity.id)),
  });

  ngOnInit(): void {
    this.loadCatalogs();
  }

  loadCatalogs(): void {
    this.loading.set(true);
    this.catalogError.set('');
    forkJoin({
      types: this.types.getAll(),
      amenities: this.amenityService.getAllAmenities(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ types, amenities }) => {
          this.propertyTypes.set(
            types.filter(
              (type) =>
                type.id === this.property.propertyTypeId ||
                type.id !== '00000000-0000-0000-0000-000000000011',
            ),
          );
          this.amenities.set(amenities);
        },
        error: () => this.catalogError.set('Không tải được loại cơ sở và tiện ích.'),
      });
  }

  toggleAmenity(id: string): void {
    const control = this.form.controls.amenityIds;
    control.setValue(
      control.value.includes(id)
        ? control.value.filter((value) => value !== id)
        : [...control.value, id],
    );
  }

  save(): void {
    if (this.saving() || this.loading() || this.catalogError()) return;

    this.saveError.set('');
    this.form.markAllAsTouched();
    const { name, propertyTypeId, totalFloors, amenityIds } = this.form.getRawValue();
    const controls = this.form.controls;
    if (
      controls.propertyTypeId.valid &&
      !this.propertyTypes().some((type) => type.id === propertyTypeId)
    ) {
      controls.propertyTypeId.setErrors({ unknownType: true });
    }
    const knownAmenities = new Set(this.amenityOptions().map((amenity) => amenity.id));
    if (amenityIds.some((id) => !id.trim() || !knownAmenities.has(id))) {
      controls.amenityIds.setErrors({ unknownAmenity: true });
    }
    if (this.form.invalid) return;

    this.saving.set(true);
    this.ref.disableClose = true;
    this.properties
      .update(this.property.id, {
        name: name.trim(),
        propertyTypeId,
        totalFloors: totalFloors === '' ? null : Number(totalFloors),
        amenityIds,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.saving.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (property) => this.ref.close(property),
        error: (error) =>
          this.saveError.set(
            error?.error?.message || 'Chưa lưu được thông tin cơ sở. Vui lòng thử lại.',
          ),
      });
  }
}
