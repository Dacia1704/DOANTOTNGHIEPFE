import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, finalize, merge, of, startWith, switchMap } from 'rxjs';
import { Province } from '@model/address/province.model';
import { Ward } from '@model/address/ward.model';
import { Coordinates, MapPlace } from '@model/maps/maps.model';
import { Property } from '@model/property/property.model';
import { AddressService } from '@services/address/address.service';
import { LocationPickerComponent } from '@shared/components/location-picker/location-picker.component';
import { LocationUtils } from '@shared/utils/location-utils';

export function createPropertyLocationForm(fb: FormBuilder, property: Property) {
  return fb.nonNullable.group(
    {
      provinceId: [property.provinceId ?? '', Validators.required],
      wardId: [property.wardId ?? '', Validators.required],
      addressLine: [
        property.addressLine ?? '',
        [Validators.required, Validators.maxLength(255), Validators.pattern(/\S/)],
      ],
      latitude: fb.control<number | null>(property.latitude ?? null),
      longitude: fb.control<number | null>(property.longitude ?? null),
    },
    { validators: LocationUtils.coordinatePair },
  );
}

@Component({
  selector: 'app-property-location-fields',
  imports: [ReactiveFormsModule, LocationPickerComponent],
  templateUrl: './property-location-fields.component.html',
  styleUrl: './property-location-fields.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyLocationFieldsComponent implements OnInit {
  private readonly address = inject(AddressService);
  private readonly destroyRef = inject(DestroyRef);
  readonly form = input.required<ReturnType<typeof createPropertyLocationForm>>();
  readonly disabled = input(false);
  readonly provinces = signal<Province[]>([]);
  readonly wards = signal<Ward[]>([]);
  readonly loading = signal(true);
  readonly provinceError = signal(false);
  readonly wardError = signal(false);
  readonly pinCleared = signal(false);

  ngOnInit(): void {
    this.loadProvinces();
    const { provinceId, wardId, addressLine, latitude, longitude } = this.form().controls;
    merge(provinceId.valueChanges, wardId.valueChanges, addressLine.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (latitude.value !== null || longitude.value !== null) {
          this.setLocation(null);
          this.pinCleared.set(true);
        }
      });
    provinceId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      wardId.setValue('');
    });
    provinceId.valueChanges
      .pipe(
        startWith(provinceId.value),
        switchMap((id) => {
          this.wards.set([]);
          this.wardError.set(false);
          this.loading.set(true);
          return (id ? this.address.getAllWards(id) : of([])).pipe(
            catchError(() => {
              this.wardError.set(true);
              return of([]);
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((wards) => this.wards.set(wards));
  }

  loadProvinces(): void {
    this.provinceError.set(false);
    this.address
      .getProvinces()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (provinces) => this.provinces.set(provinces),
        error: () => this.provinceError.set(true),
      });
  }

  canSave(): boolean {
    const { provinceId, wardId } = this.form().getRawValue();
    return (
      this.form().valid &&
      !this.loading() &&
      this.provinces().some((province) => province.id === provinceId) &&
      this.wards().some((ward) => ward.id === wardId && ward.provinceId === provinceId)
    );
  }

  setLocation(point: Coordinates | null): void {
    this.form().patchValue({
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
    });
    this.form().markAsDirty();
    if (point) this.pinCleared.set(false);
  }

  usePlaceAddress(place: MapPlace): void {
    if (place.addressLine?.trim()) {
      this.form().controls.addressLine.setValue(place.addressLine.trim());
      this.form().markAsDirty();
    }
  }
}
