import { Directive, ElementRef, afterEveryRender, inject } from '@angular/core';

/** Keep the browser's selected-value copy current after Angular updates option text. */
@Directive({ selector: 'select' })
export class NativeSelect {
  private readonly element = inject<ElementRef<HTMLSelectElement>>(ElementRef);

  constructor() {
    afterEveryRender({
      write: () => {
        if (!CSS.supports('appearance', 'base-select')) return;
        const select = this.element.nativeElement;
        const content = select.querySelector('selectedcontent');
        const option = select.selectedOptions[0];
        // Reassigning the unchanged native value refreshes its copy without firing change.
        if (content && option && content.textContent !== option.textContent)
          select.value = select.value;
      },
    });
  }
}
