/* A table for the text pages. On phones, one with three columns or more turns into a list, unless `narrow`. */
export const table = (head, rows, { narrow = false } = {}) => `<div class="table${head.length > 2 && !narrow ? ' stack' : ''}"><table>
  <thead><tr>${head.map((cell) => (cell ? `<th scope="col">${cell}</th>` : '<td></td>')).join('')}</tr></thead>
  <tbody>${rows.map(([first, ...rest]) => `
    <tr><th scope="row">${first}</th>${rest.map((cell, i) => `<td data-label="${head[i + 1]}">${cell}</td>`).join('')}</tr>`).join('')}
  </tbody>
</table></div>`;
