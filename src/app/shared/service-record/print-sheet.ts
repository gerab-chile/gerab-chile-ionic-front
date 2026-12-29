/**
 * Copia una hoja (con los estilos de la app) a un iframe y la imprime: sin el marco de la app ni su scroll.
 *
 * Con `footer`, la hoja va en tamaño carta (vertical, u horizontal con `landscape`) con márgenes y, en cada página, el pie del manual de marca: a la izquierda
 * «Generado con GERAB · impreso el …» (chico y en gris) y a la derecha «Página X de Y». Las bandas de color se imprimen
 * (`print-color-adjust: exact`). La hoja del QR del carro no lo usa: es de página completa.
 */
export function printSheet(sheet: Element | null | undefined, title: string, options: Readonly<{ footer?: boolean; landscape?: boolean; note?: string }> = {}) {
  if (!sheet) return;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><title></title></head><body style="margin:0"></body></html>');
  doc.close();
  doc.title = title;
  for (const style of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    const copy = style.cloneNode(true) as HTMLElement;
    // El iframe no tiene <base>: con la ruta anidada (/replay/:id) «styles.css» se buscaría en /replay/styles.css.
    if (copy instanceof HTMLLinkElement) copy.href = (style as HTMLLinkElement).href;
    doc.head.appendChild(copy);
  }
  if (options.footer) doc.head.appendChild(pageStyle(doc, !!options.landscape, options.note));
  doc.body.appendChild(sheet.cloneNode(true));
  const images = Array.from(doc.images).map((image) => (image.complete ? Promise.resolve() : new Promise((done) => (image.onload = image.onerror = done))));
  void Promise.all([...images, doc.fonts?.ready ?? Promise.resolve()]).then(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  });
}

/** El tamaño de la hoja, los márgenes y el pie de cada página (cajas de margen de `@page`). */
function pageStyle(doc: Document, landscape: boolean, note?: string): HTMLStyleElement {
  const root = getComputedStyle(document.documentElement);
  const muted = root.getPropertyValue('--print-muted').trim() || 'gray';
  const paper = root.getPropertyValue('--qr-paper').trim() || 'white';
  const printed = new Date().toLocaleString('es-CL', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const style = doc.createElement('style');
  const box = `font-family: 'Work Sans', sans-serif; font-size: 8pt; color: ${muted};`;
  style.textContent = `
    @page {
      size: letter ${landscape ? 'landscape' : 'portrait'};
      margin: 16mm 16mm 18mm;
      @bottom-left { content: "Generado con GERAB · impreso el ${printed.replace(/"/g, '')}"; ${box} }
      @bottom-right { content: "Página " counter(page) " de " counter(pages); ${box} }${note ? `
      @top-left { content: "${note.replace(/"/g, '')}"; ${box} font-family: 'IBM Plex Mono', monospace; font-size: 7pt; }` : ''}
    }
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    /* Ionic deja el body con alto fijo y sin scroll: en papel, el documento sigue en las hojas siguientes. */
    html, body { height: auto !important; overflow: visible !important; position: static !important; background: ${paper} !important; }
  `;
  return style;
}
