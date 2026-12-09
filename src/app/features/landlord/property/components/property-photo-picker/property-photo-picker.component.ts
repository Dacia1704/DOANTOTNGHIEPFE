import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';

export interface PropertyPhotoDraft {
  file: File;
  previewUrl: string;
}

export function revokeRemovedPhotoPreviews(
  previous: PropertyPhotoDraft[],
  remaining: PropertyPhotoDraft[] = [],
): void {
  for (const photo of previous) {
    if (!remaining.includes(photo)) URL.revokeObjectURL(photo.previewUrl);
  }
}

@Component({
  selector: 'app-property-photo-picker',
  templateUrl: './property-photo-picker.component.html',
  styleUrl: './property-photo-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyPhotoPickerComponent {
  readonly label = input.required<string>();
  readonly photos = model<PropertyPhotoDraft[]>([]);
  readonly disabled = input(false);
  readonly photoLimit = 10;
  readonly photoError = signal('');
  readonly dragging = signal(false);

  choosePhotos(input: HTMLInputElement): void {
    this.addPhotos(Array.from(input.files ?? []));
    input.value = '';
  }

  dragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = this.disabled() ? 'none' : 'copy';
    this.dragging.set(!this.disabled());
  }

  dropPhotos(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.addPhotos(Array.from(event.dataTransfer?.files ?? []));
  }

  removePhoto(photo: PropertyPhotoDraft): void {
    if (this.disabled()) return;
    this.photoError.set('');
    this.photos.update((photos) => photos.filter((item) => item !== photo));
  }

  checkPreview(photo: PropertyPhotoDraft, image: HTMLImageElement): void {
    if (image.naturalWidth > 4096 || image.naturalHeight > 4096) {
      this.rejectPreview(photo, 'Kích thước ảnh tối đa là 4096 × 4096 px.');
    }
  }

  rejectPreview(
    photo: PropertyPhotoDraft,
    message = 'Không đọc được ảnh. Vui lòng chọn ảnh JPEG hoặc PNG hợp lệ.',
  ): void {
    if (this.disabled() || !this.photos().includes(photo)) return;
    this.removePhoto(photo);
    this.photoError.set(message);
  }

  private addPhotos(files: File[]): void {
    if (this.disabled() || !files.length) return;
    const photos = [...this.photos()];
    const messages = new Set<string>();
    for (const file of files) {
      if (
        !['image/jpeg', 'image/png'].includes(file.type) ||
        !file.size ||
        file.size > 5 * 1024 * 1024
      ) {
        messages.add('Chọn ảnh JPEG hoặc PNG, tối đa 5 MB mỗi ảnh.');
        continue;
      }
      if (
        photos.some(
          ({ file: current }) =>
            current.name === file.name &&
            current.size === file.size &&
            current.lastModified === file.lastModified,
        )
      ) {
        continue;
      }
      if (photos.length === this.photoLimit) {
        messages.add('Mỗi lượt được chọn tối đa 10 ảnh.');
        break;
      }
      photos.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    this.photoError.set([...messages].join(' '));
    if (photos.length !== this.photos().length) this.photos.set(photos);
  }
}
