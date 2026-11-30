/**
 * Copia una hoja (con los estilos de la app) a un iframe y la imprime: sin el marco de la app ni su scroll. Igual que
 * la hoja del QR del carro.
 */
export function printSheet(sheet: Element | null | undefined, title: string) {
  if (!sheet) return;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body style="margin:0"></body></html>');
  doc.close();
  doc.title = title;
  for (const style of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) doc.head.appendChild(style.cloneNode(true));
  doc.body.appendChild(sheet.cloneNode(true));
  const images = Array.from(doc.images).map((image) => (image.complete ? Promise.resolve() : new Promise((done) => (image.onload = image.onerror = done))));
  void Promise.all(images).then(() => {
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 1000);
  });
}
