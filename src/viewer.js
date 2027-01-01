/* Shows a laid-out document as its real pages, painting only those near the visible area. */

export class Viewer {
  constructor(element) {
    this.element = element;
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.near = entry.isIntersecting;
        if (entry.isIntersecting) this.paint(entry.target);
        else if (this.sheets.length > 8) this.clear(entry.target);
      }
    }, { root: element, rootMargin: '100% 0px' });
    this.sheets = [];
    new ResizeObserver(() => this.sheets.filter((sheet) => sheet.near).forEach((sheet) => this.paint(sheet))).observe(element);
  }

  /* Keeps the reading position: the very place while the pages stay the same size, as in editing. */
  show(model, laid, paintPage) {
    const { element } = this;
    const shape = this.model && this.model.theme.page;
    const exact = shape && shape.width === model.theme.page.width && shape.height === model.theme.page.height ? element.scrollTop : null;
    const position = element.scrollHeight > element.clientHeight ? element.scrollTop / element.scrollHeight : 0;
    this.observer.disconnect();
    this.model = model;
    this.paintPage = paintPage;
    this.laid = laid;
    const { width, height } = model.theme.page;
    this.sheets = laid.pages.map((_, index) => {
      const sheet = document.createElement('div');
      sheet.className = 'sheet';
      sheet.style.aspectRatio = `${width} / ${height}`;
      sheet.index = index;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Page ${index + 1} of ${laid.pages.length}`);
      sheet.append(canvas);
      return sheet;
    });
    element.replaceChildren(...this.sheets);
    element.scrollTop = exact ?? position * element.scrollHeight;
    const view = element.getBoundingClientRect();
    if (this.sheets[0]) this.paint(this.sheets[0]);
    for (const sheet of this.sheets) { // what is in sight is painted at once, so that nothing flashes
      const box = sheet.getBoundingClientRect();
      if (box.bottom > view.top && box.top < view.bottom) this.paint(sheet);
    }
    this.sheets.forEach((sheet) => this.observer.observe(sheet));
  }

  paint(sheet) {
    const width = Math.round(sheet.clientWidth * Math.min(2.5, Math.max(1.5, devicePixelRatio || 1)));
    if (!width || sheet.painted === width || !this.laid.doc.defaultView) return;
    sheet.painted = width;
    this.paintPage(sheet.firstChild, this.model, this.laid, sheet.index, width);
  }

  clear(sheet) {
    sheet.painted = 0;
    sheet.firstChild.width = 0;
  }
}
