import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { pageTitle } from './config/brand';

/**
 * Browser tab titles: "{page} · Innora" from each route's `title`, or the
 * product name alone. A hotel's public page sets its own title (the
 * hotel's name) once the hotel has loaded.
 */
@Injectable()
export class BrandTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(pageTitle(this.buildTitle(snapshot)));
  }
}
