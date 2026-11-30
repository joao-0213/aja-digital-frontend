export function isSameTabNavigation(
  event: Pick<
    MouseEvent,
    'defaultPrevented' | 'button' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'
  >,
  anchor: Pick<HTMLAnchorElement, 'target' | 'getAttribute' | 'hasAttribute'>
) {
  const href = anchor.getAttribute('href');
  const target = anchor.target.toLowerCase();
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    (target === '' || target === '_self') &&
    !anchor.hasAttribute('download') &&
    href !== null &&
    !href.startsWith('#')
  );
}
