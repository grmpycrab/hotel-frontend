import { Component, inject } from '@angular/core';

import { ThemeService } from '../../theme/theme.service';

@Component({
  selector: 'app-theme-toggle',
  standalone: true,
  templateUrl: './theme-toggle.component.html',
  styleUrl: './theme-toggle.component.scss'
})
export class ThemeToggleComponent {
  private readonly themeService = inject(ThemeService);

  protected readonly mode = this.themeService.mode;

  protected toggleTheme(): void {
    this.themeService.toggle();
  }
}
