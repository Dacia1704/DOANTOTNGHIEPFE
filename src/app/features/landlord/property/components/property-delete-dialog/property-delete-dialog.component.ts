import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Property } from '@model/property/property.model';
import { PropertyService } from '@services/property/property.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-property-delete-dialog',
  imports: [MatDialogModule],
  templateUrl: './property-delete-dialog.component.html',
  styleUrl: './property-delete-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyDeleteDialogComponent {
  readonly property = inject<Property>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PropertyDeleteDialogComponent, boolean>);
  private readonly properties = inject(PropertyService);
  private readonly destroyRef = inject(DestroyRef);

  readonly deleting = signal(false);
  readonly error = signal('');

  confirmDelete(): void {
    if (this.deleting()) return;

    this.deleting.set(true);
    this.error.set('');
    this.ref.disableClose = true;
    this.properties
      .delete(this.property.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.deleting.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: () => this.ref.close(true),
        error: (error) =>
          this.error.set(error?.error?.message || 'Không thể xóa cơ sở. Vui lòng thử lại.'),
      });
  }
}
