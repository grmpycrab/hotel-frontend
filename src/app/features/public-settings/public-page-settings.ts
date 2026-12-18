import { Component, computed, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';

import {
  ProfileInput,
  PublicPageSettings,
  PublicPageSettingsService,
  SettingsAmenity,
  SettingsPhoto,
  SettingsRoomType,
} from '../../core/services/public-page-settings.service';
import { TenantService } from '../../core/services/tenant.service';
import { PublicSiteService } from '../../core/services/public-site.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent, iconOrDefault } from '../../shared/components/icon/icon.component';
import { brandTokens } from '../../shared/theme/brand-colors';
import { ThemeService } from '../../shared/theme/theme.service';
import { Button, Control, Dialogs, ErrorState, Field, PageHeader, Skeleton, StatusPill, ToastService } from '../../shared/ui';
import { friendlyError } from '../../shared/ui/error-state';
import { HasUnsavedChanges } from '../../shared/ui/unsaved-changes';
import { PAYMENT_LABEL } from '../public/cart';
import { AssetPipe } from '../../shared/pipes/asset.pipe';
import { BRAND } from '../../core/config/brand';

/** Editable copy of the text settings (one Save for all of them). */
interface ProfileForm {
  is_public: boolean;
  theme_color: string;
  description: string;
  address: string;
  city: string;
  province: string;
  country: string;
  latitude: string;
  longitude: string;
  check_in_time: string;
  check_out_time: string;
  time_format: '12h' | '24h';
  cancellation_policy: string;
  payment_methods: string[];
  contact_phone: string;
  contact_email: string;
  facebook_url: string;
  amenity_ids: number[];
}

interface RoomTypeForm {
  description: string;
  bed_type: string;
  size_sqm: string;
  amenity_ids: number[];
}

const PROFILE_FIELDS = [
  'theme_color', 'description', 'address', 'city', 'province', 'country', 'latitude', 'longitude',
  'check_in_time', 'check_out_time', 'time_format', 'cancellation_policy', 'payment_methods', 'contact_phone',
  'contact_email', 'facebook_url', 'is_public', 'amenity_ids',
] as const;

const ACCEPT = 'image/jpeg,image/png,image/webp';

function profileForm(s: PublicPageSettings): ProfileForm {
  const h = s.hotel;
  return {
    is_public: h.is_public,
    theme_color: h.theme_color ?? '#0e7490',
    description: h.description ?? '',
    address: h.address ?? '',
    city: h.city ?? '',
    province: h.province ?? '',
    country: h.country ?? '',
    latitude: h.latitude ?? '',
    longitude: h.longitude ?? '',
    check_in_time: h.check_in_time,
    check_out_time: h.check_out_time,
    time_format: h.time_format ?? '12h',
    cancellation_policy: h.cancellation_policy ?? '',
    payment_methods: [...h.payment_methods],
    contact_phone: h.contact_phone ?? '',
    contact_email: h.contact_email ?? '',
    facebook_url: h.facebook_url ?? '',
    amenity_ids: [...s.amenity_ids].sort((a, b) => a - b),
  };
}

function roomTypeForm(t: SettingsRoomType): RoomTypeForm {
  return {
    description: t.description ?? '',
    bed_type: t.bed_type ?? '',
    size_sqm: t.size_sqm ?? '',
    amenity_ids: [...t.amenity_ids].sort((a, b) => a - b),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Hotel admin: everything the public hotel page shows: on/off, accent
 * colour (with live preview), logo, photos, about, location, policies,
 * payment methods, contact, amenities (incl. the hotel's own), and the
 * public details of each room type.
 */
@Component({
  selector: 'app-public-page-settings',
  imports: [FormsModule, IconComponent, Button, Field, Control, PageHeader, Skeleton, ErrorState, StatusPill, AssetPipe],
  templateUrl: './public-page-settings.html',
  styleUrl: './public-page-settings.scss',
})
export class PublicPageSettingsPage implements HasUnsavedChanges {
  protected readonly brand = BRAND;
  private readonly api = inject(PublicPageSettingsService);
  private readonly tenant = inject(TenantService);
  private readonly site = inject(PublicSiteService);
  private readonly toast = inject(ToastService);
  private readonly dialogs = inject(Dialogs);
  private readonly theme = inject(ThemeService);

  protected readonly accept = ACCEPT;
  protected readonly icon = iconOrDefault;
  protected readonly paymentLabel = (m: string) => PAYMENT_LABEL[m] ?? m;

  protected readonly settings = signal<PublicPageSettings | null>(null);
  protected readonly loadError = signal<unknown>(null);
  /** what is being sent: 'profile', 'logo', 'photo', 'type-3', 'amenity'… (one at a time) */
  protected readonly busy = signal<string | null>(null);

  protected form: ProfileForm | null = null;
  private saved: ProfileForm | null = null;
  protected readonly errors = signal<Record<string, string>>({});
  /** bumps on every form edit so computed() re-reads the plain form object */
  private readonly edits = signal(0);

  protected typeForms: Record<number, RoomTypeForm> = {};
  private savedTypes: Record<number, RoomTypeForm> = {};
  protected readonly typeErrors = signal<Record<number, Record<string, string>>>({});

  protected newAmenity = { name: '', scope: 'room' as 'hotel' | 'room' };
  protected readonly renaming = signal<number | null>(null);
  protected renameTo = '';

  protected readonly hotelAmenities = computed(() => this.settings()?.amenities.filter((a) => a.scope === 'hotel') ?? []);
  protected readonly roomAmenities = computed(() => this.settings()?.amenities.filter((a) => a.scope === 'room') ?? []);
  protected readonly customAmenities = computed(() => this.settings()?.amenities.filter((a) => a.custom) ?? []);

  protected readonly subtitle = computed(() => {
    const s = this.settings();
    if (!s) return null;
    return s.hotel.is_public ? `Published at ${this.pageUrl()}` : 'Not published: guests can\'t see it yet';
  });

  protected readonly pageUrl = computed(() => {
    const s = this.settings();
    return s ? this.site.hotelPageUrl(s.hotel.slug) : null;
  });

  /** Accent preview: the same tokens the public page will use, in the current mode. */
  protected readonly preview = computed(() => {
    this.edits();
    return brandTokens(this.form?.theme_color, this.theme.mode());
  });

  protected readonly maxMb = computed(() => Math.round((this.settings()?.limits.photo_max_bytes ?? 5242880) / 1048576));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loadError.set(null);
    this.api.load().subscribe({
      next: (s) => this.apply(s, true),
      error: (e: unknown) => this.loadError.set(e),
    });
  }

  hasUnsavedChanges(): boolean {
    return this.profileDirty() || this.settings()?.room_types.some((t) => this.typeDirty(t.id)) === true;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected beforeUnload(e: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) e.preventDefault();
  }

  // ---- profile ----------------------------------------------------------------

  protected touched(): void {
    this.edits.update((n) => n + 1);
  }

  protected profileDirty(): boolean {
    return this.form !== null && this.saved !== null && !same(this.form, this.saved);
  }

  protected toggleIn(list: number[] | string[], value: number | string, on: boolean): void {
    const l = list as (number | string)[];
    const i = l.indexOf(value);
    if (on && i < 0) l.push(value);
    if (!on && i >= 0) l.splice(i, 1);
    if (typeof value === 'number') (l as number[]).sort((a, b) => a - b);
    if (on && this.errors()['payment_methods']) this.errors.update(({ payment_methods: _, ...rest }) => rest);
    this.touched();
  }

  protected saveProfile(): void {
    if (!this.form || !this.saved) return;
    const changes: Record<string, unknown> = {};
    for (const key of PROFILE_FIELDS) {
      if (!same(this.form[key], this.saved[key])) {
        const v = this.form[key];
        changes[key] = typeof v === 'string' ? v.trim() : v;
      }
    }
    if (!Object.keys(changes).length) return;
    // guests must always have a way to pay (the API checks this too)
    if (!this.form.payment_methods.length) {
      this.errors.set({ payment_methods: 'Choose at least one payment method.' });
      return;
    }
    // coordinates travel together (the API takes both or neither)
    if ('latitude' in changes || 'longitude' in changes) {
      changes['latitude'] = this.form.latitude.trim();
      changes['longitude'] = this.form.longitude.trim();
    }
    this.errors.set({});
    this.run('profile', this.api.updateProfile(changes as ProfileInput), 'Public page saved', (e) => this.errors.set(apiFieldErrors(e)), true);
  }

  protected resetProfile(): void {
    const s = this.settings();
    if (s) {
      this.form = profileForm(s);
      this.errors.set({});
      this.touched();
    }
  }

  // ---- logo & photos ------------------------------------------------------------

  protected uploadLogo(input: HTMLInputElement): void {
    const file = this.pick(input);
    if (file) this.run('logo', this.api.uploadLogo(file), 'Logo updated');
  }

  protected removeLogo(): void {
    this.confirm('Remove the logo?', 'The page will show the hotel name instead.', 'Remove logo', () =>
      this.run('logo', this.api.deleteLogo(), 'Logo removed'),
    );
  }

  protected uploadHotelPhotos(input: HTMLInputElement): void {
    const files = this.pickAll(input);
    this.uploadEach(files, (f) => this.api.uploadHotelPhoto(f), 'photo');
  }

  protected uploadTypePhotos(type: SettingsRoomType, input: HTMLInputElement): void {
    const files = this.pickAll(input);
    this.uploadEach(files, (f) => this.api.uploadRoomTypePhoto(type.id, f), `type-${type.id}`);
  }

  protected setCover(p: SettingsPhoto): void {
    this.run('photo', this.api.setCover(p.id), 'Cover photo set');
  }

  protected moveHotelPhoto(index: number, by: -1 | 1): void {
    const ids = this.settings()!.photos.map((p) => p.id);
    if (this.swap(ids, index, by)) this.run('photo', this.api.orderHotelPhotos(ids), 'Photo order saved');
  }

  protected moveTypePhoto(type: SettingsRoomType, index: number, by: -1 | 1): void {
    const ids = type.photos.map((p) => p.id);
    if (this.swap(ids, index, by)) this.run(`type-${type.id}`, this.api.orderRoomTypePhotos(type.id, ids), 'Photo order saved');
  }

  protected captionHotelPhoto(p: SettingsPhoto, caption: string): void {
    if ((p.caption ?? '') !== caption.trim()) this.run('photo', this.api.captionHotelPhoto(p.id, caption.trim()), 'Caption saved');
  }

  protected captionTypePhoto(type: SettingsRoomType, p: SettingsPhoto, caption: string): void {
    if ((p.caption ?? '') !== caption.trim()) this.run(`type-${type.id}`, this.api.captionRoomTypePhoto(p.id, caption.trim()), 'Caption saved');
  }

  protected deleteHotelPhoto(p: SettingsPhoto): void {
    this.confirm('Delete this photo?', 'It is removed from the public page and deleted from the server.', 'Delete photo', () =>
      this.run('photo', this.api.deleteHotelPhoto(p.id), 'Photo deleted'),
    );
  }

  protected deleteTypePhoto(type: SettingsRoomType, p: SettingsPhoto): void {
    this.confirm('Delete this photo?', `It is removed from ${type.name} and deleted from the server.`, 'Delete photo', () =>
      this.run(`type-${type.id}`, this.api.deleteRoomTypePhoto(p.id), 'Photo deleted'),
    );
  }

  // ---- room types ---------------------------------------------------------------

  protected typeDirty(id: number): boolean {
    return !!this.typeForms[id] && !same(this.typeForms[id], this.savedTypes[id]);
  }

  protected saveType(type: SettingsRoomType): void {
    const f = this.typeForms[type.id];
    const s = this.savedTypes[type.id];
    const changes: Record<string, unknown> = {};
    for (const key of ['description', 'bed_type', 'size_sqm', 'amenity_ids'] as const) {
      if (!same(f[key], s[key])) changes[key] = typeof f[key] === 'string' ? (f[key] as string).trim() : f[key];
    }
    if (!Object.keys(changes).length) return;
    this.typeErrors.update((all) => ({ ...all, [type.id]: {} }));
    this.run(`type-${type.id}`, this.api.updateRoomType(type.id, changes), `${type.name} saved`, (e) =>
      this.typeErrors.update((all) => ({ ...all, [type.id]: apiFieldErrors(e) })),
      false,
      type.id,
    );
  }

  // ---- custom amenities -----------------------------------------------------------

  protected addAmenity(): void {
    const name = this.newAmenity.name.trim();
    if (!name) return;
    this.run('amenity', this.api.createAmenity(name, this.newAmenity.scope), `“${name}” added`, undefined, false, undefined, () => {
      this.newAmenity.name = '';
    });
  }

  protected startRename(a: SettingsAmenity): void {
    this.renaming.set(a.id);
    this.renameTo = a.name;
  }

  protected saveRename(a: SettingsAmenity): void {
    const name = this.renameTo.trim();
    if (!name || name === a.name) {
      this.renaming.set(null);
      return;
    }
    this.run('amenity', this.api.renameAmenity(a.id, name), 'Amenity renamed', undefined, false, undefined, () => this.renaming.set(null));
  }

  protected deleteAmenity(a: SettingsAmenity): void {
    this.confirm(`Delete “${a.name}”?`, 'It is removed from the hotel and from every room type that lists it.', 'Delete amenity', () =>
      this.run('amenity', this.api.deleteAmenity(a.id), 'Amenity deleted'),
    );
  }

  // ---- helpers ------------------------------------------------------------------------

  /**
   * Take a fresh settings object from the API. Unsaved edits elsewhere on
   * the page are kept; only the part just saved (or everything on first
   * load) is reset from the server.
   */
  private apply(s: PublicPageSettings, resetProfile: boolean, resetType?: number): void {
    const keepProfile = !resetProfile && this.profileDirty() ? this.form : null;
    this.settings.set(s);
    // the dashboard's "no payment methods" warning follows what is saved
    this.tenant.hotel.update((h) => h && { ...h, payment_methods_missing: !s.hotel.payment_methods.length });
    this.saved = profileForm(s);
    this.form = keepProfile ?? profileForm(s);
    for (const t of s.room_types) {
      const fresh = roomTypeForm(t);
      const keep = t.id !== resetType && this.typeDirty(t.id) ? this.typeForms[t.id] : null;
      this.savedTypes[t.id] = fresh;
      this.typeForms[t.id] = keep ?? roomTypeForm(t);
    }
    this.touched();
  }

  private run(
    key: string,
    request: Observable<PublicPageSettings>,
    done: string,
    onError?: (e: unknown) => void,
    resetProfile = false,
    resetType?: number,
    after?: () => void,
  ): void {
    this.busy.set(key);
    request.subscribe({
      next: (s) => {
        this.busy.set(null);
        this.apply(s, resetProfile, resetType);
        after?.();
        this.toast.success(done);
      },
      error: (e: unknown) => {
        this.busy.set(null);
        onError?.(e);
        this.toast.error(friendlyError(e));
      },
    });
  }

  private uploadEach(files: File[], send: (f: File) => Observable<PublicPageSettings>, key: string): void {
    const [first, ...rest] = files;
    if (!first) return;
    this.busy.set(key);
    send(first).subscribe({
      next: (s) => {
        this.apply(s, false);
        if (rest.length) {
          this.uploadEach(rest, send, key);
        } else {
          this.busy.set(null);
          this.toast.success(files.length > 1 ? 'Photos uploaded' : 'Photo uploaded');
        }
      },
      error: (e: unknown) => {
        this.busy.set(null);
        this.toast.error(`${first.name}: ${friendlyError(e)}`);
      },
    });
  }

  /** First chosen file after a client-side check (the server checks again, by content). */
  private pick(input: HTMLInputElement): File | null {
    return this.pickAll(input)[0] ?? null;
  }

  private pickAll(input: HTMLInputElement): File[] {
    const files = Array.from(input.files ?? []);
    input.value = ''; // choosing the same file again still fires change
    const max = this.settings()?.limits.photo_max_bytes ?? 5242880;
    return files.filter((f) => {
      if (!ACCEPT.split(',').includes(f.type)) {
        this.toast.error(`${f.name}: use a JPG, PNG or WebP image.`);
        return false;
      }
      if (f.size > max) {
        this.toast.error(`${f.name}: larger than ${this.maxMb()} MB.`);
        return false;
      }
      return true;
    });
  }

  private swap(ids: number[], index: number, by: -1 | 1): boolean {
    const j = index + by;
    if (j < 0 || j >= ids.length) return false;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    return true;
  }

  private confirm(title: string, message: string, confirmLabel: string, then: () => void): void {
    this.dialogs.confirm({ title, message, confirmLabel }).subscribe((ok) => ok && then());
  }
}
