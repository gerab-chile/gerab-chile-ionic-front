import { AfterViewInit, Directive, DOCUMENT, ElementRef, EventEmitter, inject, OnDestroy, Output } from '@angular/core';
import { filter, fromEvent, Subscription } from 'rxjs';

/** Avisa cuando se hace clic fuera del elemento: <div (appClickOutside)="close()">. */
@Directive({
  selector: '[appClickOutside]',
  standalone: true,
})
export class ClickOutsideDirective implements AfterViewInit, OnDestroy {
  @Output() appClickOutside = new EventEmitter<void>();

  private readonly element = inject(ElementRef);
  private readonly document = inject(DOCUMENT);
  documentClickSubscription: Subscription | undefined;

  ngAfterViewInit(): void {
    this.documentClickSubscription = fromEvent(this.document, 'click')
      .pipe(
        filter((event) => {
          return !this.isInside(event.target as HTMLElement);
        }),
      )
      .subscribe(() => {
        this.appClickOutside.emit();
      });
  }

  ngOnDestroy(): void {
    this.documentClickSubscription?.unsubscribe();
  }

  isInside(elementToCheck: HTMLElement): boolean {
    return elementToCheck === this.element.nativeElement || this.element.nativeElement.contains(elementToCheck);
  }
}
