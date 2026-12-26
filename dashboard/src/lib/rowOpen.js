// Makes a whole list row open its item, so the title is not the only
// target. Clicks on the row's own buttons and links are left alone, and so
// is a click that ends a text selection. The title stays a real link or
// button, which is what the keyboard and screen readers use.
export function openOnRowClick(open) {
  return {
    className: 'cursor-pointer',
    onClick: (event) => {
      if (event.target.closest('a, button, input, [role="checkbox"]')) return;
      if (window.getSelection()?.toString()) return;
      open();
    },
  };
}
