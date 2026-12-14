import { TestBed } from '@angular/core/testing';

import { Placeholder } from './placeholder';

describe('Placeholder', () => {
  it('renders its text', async () => {
    const fixture = TestBed.createComponent(Placeholder);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('Design system');
  });
});
