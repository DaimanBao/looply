import { Component, input } from '@angular/core';

/** Biểu trưng Looply gồm hai vòng lặp lồng nhau và chữ looply. */
@Component({
  selector: 'app-brand-logo',
  template: `
    <span class="brand-wrap" [class.dark]="variant() === 'dark'">
      <svg class="brand-svg" viewBox="0 0 40 28" fill="none" aria-hidden="true">
        <rect class="loop-one" x="2" y="4" width="22" height="20" rx="10" stroke-width="3.8" />
        <rect class="loop-two" x="16" y="4" width="22" height="20" rx="10" stroke-width="3.8" />
      </svg>
      @if (!iconOnly()) {
        <span class="brand-wordmark">looply<span class="brand-dot">.</span></span>
      }
    </span>
  `,
  styles: `
    .brand-wrap {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      color: var(--ink, #0f172a);
      text-decoration: none;
    }
    .brand-wrap.dark {
      color: #ffffff;
    }
    .loop-one {
      stroke: var(--sky);
    }
    .loop-two {
      stroke: var(--sky-light);
    }
    .brand-svg {
      width: 34px;
      height: 24px;
      flex-shrink: 0;
    }
    .brand-wordmark {
      font-family: 'Space Grotesk', system-ui, sans-serif;
      font-weight: 600;
      font-size: 1.45rem;
      letter-spacing: -0.02em;
      line-height: 1;
    }
    .brand-dot {
      color: #38bdf8;
    }
  `,
})
export class BrandLogo {
  readonly variant = input<'light' | 'dark'>('light');
  readonly iconOnly = input(false);
}
