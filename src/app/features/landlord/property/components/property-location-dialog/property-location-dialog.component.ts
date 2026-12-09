import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { Property } from '@model/property/property.model';
import { PropertyService } from '@services/property/property.service';
import {
  PropertyLocationFieldsComponent,
  createPropertyLocationForm,
} from '../property-location-fields/property-location-fields.component';

@Component({
  selector: 'app-property-location-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, PropertyLocationFieldsComponent],
  templateUrl: './property-location-dialog.component.html',
  styleUrl: './property-location-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyLocationDialogComponent {
  readonly property = inject<Property>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PropertyLocationDialogComponent, Property>);
  private readonly properties = inject(PropertyService);
  private readonly destroy = inject(DestroyRef);
  readonly fields = viewChild.required(PropertyLocationFieldsComponent);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly form = createPropertyLocationForm(inject(FormBuilder), this.property);

  save(): void {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    this.error.set('');
    if (!this.fields().canSave()) {
      this.error.set('Kiểm tra địa chỉ, tỉnh/phường và chọn lại ghim nếu cần.');
      return;
    }
    this.busy.set(true);
    this.ref.disableClose = true;
    const value = this.form.getRawValue();
    this.properties
      .updateLocation(this.property.id, { ...value, addressLine: value.addressLine.trim() })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (property) => this.ref.close(property),
        error: (error) =>
          this.error.set(
            error?.error?.message ||
              'Chưa lưu được vị trí. Thông tin đã nhập được giữ lại để thử lại.',
          ),
      });
  }
}
